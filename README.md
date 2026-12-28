# StockAI - AI-Powered Indian Stock Market Analysis Platform

A production-ready, full-stack stock market analysis and prediction platform for Indian markets (NSE/BSE) with real-time data, ML predictions, trading signals, paper trading, and comprehensive analytics.

## 🚀 Features

### Market Coverage
- **NSE/BSE Indices**: NIFTY 50, NIFTY Bank, SENSEX, NIFTY IT, NIFTY Pharma, NIFTY Auto, NIFTY FMCG, NIFTY Metal, and all sectoral indices
- **All Equities**: Complete coverage of NSE and BSE listed stocks
- **F&O Instruments**: Futures and Options with full chain data
- **Real-time Data**: WebSocket-powered live price updates

### AI-Powered Predictions
- **Multiple Horizons**: Intraday (15m-1h), Swing (1D, 1W), Position (1M)
- **Ensemble Models**: XGBoost, LightGBM, Random Forest, LSTM
- **18 Technical Indicators**: RSI, MACD, EMAs, Bollinger Bands, Supertrend, ATR, OBV, VWAP, etc.
- **Explainable AI**: Feature importance, SHAP values, confidence scores
- **Model Calibration**: Brier score, reliability diagrams, isotonic regression

### Trading Signals
- **Signal Types**: BUY, SELL, STRONG_BUY, STRONG_SELL, HOLD, ACCUMULATE, DISTRIBUTE
- **Complete Trade Setup**: Entry zone, target zone, stop-loss, risk-reward ratio
- **Signal Validation**: Volume confirmation, news impact, technical confluence
- **Performance Tracking**: Win rate, max favorable/adverse excursion, P&L

### News & Sentiment Analysis
- **Multi-source Aggregation**: Moneycontrol, Economic Times, Business Standard, Reuters, Bloomberg
- **NLP Sentiment**: FinBERT/RoBERTa for financial sentiment classification
- **Impact Scoring**: High/Medium/Low impact with entity extraction
- **Real-time Alerts**: Breaking news with symbol tagging

### Paper Trading
- **Virtual Portfolios**: Multiple portfolios with ₹10L default balance
- **Realistic Execution**: Slippage, commission (0.03%), STT, GST, stamp duty
- **Margin Trading**: MIS/NRML with proper margin calculations
- **Performance Analytics**: Sharpe ratio, max drawdown, win rate, profit factor

### Technical Analysis
- **Advanced Charts**: TradingView Lightweight Charts with 18 indicators
- **Multiple Timeframes**: 1m, 5m, 15m, 30m, 1h, 4h, 1d, 1w, 1M
- **Drawing Tools**: Trendlines, Fibonacci, support/resistance
- **Pattern Recognition**: Candlestick patterns, chart patterns

### Stock Screener
- **Preset Screens**: Top gainers, losers, most active, 52-week highs/lows, RSI extremes
- **Custom Filters**: Price, volume, market cap, technical indicators, fundamental ratios
- **Export**: CSV download for further analysis

### Options Analytics
- **Option Chain**: Complete NSE option chain with Greeks
- **IV Surface**: Implied volatility visualization
- **Strategies**: Built-in strategy builder (straddles, spreads, iron condors)
- **Max Pain & PCR**: Key options metrics

### Notifications
- **Multi-channel**: Email, Push, Telegram, In-app
- **Smart Filtering**: Price alerts, signal alerts, news alerts, earnings alerts
- **Quiet Hours**: Configurable do-not-disturb periods
- **Rate Limiting**: Per-hour and per-day limits

## 🛠 Tech Stack

### Backend
- **FastAPI** (Python 3.11+) - Async REST API with automatic OpenAPI docs
- **SQLAlchemy 2.0** - Async ORM with PostgreSQL
- **Redis** - Caching, session storage, Celery broker
- **Celery** - Distributed task queue with 6 dedicated queues
- **TA-Lib** - Technical indicators (18+ indicators)
- **scikit-learn, XGBoost, LightGBM, PyTorch** - ML pipeline
- **Alembic** - Database migrations
- **Pydantic v2** - Data validation and serialization
- **JWT** - Stateless authentication with refresh tokens

