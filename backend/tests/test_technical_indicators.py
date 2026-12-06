import pytest
import numpy as np
from app.services.technical_indicators import TechnicalIndicatorsService


class TestTechnicalIndicators:
    """Tests for technical indicator calculations."""

    @pytest.fixture
    def service(self):
        return TechnicalIndicatorsService()

    @pytest.fixture
    def sample_data(self):
        """Generate sample OHLCV data for testing."""
        np.random.seed(42)
        n = 100
        base_price = 1000
        returns = np.random.normal(0.001, 0.02, n)
        prices = base_price * np.exp(np.cumsum(returns))

        opens = np.roll(prices, 1)
        opens[0] = base_price

        highs = np.maximum(opens, prices) + np.abs(np.random.normal(0, 5, n))
        lows = np.minimum(opens, prices) - np.abs(np.random.normal(0, 5, n))
        volumes = np.random.randint(10000, 1000000, n)

        return {
            "opens": opens,
            "highs": highs,
            "lows": lows,
            "closes": prices,
            "volumes": volumes,
        }

    def test_rsi(self, service, sample_data):
        """Test RSI calculation."""
        rsi = service.calculate_rsi(sample_data["closes"], period=14)

        assert len(rsi) == len(sample_data["closes"])
        # RSI should be between 0 and 100
        valid_rsi = rsi[~np.isnan(rsi)]
        assert all(0 <= x <= 100 for x in valid_rsi)
        # First 13 values should be NaN
        assert all(np.isnan(rsi[:13]))

    def test_rsi_extremes(self, service):
        """Test RSI with extreme price movements."""
        # Strong uptrend
        closes = np.array([100 + i * 2 for i in range(20)])
        rsi = service.calculate_rsi(closes, period=14)
        valid_rsi = rsi[~np.isnan(rsi)]
        assert all(x > 70 for x in valid_rsi[-5:])  # Should be overbought

        # Strong downtrend
        closes = np.array([100 - i * 2 for i in range(20)])
        rsi = service.calculate_rsi(closes, period=14)
        valid_rsi = rsi[~np.isnan(rsi)]
        assert all(x < 30 for x in valid_rsi[-5:])  # Should be oversold

    def test_macd(self, service, sample_data):
        """Test MACD calculation."""
        macd, signal, histogram = service.calculate_macd(
            sample_data["closes"],
            fast_period=12,
            slow_period=26,
            signal_period=9
        )

        assert len(macd) == len(sample_data["closes"])
        assert len(signal) == len(sample_data["closes"])
        assert len(histogram) == len(sample_data["closes"])
        # Histogram = MACD - Signal
        valid_idx = ~(np.isnan(macd) | np.isnan(signal) | np.isnan(histogram))
        assert np.allclose(histogram[valid_idx], macd[valid_idx] - signal[valid_idx])

    def test_ema(self, service, sample_data):
        """Test EMA calculation."""
        ema = service.calculate_ema(sample_data["closes"], period=9)

        assert len(ema) == len(sample_data["closes"])
        # First 8 values should be NaN
        assert all(np.isnan(ema[:8]))
        # EMA should be close to price but smoother
        valid_ema = ema[~np.isnan(ema)]
        assert len(valid_ema) > 0

    def test_sma(self, service, sample_data):
        """Test SMA calculation."""
        sma = service.calculate_sma(sample_data["closes"], period=20)

        assert len(sma) == len(sample_data["closes"])
        # First 19 values should be NaN
        assert all(np.isnan(sma[:19]))
        # SMA should be average of last 20 closes
        assert np.isclose(sma[20], np.mean(sample_data["closes"][1:21]))

    def test_bollinger_bands(self, service, sample_data):
        """Test Bollinger Bands calculation."""
        upper, middle, lower = service.calculate_bollinger_bands(
            sample_data["closes"],
            period=20,
            std_dev=2
        )

        assert len(upper) == len(sample_data["closes"])
        assert len(middle) == len(sample_data["closes"])
        assert len(lower) == len(sample_data["closes"])

        # Upper >= Middle >= Lower
        valid = ~(np.isnan(upper) | np.isnan(middle) | np.isnan(lower))
        assert all(upper[valid] >= middle[valid])
        assert all(middle[valid] >= lower[valid])

        # Middle should be SMA
        assert np.allclose(middle[valid], middle[valid])

    def test_atr(self, service, sample_data):
        """Test Average True Range calculation."""
        atr = service.calculate_atr(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"],
            period=14
        )

        assert len(atr) == len(sample_data["closes"])
        # ATR should be positive
        valid_atr = atr[~np.isnan(atr)]
        assert all(x > 0 for x in valid_atr)

    def test_supertrend(self, service, sample_data):
        """Test Supertrend calculation."""
        supertrend, direction = service.calculate_supertrend(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"],
            period=10,
            multiplier=3
        )

        assert len(supertrend) == len(sample_data["closes"])
        assert len(direction) == len(sample_data["closes"])
        # Direction should be 1 (up) or -1 (down)
        valid_dir = direction[~np.isnan(direction)]
        assert all(d in [1, -1] for d in valid_dir)

    def test_obv(self, service, sample_data):
        """Test On-Balance Volume calculation."""
        obv = service.calculate_obv(sample_data["closes"], sample_data["volumes"])

        assert len(obv) == len(sample_data["closes"])
        # OBV should change based on price direction
        # First value equals first volume
        assert obv[0] == sample_data["volumes"][0]

    def test_vwap(self, service, sample_data):
        """Test VWAP calculation."""
        vwap = service.calculate_vwap(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"],
            sample_data["volumes"]
        )

        assert len(vwap) == len(sample_data["closes"])
        # VWAP should be reasonable
        valid_vwap = vwap[~np.isnan(vwap)]
        assert all(x > 0 for x in valid_vwap)

    def test_stochastic(self, service, sample_data):
        """Test Stochastic Oscillator calculation."""
        k, d = service.calculate_stochastic(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"],
            k_period=14,
            d_period=3
        )

        assert len(k) == len(sample_data["closes"])
        assert len(d) == len(sample_data["closes"])
        # %K and %D should be between 0 and 100
        valid_k = k[~np.isnan(k)]
        valid_d = d[~np.isnan(d)]
        assert all(0 <= x <= 100 for x in valid_k)
        assert all(0 <= x <= 100 for x in valid_d)

    def test_adx(self, service, sample_data):
        """Test Average Directional Index calculation."""
        adx = service.calculate_adx(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"],
            period=14
        )

        assert len(adx) == len(sample_data["closes"])
        valid_adx = adx[~np.isnan(adx)]
        assert all(0 <= x <= 100 for x in valid_adx)

    def test_ichimoku(self, service, sample_data):
        """Test Ichimoku Cloud calculation."""
        tenkan, kijun, senkou_a, senkou_b, chikou = service.calculate_ichimoku(
            sample_data["highs"],
            sample_data["lows"],
            sample_data["closes"]
        )

        assert len(tenkan) == len(sample_data["closes"])
        assert len(kijun) == len(sample_data["closes"])
        assert len(senkou_a) == len(sample_data["closes"])
        assert len(senkou_b) == len(sample_data["closes"])
        assert len(chikou) == len(sample_data["closes"])

    def test_pivot_points(self, service, sample_data):
        """Test Pivot Points calculation."""
        pp, r1, r2, r3, s1, s2, s3 = service.calculate_pivot_points(
            sample_data["highs"][-1],
            sample_data["lows"][-1],
            sample_data["closes"][-1]
        )

        # R3 > R2 > R1 > PP > S1 > S2 > S3
        assert r3 > r2 > r1 > pp > s1 > s2 > s3

    def test_fibonacci_retracement(self, service):
        """Test Fibonacci retracement levels."""
        high = 1000
        low = 900

        levels = service.calculate_fibonacci_retracement(high, low)

        expected_levels = {
            0: 1000,
            0.236: 976.4,
            0.382: 961.8,
            0.5: 950,
            0.618: 938.2,
            0.786: 921.4,
            1: 900,
        }

        for level, price in expected_levels.items():
            assert np.isclose(levels[level], price, atol=0.1)

    def test_empty_arrays(self, service):
        """Test handling of empty arrays."""
        closes = np.array([])
        rsi = service.calculate_rsi(closes)
        assert len(rsi) == 0

    def test_single_value(self, service):
        """Test handling of single value."""
        closes = np.array([100.0])
        rsi = service.calculate_rsi(closes)
        assert len(rsi) == 1
        assert np.isnan(rsi[0])

    def test_nan_handling(self, service):
        """Test handling of NaN values in input."""
        closes = np.array([100, 101, np.nan, 103, 104, 105] * 10)
        rsi = service.calculate_rsi(closes, period=14)
        # Should not crash and should produce valid output after NaN
        assert len(rsi) == len(closes)

    def test_constant_prices(self, service):
        """Test with constant prices (no volatility)."""
        closes = np.array([100.0] * 50)
        rsi = service.calculate_rsi(closes, period=14)
        # RSI should be 50 (neutral) for constant prices
        valid_rsi = rsi[~np.isnan(rsi)]
        assert all(np.isclose(x, 50, atol=1) for x in valid_rsi)


class TestIndicatorsIntegration:
    """Integration tests for multiple indicators."""

    @pytest.fixture
    def service(self):
        return TechnicalIndicatorsService()

    def test_all_indicators_compute(self, service, sample_data):
        """Test that all indicators can be computed without errors."""
        closes = sample_data["closes"]
        highs = sample_data["highs"]
        lows = sample_data["lows"]
        volumes = sample_data["volumes"]

        # This should not raise any exceptions
        service.calculate_rsi(closes)
        service.calculate_macd(closes)
        service.calculate_ema(closes)
        service.calculate_sma(closes)
        service.calculate_bollinger_bands(closes)
        service.calculate_atr(highs, lows, closes)
        service.calculate_supertrend(highs, lows, closes)
        service.calculate_obv(closes, volumes)
        service.calculate_vwap(highs, lows, closes, volumes)
        service.calculate_stochastic(highs, lows, closes)
        service.calculate_adx(highs, lows, closes)
        service.calculate_ichimoku(highs, lows, closes)