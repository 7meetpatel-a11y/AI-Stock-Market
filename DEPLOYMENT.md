# Production Deployment Guide

## Overview

This guide covers deploying the StockAI platform to a production environment with:
- **Frontend**: Vercel (Next.js)
- **Backend**: Render/Railway/Fly.io (FastAPI + Celery)
- **Database**: Managed PostgreSQL (Supabase/Neon/AWS RDS)
- **Cache**: Managed Redis (Upstash/Redis Cloud/AWS ElastiCache)
- **SSL**: Let's Encrypt via Cloudflare or provider
- **Domain**: Custom domain with DNS configuration

## Prerequisites

- GitHub repository with the codebase
- Domain name registered (e.g., `stockai.example.com`)
- Accounts on:
  - Vercel (frontend hosting)
  - Render/Railway/Fly.io (backend hosting)
  - Supabase/Neon/AWS RDS (PostgreSQL)
  - Upstash/Redis Cloud/AWS ElastiCache (Redis)
  - Cloudflare (DNS + SSL + CDN) - optional but recommended

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│  Cloudflare │────▶│   Vercel    │
│  (Browser)  │     │  (DNS/SSL)  │     │  (Frontend) │
└─────────────┘     └─────────────┘     └─────────────┘
                           │
                           ▼
                    ┌─────────────┐     ┌─────────────┐
                    │   Render    │────▶│  PostgreSQL │
                    │  (Backend)  │     │  (Supabase) │
                    └─────────────┘     └─────────────┘
                           │
                           ▼
                    ┌─────────────┐     ┌─────────────┐
                    │   Celery    │────▶│    Redis    │
                    │  (Workers)  │     │  (Upstash)  │
                    └─────────────┘     └─────────────┘
```

## Step 1: Database Setup (Supabase)

1. Create a new project at https://supabase.com
2. Go to Settings → Database
3. Copy the connection string:
   ```
   postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres
   ```
4. Enable connection pooling (PgBouncer) for production
5. Run migrations:
   ```bash
   # Set DATABASE_URL locally
   export DATABASE_URL="postgresql+asyncpg://postgres:[password]@db.[project].supabase.co:5432/postgres"
   cd backend
   alembic upgrade head
   ```

## Step 2: Redis Setup (Upstash)

1. Create a new database at https://upstash.com
2. Select Redis, choose region close to backend
3. Copy the connection string:
   ```
   rediss://:[password]@[host]:[port]
   ```
4. Enable TLS (rediss://) for production

## Step 3: Backend Deployment (Render)

### Option A: Render (Recommended)

1. Connect GitHub repository to Render
2. Create **Web Service** for Backend:
   - Build Command: `cd backend && pip install -r requirements.txt`
   - Start Command: `cd backend && alembic upgrade head && gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT`
   - Environment Variables:
     ```
     DATABASE_URL=postgresql+asyncpg://...
     REDIS_URL=rediss://...
     SECRET_KEY=<generate-with-openssl-rand-hex-32>
     ENVIRONMENT=production
     PYTHONPATH=/app
     ```
   - Health Check Path: `/health`

3. Create **Background Worker** services (one per queue):
   - Market Data Worker:
     - Start Command: `cd backend && celery -A app.workers.celery_app worker -Q market_data -c 4 --loglevel=info`
   - Predictions Worker:
     - Start Command: `cd backend && celery -A app.workers.celery_app worker -Q predictions -c 2 --loglevel=info`
   - Signals Worker:
     - Start Command: `cd backend && celery -A app.workers.celery_app worker -Q signals -c 2 --loglevel=info`
   - News Worker:
     - Start Command: `cd backend && celery -A app.workers.celery_app worker -Q news -c 2 --loglevel=info`
   - Notifications Worker:
     - Start Command: `cd backend && celery -A app.workers.celery_app worker -Q notifications -c 2 --loglevel=info`

4. Create **Cron Job** for Celery Beat:
   - Schedule: `* * * * *` (every minute)
   - Command: `cd backend && celery -A app.workers.celery_app beat --loglevel=info`

5. Create **Web Service** for Flower (optional):
   - Start Command: `cd backend && celery -A app.workers.celery_app flower --port=$PORT --basic-auth=user:password`
   - Add authentication

### Option B: Railway

1. Connect GitHub repository
2. Add PostgreSQL and Redis plugins
3. Create services for each component
4. Use `railway.toml` for configuration

### Option C: Fly.io

1. Install flyctl
2. Run `fly launch` in backend directory
3. Configure `fly.toml` with multiple processes
4. Deploy with `fly deploy`

## Step 4: Frontend Deployment (Vercel)

1. Connect GitHub repository to Vercel
2. Configure project:
   - Framework Preset: Next.js
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `.next`
   - Install Command: `npm ci`

3. Environment Variables:
   ```
   NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1
   NEXT_PUBLIC_WS_URL=https://api.yourdomain.com
   ```

4. Deploy and note the Vercel URL

## Step 5: Domain & DNS Configuration (Cloudflare)

1. Add domain to Cloudflare
2. Update nameservers at registrar
3. Create DNS records:
   ```
   Type    Name    Content                    Proxy
   CNAME   @       cname.vercel-dns.com       Proxied
   CNAME   api     your-render-app.onrender.com  Proxied
   CNAME   www     cname.vercel-dns.com       Proxied
   ```

4. SSL/TLS Settings:
   - Encryption Mode: Full (Strict)
   - Always Use HTTPS: On
   - Automatic HTTPS Rewrites: On

5. Page Rules (optional):
   - Cache static assets aggressively
   - Bypass cache for API routes

## Step 6: Backend Environment Variables

Set these in your backend hosting platform:

```bash
# Required
DATABASE_URL=postgresql+asyncpg://user:pass@host:5432/db
REDIS_URL=rediss://:pass@host:6379/0
SECRET_KEY=your-32-byte-hex-key
ENVIRONMENT=production