### Frontend
- **Next.js 14** (App Router) - React 18 with Server Components
- **TypeScript** - Full type safety
- **Tailwind CSS** - Utility-first styling with financial theme
- **Zustand** - Lightweight state management
- **TanStack Query** - Server state management
- **React Hook Form + Zod** - Form handling and validation
- **TradingView Lightweight Charts** - Professional financial charts
- **Socket.io Client** - Real-time WebSocket updates
- **Sonner** - Toast notifications

### Infrastructure
- **Docker Compose** - 12-service local development
- **PostgreSQL 15** - Primary database
- **Redis 7** - Cache and message broker
- **Nginx** - Reverse proxy (production)
- **GitHub Actions** - CI/CD pipeline

## 📁 Project Structure

```
stockai/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/     # REST API endpoints
│   │   ├── core/                 # Config, security, database, logging
│   │   ├── models/               # SQLAlchemy models
│   │   ├── schemas/              # Pydantic schemas
│   │   ├── services/             # Business logic services
│   │   ├── workers/              # Celery tasks and beat scheduler
│   │   └── main.py               # FastAPI application entry
│   ├── alembic/                  # Database migrations
│   ├── tests/                    # Unit and integration tests
│   ├── Dockerfile
│   ├── requirements.txt
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/                  # Next.js App Router pages
│   │   │   ├── (auth)/           # Auth pages (login, register)
│   │   │   ├── dashboard/        # Main dashboard
│   │   │   ├── market/           # Market overview
│   │   │   ├── watchlists/       # Watchlist management
│   │   │   ├── predictions/      # AI predictions
│   │   │   ├── signals/          # Trading signals
│   │   │   ├── news/             # News & sentiment
│   │   │   ├── paper-trading/    # Paper trading
│   │   │   ├── screener/         # Stock screener
│   │   │   ├── options/          # Options analytics
│   │   │   ├── analytics/        # Portfolio analytics
│   │   │   └── settings/         # User settings
│   │   ├── components/
│   │   │   ├── ui/               # Reusable UI components
│   │   │   └── layout/           # Layout components
│   │   ├── lib/                  # Utilities, API client, stores
│   │   └── styles/               # Global styles
│   ├── public/                   # Static assets
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── README.md
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+ (for frontend development)
- Python 3.11+ (for backend development)

### Development Setup

1. **Clone and navigate**
   ```bash
   git clone <repository-url>
   cd stockai
   ```

2. **Configure environment**
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env.local
   # Edit the .env files with your configuration
   ```

3. **Start with Docker Compose**
   ```bash
   docker-compose up -d
   ```

4. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8000
   - API Docs: http://localhost:8000/docs
   - Flower (Celery monitoring): http://localhost:5555

### Manual Development Setup

