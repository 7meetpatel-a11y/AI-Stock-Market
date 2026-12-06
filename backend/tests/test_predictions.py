import pytest
from httpx import AsyncClient
from unittest.mock import AsyncMock, patch
import numpy as np


class TestPredictionEndpoints:
    """Tests for prediction endpoints."""

    @pytest.mark.asyncio
    async def test_get_predictions(self, client: AsyncClient, auth_headers, db_session):
        """Test getting predictions for a symbol."""
        from app.models.prediction import Prediction
        from app.models.user import User

        user = await db_session.get(User, 1)
        pred = Prediction(
            symbol="RELIANCE",
            horizon="1D",
            predicted_price=2550.0,
            current_price=2500.0,
            confidence=0.75,
            direction="UP",
            predicted_change=2.0,
            model_versions={"xgboost": "1.0", "lightgbm": "1.0"},
        )
        db_session.add(pred)
        await db_session.commit()

        response = await client.get("/api/v1/predictions/RELIANCE", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 1
        assert data[0]["symbol"] == "RELIANCE"
        assert data[0]["predicted_price"] == 2550.0

    @pytest.mark.asyncio
    async def test_get_prediction_detail(self, client: AsyncClient, auth_headers, db_session):
        """Test getting prediction detail with features and SHAP values."""
        from app.models.prediction import Prediction
        from app.models.user import User

        user = await db_session.get(User, 1)
        pred = Prediction(
            symbol="RELIANCE",
            horizon="1D",
            predicted_price=2550.0,
            current_price=2500.0,
            confidence=0.75,
            direction="UP",
            predicted_change=2.0,
            model_versions={"xgboost": "1.0"},
            features={"rsi": 65.0, "macd": 0.5, "bb_position": 0.7},
            shap_values={"rsi": 0.1, "macd": 0.05, "bb_position": -0.02},
        )
        db_session.add(pred)
        await db_session.commit()
        await db_session.refresh(pred)

        response = await client.get(f"/api/v1/predictions/{pred.id}", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert data["id"] == pred.id
        assert "features" in data
        assert "shap_values" in data
        assert data["features"]["rsi"] == 65.0

    @pytest.mark.asyncio
    async def test_get_model_performance(self, client: AsyncClient, auth_headers, db_session):
        """Test getting model performance metrics."""
        from app.models.prediction import ModelPerformance
        from app.models.user import User

        user = await db_session.get(User, 1)
        perf = ModelPerformance(
            symbol="RELIANCE",
            model_name="XGBoost",
            horizon="1D",
            accuracy=0.72,
            precision=0.70,
            recall=0.74,
            f1_score=0.72,
            brier_score=0.18,
            calibration_error=0.02,
            sample_count=1000,
        )
        db_session.add(perf)
        await db_session.commit()

        response = await client.get("/api/v1/predictions/RELIANCE/performance", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 1
        assert data[0]["model_name"] == "XGBoost"
        assert data[0]["accuracy"] == 0.72


class TestPredictionService:
    """Tests for prediction service."""

    @pytest.mark.asyncio
    async def test_calculate_technical_indicators(self):
        """Test technical indicator calculations."""
        from app.services.technical_indicators import TechnicalIndicatorsService

        # Sample OHLCV data
        closes = np.array([100, 102, 101, 103, 105, 104, 106, 108, 107, 109] * 5)
        highs = closes + 1
        lows = closes - 1
        volumes = np.array([1000] * 50)

        service = TechnicalIndicatorsService()

        # Test RSI
        rsi = service.calculate_rsi(closes, period=14)
        assert len(rsi) == len(closes)
        assert all(0 <= x <= 100 for x in rsi if not np.isnan(x))

        # Test MACD
        macd, signal, hist = service.calculate_macd(closes)
        assert len(macd) == len(closes)
        assert len(signal) == len(closes)
        assert len(hist) == len(closes)

        # Test EMA
        ema = service.calculate_ema(closes, period=9)
        assert len(ema) == len(closes)

        # Test Bollinger Bands
        bb_upper, bb_middle, bb_lower = service.calculate_bollinger_bands(closes, period=20)
        assert len(bb_upper) == len(closes)
        assert all(u >= m >= l for u, m, l in zip(bb_upper, bb_middle, bb_lower) if not np.isnan(u))

    @pytest.mark.asyncio
    async def test_supertrend(self):
        """Test Supertrend calculation."""
        from app.services.technical_indicators import TechnicalIndicatorsService

        highs = np.array([105, 106, 104, 107, 108, 109, 110, 108, 111, 112] * 5)
        lows = np.array([95, 96, 94, 97, 98, 99, 100, 98, 101, 102] * 5)
        closes = np.array([100, 101, 99, 102, 103, 104, 105, 103, 106, 107] * 5)

        service = TechnicalIndicatorsService()
        supertrend, direction = service.calculate_supertrend(highs, lows, closes, period=10, multiplier=3)

        assert len(supertrend) == len(closes)
        assert len(direction) == len(closes)
        assert all(d in [1, -1] for d in direction if not np.isnan(d))

    @pytest.mark.asyncio
    async def test_obv(self):
        """Test On-Balance Volume calculation."""
        from app.services.technical_indicators import TechnicalIndicatorsService

        closes = np.array([100, 102, 101, 103, 105] * 10)
        volumes = np.array([1000, 1500, 1200, 1800, 2000] * 10)

        service = TechnicalIndicatorsService()
        obv = service.calculate_obv(closes, volumes)

        assert len(obv) == len(closes)
        assert obv[0] == volumes[0]
        # OBV should increase on up days
        assert obv[1] > obv[0]  # Price went up

    @pytest.mark.asyncio
    async def test_vwap(self):
        """Test VWAP calculation."""
        from app.services.technical_indicators import TechnicalIndicatorsService

        highs = np.array([105, 106, 107, 108, 109] * 10)
        lows = np.array([95, 96, 97, 98, 99] * 10)
        closes = np.array([100, 101, 102, 103, 104] * 10)
        volumes = np.array([1000] * 50)

        service = TechnicalIndicatorsService()
        vwap = service.calculate_vwap(highs, lows, closes, volumes)

        assert len(vwap) == len(closes)
        # VWAP should be close to typical price
        typical = (highs + lows + closes) / 3
        assert np.allclose(vwap[10:], typical[10:], rtol=0.05)


class TestSignalEndpoints:
    """Tests for signal endpoints."""

    @pytest.mark.asyncio
    async def test_get_signals(self, client: AsyncClient, auth_headers, db_session):
        """Test getting trading signals."""
        from app.models.signal import Signal
        from app.models.user import User

        user = await db_session.get(User, 1)
        signal = Signal(
            symbol="RELIANCE",
            signal_type="BUY",
            entry_price=2500.0,
            stop_loss=2400.0,
            take_profit=[2600.0, 2700.0, 2800.0],
            confidence=0.8,
            horizon="SWING",
            status="ACTIVE",
            indicators={"rsi": 45, "macd": "bullish", "supertrend": "buy"},
        )
        db_session.add(signal)
        await db_session.commit()

        response = await client.get("/api/v1/signals?symbol=RELIANCE", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 1
        assert data[0]["symbol"] == "RELIANCE"
        assert data[0]["signal_type"] == "BUY"

    @pytest.mark.asyncio
    async def test_get_active_signals(self, client: AsyncClient, auth_headers, db_session):
        """Test getting active signals."""
        from app.models.signal import Signal
        from app.models.user import User

        user = await db_session.get(User, 1)
        signal = Signal(
            symbol="RELIANCE",
            signal_type="BUY",
            entry_price=2500.0,
            stop_loss=2400.0,
            take_profit=[2600.0, 2700.0, 2800.0],
            confidence=0.8,
            horizon="SWING",
            status="ACTIVE",
        )
        db_session.add(signal)
        await db_session.commit()

        response = await client.get("/api/v1/signals/active", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 1
        assert all(s["status"] == "ACTIVE" for s in data)

    @pytest.mark.asyncio
    async def test_filter_signals_by_type(self, client: AsyncClient, auth_headers, db_session):
        """Test filtering signals by type."""
        from app.models.signal import Signal
        from app.models.user import User

        user = await db_session.get(User, 1)
        signals = [
            Signal(symbol="RELIANCE", signal_type="BUY", entry_price=2500, stop_loss=2400, take_profit=[2600], confidence=0.8, horizon="SWING", status="ACTIVE"),
            Signal(symbol="TCS", signal_type="SELL", entry_price=3500, stop_loss=3600, take_profit=[3400], confidence=0.7, horizon="INTRADAY", status="ACTIVE"),
        ]
        db_session.add_all(signals)
        await db_session.commit()

        response = await client.get("/api/v1/signals?signal_type=BUY", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert all(s["signal_type"] == "BUY" for s in data)

    @pytest.mark.asyncio
    async def test_filter_signals_by_confidence(self, client: AsyncClient, auth_headers, db_session):
        """Test filtering signals by minimum confidence."""
        from app.models.signal import Signal
        from app.models.user import User

        user = await db_session.get(User, 1)
        signals = [
            Signal(symbol="RELIANCE", signal_type="BUY", entry_price=2500, stop_loss=2400, take_profit=[2600], confidence=0.8, horizon="SWING", status="ACTIVE"),
            Signal(symbol="TCS", signal_type="BUY", entry_price=3500, stop_loss=3400, take_profit=[3600], confidence=0.5, horizon="SWING", status="ACTIVE"),
        ]
        db_session.add_all(signals)
        await db_session.commit()

        response = await client.get("/api/v1/signals?min_confidence=0.7", headers=auth_headers)
        assert response.status_code == 200
        data = response.json()
        assert all(s["confidence"] >= 0.7 for s in data)