# Optional
ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com
SENTRY_DSN=https://xxx@sentry.io/xxx
LOG_LEVEL=INFO

# Email (for verification/password reset)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
EMAIL_FROM=StockAI <noreply@yourdomain.com>

# Market Data Providers (choose one or more)
ZERODHA_API_KEY=your-key
ZERODHA_API_SECRET=your-secret
UPSTOX_API_KEY=your-key
UPSTOX_API_SECRET=your-secret

# Push Notifications
VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_CLAIMS_SUB=mailto:admin@yourdomain.com
```

## Step 7: Frontend Environment Variables

Set in Vercel dashboard:

```bash
NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1
NEXT_PUBLIC_WS_URL=https://api.yourdomain.com
```

## Step 8: SSL Certificates

### Automatic (Recommended)

Cloudflare provides automatic SSL with "Full (Strict)" mode.

### Manual (If not using Cloudflare)

For Render/Vercel, SSL is automatic.

For custom nginx setup:

```bash
# Generate certificates with Let's Encrypt
sudo certbot certonly --standalone -d yourdomain.com -d api.yourdomain.com

# Copy to nginx ssl directory
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem nginx/ssl/
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem nginx/ssl/

# Set up auto-renewal
sudo certbot renew --dry-run
```

## Step 9: Run Production Migrations

```bash
# On backend server or locally with production DATABASE_URL
export DATABASE_URL="postgresql+asyncpg://..."
cd backend
alembic upgrade head
```

## Step 10: Create Superuser

```bash
cd backend
python -c "
from app.core.database import AsyncSessionLocal
from app.models.user import User
from app.core.security import get_password_hash
import asyncio

async def create_admin():
    async with AsyncSessionLocal() as db:
        admin = User(
            email='admin@yourdomain.com',
            full_name='Admin',
            hashed_password=get_password_hash('secure-password'),
            is_verified=True,
            is_active=True,
            role='admin',
        )
        db.add(admin)
        await db.commit()
        print('Admin created!')

asyncio.run(create_admin())
"
```

## Step 11: Configure Monitoring

### Sentry (Error Tracking)

1. Create project at https://sentry.io
2. Add DSN to backend and frontend environment variables
3. Configure alerts for critical errors

### Prometheus + Grafana (Metrics)

1. Deploy Prometheus and Grafana (Render/Fly.io/Grafana Cloud)
2. Configure scraping:
   ```yaml
   scrape_configs:
     - job_name: 'backend'
       static_configs:
         - targets: ['backend:8000']
   ```
3. Import FastAPI dashboard

### Health Checks

Set up uptime monitoring:
- Pingdom / UptimeRobot / Better Uptime
- Monitor: `https://api.yourdomain.com/health`
- Alert on downtime > 1 minute

## Step 12: Backup Strategy

### Database Backups

- Supabase: Automatic daily backups (7-day retention on free, 30-day on Pro)
- RDS: Enable automated backups with 30-day retention
- Test restore procedure monthly

### Redis Backups

- Upstash: Automatic backups on paid plans
- For critical data, implement application-level backup

## Step 13: CI/CD Pipeline