#### Backend
```bash
cd backend
python -m venv venv
source venv/bin/activate  # or venv\Scripts\activate on Windows
pip install -r requirements.txt
# Set up PostgreSQL and Redis
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### Frontend
```bash
cd frontend
npm install
npm run dev
```

## 🔧 Configuration

### Key Environment Variables

**Backend (.env)**
```env
DATABASE_URL=postgresql+asyncpg://user:pass@localhost:5432/stockai
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=your-super-secret-key
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7
MARKET_DATA_PROVIDER=yfinance  # or zerodha, upstox, dhan, fyers
ZERODHA_API_KEY=your-key
ZERODHA_API_SECRET=your-secret
# ... more provider keys
```

**Frontend (.env.local)**
```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1/endpoints
NEXT_PUBLIC_WS_URL=http://localhost:8000
```

## 📊 API Endpoints

### Authentication
- `POST /api/v1/auth/login` - Login with email/password
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout
- `POST /api/v1/auth/forgot-password` - Request password reset
- `POST /api/v1/auth/reset-password` - Reset password

### Market Data
- `GET /api/v1/market/quote/{symbol}` - Single quote
- `GET /api/v1/market/quotes` - Multiple quotes
- `GET /api/v1/market/market-data/{symbol}` - OHLCV data
- `GET /api/v1/market/technical-indicators/{symbol}` - Technical indicators
- `GET /api/v1/market/overview` - Market overview
- `GET /api/v1/market/instruments/search` - Search instruments

### Predictions
- `GET /api/v1/predictions/{symbol}/latest` - Latest predictions
- `GET /api/v1/predictions/{symbol}/history` - Prediction history
- `GET /api/v1/predictions/{symbol}/explanation/{id}` - Prediction explanation

### Signals
- `GET /api/v1/signals` - List signals with filters
- `GET /api/v1/signals/active` - Active signals
- `GET /api/v1/signals/{id}` - Signal details

### News
- `GET /api/v1/news` - List news with filters
- `GET /api/v1/news/latest` - Latest news
- `GET /api/v1/news/breaking` - Breaking news
- `GET /api/v1/news/sentiment/{symbol}` - News sentiment

### Paper Trading
- `GET /api/v1/paper-trading/portfolios` - List portfolios
- `POST /api/v1/paper-trading/portfolios` - Create portfolio
- `POST /api/v1/paper-trading/portfolios/{id}/trades` - Place trade
- `GET /api/v1/paper-trading/portfolios/{id}/positions` - Open positions

### WebSocket
- `ws://localhost:8000/ws` - Real-time updates
  - `subscribe:prices` - Subscribe to price updates
  - `subscribe:signals` - Subscribe to signal updates
  - `subscribe:news` - Subscribe to news updates
  - `subscribe:portfolio` - Subscribe to portfolio updates

## 🧪 Testing

```bash
# Backend tests
cd backend
pytest tests/ -v --cov=app

# Frontend tests
cd frontend
npm test
npm run test:e2e
```

## 🚀 Deployment

### Production Deployment

1. **Build Docker images**
   ```bash
   docker-compose -f docker-compose.yml -f docker-compose.prod.yml build
   ```

2. **Deploy to cloud**
   - Frontend: Vercel (recommended) or Docker on AWS ECS/Cloud Run
   - Backend: Render, Railway, or Docker on AWS ECS/Cloud Run
   - Database: Managed PostgreSQL (AWS RDS, Supabase, Neon)
   - Redis: Managed Redis (AWS ElastiCache, Upstash)

3. **Configure production environment variables**

4. **Run migrations**
   ```bash
   docker-compose run backend alembic upgrade head
   ```

### CI/CD Pipeline
The project includes GitHub Actions workflows for:
- Code quality (linting, type checking)
- Unit and integration tests
- Docker image building
- Automated deployment

## 📈 Performance

- **API Response Time**: <100ms (cached), <500ms (uncached)
- **WebSocket Latency**: <50ms for price updates
- **Database**: Connection pooling, read replicas for analytics
- **Frontend**: Static generation, ISR, code splitting
- **Caching**: Redis with TTL-based invalidation

## 🔒 Security

- JWT with short-lived access tokens (15min) and refresh tokens (7 days)
- Bcrypt password hashing (cost factor 12)
- Rate limiting on auth endpoints
- CORS configured for specific origins
- SQL injection prevention via ORM
- XSS protection via React's built-in escaping
- CSP headers via Next.js
- Secure cookie flags in production

## 📚 Documentation

- [Frontend Testing Guide](frontend/TESTING.md)
- [Backend Testing Guide](backend/TESTING.md)
- [Deployment Guide](DEPLOYMENT.md)
- [Backend Environment Variables](backend/.env.example)

## 📝 License

MIT License - see LICENSE file for details

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## 📞 Support

- Documentation: https://docs.stockai.example.com
- Issues: GitHub Issues
- Email: support@stockai.example.com

---

Built with ❤️ for Indian stock market traders and investors.#   S t o c k A I  
 