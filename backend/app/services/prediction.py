"""
AI/ML Prediction Service.
Handles model training, inference, and prediction generation.
"""
from datetime import datetime, UTC, timedelta
from typing import List, Dict, Optional, Any, Tuple
from decimal import Decimal
import numpy as np
import pandas as pd
import joblib
import os
from pathlib import Path

import xgboost as xgb
import lightgbm as lgb
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import TimeSeriesSplit
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, brier_score_loss

from app.core.config import settings
from app.core.logging import get_logger
from app.core.exceptions import ModelError
from app.models.prediction import Prediction, PredictionHorizon, PredictionDirection, ModelType, ModelPerformance, ModelTrainingLog
from app.models.market import Instrument
from app.services.technical_indicators import technical_indicators_service
from app.services.market_data import market_data_service

logger = get_logger(__name__)


class PredictionService:
    """Main prediction service for training and inference."""

    def __init__(self):
        self.model_dir = Path(settings.MODEL_PATH)
        self.model_dir.mkdir(parents=True, exist_ok=True)
        self.models: Dict[str, Any] = {}
        self.scalers: Dict[str, StandardScaler] = {}
        self.feature_columns: List[str] = []

    def _get_model_path(self, model_type: ModelType, horizon: PredictionHorizon, version: str) -> Path:
        """Get model file path."""
        return self.model_dir / f"{model_type.value}_{horizon.value}_{version}.joblib"

    def _get_scaler_path(self, model_type: ModelType, horizon: PredictionHorizon, version: str) -> Path:
        """Get scaler file path."""
        return self.model_dir / f"{model_type.value}_{horizon.value}_{version}_scaler.joblib"

    def _prepare_features(
        self,
        df: pd.DataFrame,
        horizon: PredictionHorizon,
    ) -> Tuple[pd.DataFrame, pd.Series]:
        """Prepare features and target for training."""
        df = df.copy()

        # Calculate all indicators
        df = technical_indicators_service.calculate_all_indicators(df)

        # Define feature columns (exclude target and non-feature columns)
        exclude_cols = ["open", "high", "low", "close", "volume", "timestamp"]
        feature_cols = [c for c in df.columns if c not in exclude_cols and not c.startswith("fib_")]

        # Create target based on horizon
        horizon_minutes = self._horizon_to_minutes(horizon)
        periods_ahead = max(1, horizon_minutes // 5)  # Assuming 5m base interval

        df["future_return"] = df["close"].shift(-periods_ahead) / df["close"] - 1

        # Define target classes: bullish (>0.5%), bearish (<-0.5%), sideways (in between)
        threshold = 0.005
        df["target"] = 1  # sideways
        df.loc[df["future_return"] > threshold, "target"] = 2  # bullish
        df.loc[df["future_return"] < -threshold, "target"] = 0  # bearish

        # Drop NaN rows
        df = df.dropna()

        if len(df) < 100:
            raise ModelError("Insufficient data after feature preparation")

        X = df[feature_cols]
        y = df["target"]

        self.feature_columns = feature_cols
        return X, y

    def _horizon_to_minutes(self, horizon: PredictionHorizon) -> int:
        """Convert horizon to minutes."""
        mapping = {
            PredictionHorizon.MIN_5: 5,
            PredictionHorizon.MIN_15: 15,
            PredictionHorizon.MIN_30: 30,
            PredictionHorizon.HOUR_1: 60,
            PredictionHorizon.INTRADAY: 390,  # 6.5 hours
            PredictionHorizon.NEXT_SESSION: 390,
        }
        return mapping.get(horizon, 15)

    def train_model(
        self,
        instrument: Instrument,
        horizon: PredictionHorizon,
        model_type: ModelType = ModelType.ENSEMBLE,
        lookback_days: int = 730,  # 2 years
    ) -> Dict[str, Any]:
        """Train a prediction model for an instrument and horizon."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        logger.info("Starting model training", instrument=instrument.symbol, horizon=horizon.value, model_type=model_type.value)

        # Get historical data
        end_date = datetime.now(UTC)
        start_date = end_date - timedelta(days=lookback_days)

        market_data = market_data_service.get_historical_data(
            instrument.symbol,
            instrument.exchange.value,
            "5m",
            start_date,
            end_date,
        )

        if not market_data:
            raise ModelError("No market data available for training")

        # Convert to DataFrame
        df = pd.DataFrame(market_data)
        df["timestamp"] = pd.to_datetime(df["timestamp"])
        df = df.set_index("timestamp").sort_index()

        # Prepare features
        X, y = self._prepare_features(df, horizon)

        # Time series split for validation
        tscv = TimeSeriesSplit(n_splits=5)
        train_idx, val_idx = list(tscv.split(X))[-1]  # Use last split

        X_train, X_val = X.iloc[train_idx], X.iloc[val_idx]
        y_train, y_val = y.iloc[train_idx], y.iloc[val_idx]

        # Scale features
        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(X_train)
        X_val_scaled = scaler.transform(X_val)

        # Train model based on type
        if model_type == ModelType.XGBOOST:
            model = xgb.XGBClassifier(
                n_estimators=200,
                max_depth=6,
                learning_rate=0.05,
                subsample=0.8,
                colsample_bytree=0.8,
                random_state=42,
                n_jobs=-1,
            )
        elif model_type == ModelType.LIGHTGBM:
            model = lgb.LGBMClassifier(
                n_estimators=200,
                max_depth=6,
                learning_rate=0.05,
                subsample=0.8,
                colsample_bytree=0.8,
                random_state=42,
                n_jobs=-1,
                verbose=-1,
            )
        elif model_type == ModelType.RANDOM_FOREST:
            model = RandomForestClassifier(
                n_estimators=200,
                max_depth=10,
                min_samples_split=5,
                min_samples_leaf=2,
                random_state=42,
                n_jobs=-1,
            )
        else:  # ENSEMBLE
            # Train all three and ensemble
            models = {}
            for mt in [ModelType.XGBOOST, ModelType.LIGHTGBM, ModelType.RANDOM_FOREST]:
                models[mt] = self.train_model(instrument, horizon, mt, lookback_days)
            return self._create_ensemble(models, X_val, y_val, scaler)

        model.fit(X_train_scaled, y_train)

        # Evaluate
        y_pred = model.predict(X_val_scaled)
        y_prob = model.predict_proba(X_val_scaled)

        metrics = self._calculate_metrics(y_val, y_pred, y_prob)

        # Save model
        version = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
        model_path = self._get_model_path(model_type, horizon, version)
        scaler_path = self._get_scaler_path(model_type, horizon, version)

        joblib.dump(model, model_path)
        joblib.dump(scaler, scaler_path)

        # Save feature columns
        feature_path = self.model_dir / f"{model_type.value}_{horizon.value}_{version}_features.json"
        import json
        with open(feature_path, "w") as f:
            json.dump(self.feature_columns, f)

        logger.info("Model training completed", metrics=metrics, version=version)

        return {
            "model": model,
            "scaler": scaler,
            "metrics": metrics,
            "version": version,
            "feature_columns": self.feature_columns,
        }

    def _create_ensemble(
        self,
        models: Dict[ModelType, Dict],
        X_val: pd.DataFrame,
        y_val: pd.Series,
        scaler: StandardScaler,
    ) -> Dict[str, Any]:
        """Create ensemble prediction from multiple models."""
        X_val_scaled = scaler.transform(X_val)

        # Get predictions from each model
        probas = []
        for mt, mdata in models.items():
            model = mdata["model"]
            prob = model.predict_proba(X_val_scaled)
            probas.append(prob)

        # Average probabilities
        avg_proba = np.mean(probas, axis=0)
        y_pred = np.argmax(avg_proba, axis=1)

        metrics = self._calculate_metrics(y_val, y_pred, avg_proba)

        version = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
        ensemble_data = {
            "models": {k: v["model"] for k, v in models.items()},
            "scaler": scaler,
            "metrics": metrics,
            "version": version,
            "feature_columns": self.feature_columns,
        }

        # Save ensemble
        model_path = self._get_model_path(ModelType.ENSEMBLE, PredictionHorizon.MIN_15, version)
        joblib.dump(ensemble_data, model_path)

        return ensemble_data

    def _calculate_metrics(
        self,
        y_true: pd.Series,
        y_pred: np.ndarray,
        y_prob: np.ndarray,
    ) -> Dict[str, float]:
        """Calculate evaluation metrics."""
        return {
            "accuracy": float(accuracy_score(y_true, y_pred)),
            "precision_bullish": float(precision_score(y_true, y_pred, average=None, labels=[2])[0]) if 2 in y_true.values else 0,
            "recall_bullish": float(recall_score(y_true, y_pred, average=None, labels=[2])[0]) if 2 in y_true.values else 0,
            "f1_bullish": float(f1_score(y_true, y_pred, average=None, labels=[2])[0]) if 2 in y_true.values else 0,
            "precision_bearish": float(precision_score(y_true, y_pred, average=None, labels=[0])[0]) if 0 in y_true.values else 0,
            "recall_bearish": float(recall_score(y_true, y_pred, average=None, labels=[0])[0]) if 0 in y_true.values else 0,
            "f1_bearish": float(f1_score(y_true, y_pred, average=None, labels=[0])[0]) if 0 in y_true.values else 0,
            "precision_sideways": float(precision_score(y_true, y_pred, average=None, labels=[1])[0]) if 1 in y_true.values else 0,
            "recall_sideways": float(recall_score(y_true, y_pred, average=None, labels=[1])[0]) if 1 in y_true.values else 0,
            "f1_sideways": float(f1_score(y_true, y_pred, average=None, labels=[1])[0]) if 1 in y_true.values else 0,
            "brier_score": float(brier_score_loss(y_true == 2, y_prob[:, 2])) if y_prob.shape[1] > 2 else 0,
        }

    def load_model(
        self,
        model_type: ModelType,
        horizon: PredictionHorizon,
        version: str,
    ) -> bool:
        """Load a trained model."""
        model_path = self._get_model_path(model_type, horizon, version)
        scaler_path = self._get_scaler_path(model_type, horizon, version)
        feature_path = self.model_dir / f"{model_type.value}_{horizon.value}_{version}_features.json"

        if not model_path.exists() or not scaler_path.exists():
            return False

        try:
            if model_type == ModelType.ENSEMBLE:
                ensemble_data = joblib.load(model_path)
                self.models[f"{model_type.value}_{horizon.value}"] = ensemble_data
            else:
                model = joblib.load(model_path)
                self.models[f"{model_type.value}_{horizon.value}"] = model

            scaler = joblib.load(scaler_path)
            self.scalers[f"{model_type.value}_{horizon.value}"] = scaler

            import json
            with open(feature_path, "r") as f:
                self.feature_columns = json.load(f)

            return True
        except Exception as e:
            logger.error("Failed to load model", error=str(e))
            return False

    def predict(
        self,
        instrument: Instrument,
        horizon: PredictionHorizon,
        model_type: ModelType = ModelType.ENSEMBLE,
    ) -> Optional[Dict[str, Any]]:
        """Generate prediction for an instrument."""
        key = f"{model_type.value}_{horizon.value}"

        if key not in self.models:
            # Try to load latest model
            latest_version = self._get_latest_version(model_type, horizon)
            if not latest_version or not self.load_model(model_type, horizon, latest_version):
                logger.warning("No model available for prediction", instrument=instrument.symbol, horizon=horizon.value)
                return None

        # Get recent market data
        end_date = datetime.now(UTC)
        start_date = end_date - timedelta(days=30)

        market_data = market_data_service.get_historical_data(
            instrument.symbol,
            instrument.exchange.value,
            "5m",
            start_date,
            end_date,
        )

        if not market_data:
            return None

        df = pd.DataFrame(market_data)
        df["timestamp"] = pd.to_datetime(df["timestamp"])
        df = df.set_index("timestamp").sort_index()

        # Calculate indicators
        df = technical_indicators_service.calculate_all_indicators(df)

        # Prepare features for last row
        if len(df) == 0:
            return None

        last_row = df.iloc[[-1]][self.feature_columns]
        if last_row.isna().any().any():
            return None

        # Scale and predict
        model_data = self.models[key]
        scaler = self.scalers[key]

        if model_type == ModelType.ENSEMBLE:
            X_scaled = scaler.transform(last_row)
            probas = []
            for mt, model in model_data["models"].items():
                prob = model.predict_proba(X_scaled)
                probas.append(prob)
            avg_proba = np.mean(probas, axis=0)
            pred_class = np.argmax(avg_proba, axis=1)[0]
            probabilities = avg_proba[0]
        else:
            model = model_data
            X_scaled = scaler.transform(last_row)
            pred_class = model.predict(X_scaled)[0]
            probabilities = model.predict_proba(X_scaled)[0]

        # Map class to direction
        class_to_direction = {0: PredictionDirection.BEARISH, 1: PredictionDirection.SIDEWAYS, 2: PredictionDirection.BULLISH}
        direction = class_to_direction.get(pred_class, PredictionDirection.SIDEWAYS)

        return {
            "direction": direction,
            "bullish_probability": Decimal(str(probabilities[2] if len(probabilities) > 2 else 0)),
            "bearish_probability": Decimal(str(probabilities[0] if len(probabilities) > 0 else 0)),
            "sideways_probability": Decimal(str(probabilities[1] if len(probabilities) > 1 else 0)),
            "confidence": Decimal(str(max(probabilities))),
            "model_type": model_type,
            "model_version": "latest",
        }

    def _get_latest_version(self, model_type: ModelType, horizon: PredictionHorizon) -> Optional[str]:
        """Get latest model version."""
        pattern = f"{model_type.value}_{horizon.value}_*.joblib"
        files = list(self.model_dir.glob(pattern))
        if not files:
            return None

        # Extract versions and sort
        versions = []
        for f in files:
            try:
                version = f.stem.replace(f"{model_type.value}_{horizon.value}_", "").replace("_scaler", "").replace("_features", "")
                versions.append(version)
            except:
                pass

        return max(versions) if versions else None

    def generate_predictions_for_all(self, horizon: Optional[PredictionHorizon] = None) -> List[Dict]:
        """Generate predictions for all active instruments."""
        from sqlalchemy.orm import Session
        from app.core.database import SyncSessionLocal

        horizons = [horizon] if horizon else list(PredictionHorizon)
        results = []

        with SyncSessionLocal() as session:
            instruments = session.query(Instrument).filter(Instrument.is_active == True).all()

            for instrument in instruments:
                for h in horizons:
                    try:
                        pred = self.predict(instrument, h)
                        if pred:
                            results.append({
                                "instrument_id": instrument.id,
                                "horizon": h,
                                **pred,
                            })
                    except Exception as e:
                        logger.error("Prediction failed", instrument=instrument.symbol, horizon=h.value, error=str(e))

        return results


# Global instance
prediction_service = PredictionService()