The GitHub Actions workflow (`.github/workflows/ci-cd.yml`) handles:

1. **On Push/PR**:
   - Run backend tests (with PostgreSQL/Redis)
   - Run frontend tests (Jest + Playwright)
   - Lint and type-check
   - Security scan (Trivy)
   - Build Docker images

2. **On Release**:
   - Build and push Docker images to GHCR
   - Deploy to production (manual approval)

### Required Secrets

Add to GitHub repository settings → Secrets:

```
# Container Registry
GITHUB_TOKEN (automatic)

# Production Deployment
RENDER_API_KEY=your-render-api-key
VERCEL_TOKEN=your-vercel-token
VERCEL_ORG_ID=your-org-id
VERCEL_PROJECT_ID=your-project-id

# Notifications (optional)
SLACK_WEBHOOK_URL=your-slack-webhook
```

## Step 14: Post-Deployment Verification

### Health Checks

```bash
# Backend API
curl https://api.yourdomain.com/health
# Expected: {"status": "healthy"}

# Frontend
curl -I https://yourdomain.com
# Expected: 200 OK

# WebSocket
# Test in browser console:
# const ws = new WebSocket('wss://api.yourdomain.com/ws');
```

### Functional Tests

1. Register new user → Verify email → Login
2. Create watchlist → Add symbols → Verify real-time prices
3. View predictions → Check model performance
4. View signals → Check entry/exit/stop-loss
5. Read news → Check sentiment
6. Paper trading → Create portfolio → Place order → Check P&L
4. Run screener → Export CSV
5. Options analytics → View Greeks → Check strategies

### Load Testing

```bash
# Quick load test with hey
hey -n 1000 -c 10 https://api.yourdomain.com/health

# Or with locust
locust -f tests/load_test.py --host=https://api.yourdomain.com
```

## Rollback Procedure

### Backend (Render)

1. Go to Render dashboard
2. Select service → Deploys
3. Click "Rollback" on previous successful deploy

### Frontend (Vercel)

1. Go to Vercel dashboard
2. Select project → Deployments
3. Click "..." on previous deployment → "Promote to Production"

### Database

1. Restore from backup (Supabase/RDS dashboard)
2. Run migrations if needed: `alembic upgrade head`

## Troubleshooting

### Common Issues

**Backend won't start:**
- Check logs for DATABASE_URL/REDIS_URL
- Verify migrations ran: `alembic current`
- Check SECRET_KEY is set

**WebSocket connection fails:**
- Verify nginx config has WebSocket upgrade headers
- Check CORS settings in backend
- Verify NEXT_PUBLIC_WS_URL uses wss://

**Celery workers not processing:**
- Check Redis connection
- Verify queue names match
- Check Flower for worker status

**Frontend shows "Failed to fetch":**
- Check NEXT_PUBLIC_API_URL
- Verify CORS headers in nginx/backend
- Check browser network tab for errors

**Database connection pool exhausted:**
- Enable PgBouncer (Supabase)
- Reduce Celery worker concurrency
- Increase pool size in SQLAlchemy

## Security Checklist

- [ ] SECRET_KEY is 32+ random bytes
- [ ] DEBUG/ENVIRONMENT=production
- [ ] HTTPS enforced everywhere
- [ ] CORS restricted to your domain
- [ ] Rate limiting enabled (nginx)
- [ ] Security headers configured
- [ ] Database password rotated
- [ ] Redis password set
- [ ] Flower protected with auth
- [ ] Admin panel accessible only via VPN/IP allowlist
- [ ] Sentry DSN configured
- [ ] Backup encryption enabled
- [ ] Dependency scanning in CI/CD

## Scaling Considerations

### Horizontal Scaling

- **Backend**: Increase replicas, use load balancer
- **Celery**: Add more workers per queue
- **Database**: Read replicas, connection pooling
- **Redis**: Cluster mode for high throughput

### Vertical Scaling

- Increase memory/CPU for ML workers (predictions queue)
- Increase database instance size
- Use larger Redis instance

### Cost Optimization

- Use spot/preemptible instances for batch workers
- Schedule heavy ML training during off-peak
- Cache aggressively (Redis + CDN)
- Use connection pooling (PgBouncer)

## Maintenance

### Weekly
- Check error rates in Sentry
- Review slow queries in database
- Verify backup integrity

### Monthly
- Rotate secrets (API keys, JWT secret)
- Update dependencies (security patches)
- Review and optimize slow endpoints
- Test disaster recovery

### Quarterly
- Load test and capacity planning
- Security audit
- Dependency license review
- Documentation updates