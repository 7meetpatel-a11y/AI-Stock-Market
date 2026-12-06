# StockAI Deployment Guide

## Architecture Overview
```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Vercel        │     │   Render        │     │   PostgreSQL    │
│   (Frontend)    │────▶│   (Backend)     │────▶│   (Supabase/    │
│                 │     │                 │     │    Neon/RDS)    │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                              │
                              ▼
                       ┌─────────────────┐
                       │   Redis         │
                       │   (Upstash/     │
                       │    Render)      │
                       └─────────────────┘
```

---

## Prerequisites

1. **GitHub Repository** - Push your code to GitHub
2. **PostgreSQL Database** - Create on Supabase, Neon, or RDS
3. **Redis Instance** - Create on Upstash or use Render Redis
4. **OAuth Apps** - Configure Google & GitHub OAuth credentials
5. **Accounts** - Vercel, Render accounts

---

## Step 1: Prepare PostgreSQL Database

### Option A: Supabase (Recommended - Free Tier)
1. Go to [supabase.com](https://supabase.com) → New Project
2. Save connection string: `postgresql://postgres:[password]@db.[ref].supabase.co:5432/postgres`
3. For asyncpg: `postgresql+asyncpg://postgres:[password]@db.[ref].supabase.co:5432/postgres`

### Option B: Neon (Serverless - Free Tier)
1. Go to [neon.tech](https://neon.tech) → New Project
2. Save connection string from dashboard
3. Add `?sslmode=require` to connection string

### Option C: AWS RDS / Railway / Render PostgreSQL
Follow respective provider documentation.

---

## Step 2: Prepare Redis

### Option A: Upstash (Recommended - Free Tier)
1. Go to [upstash.com](https://upstash.com) → Create Redis Database
2. Save connection string: `redis://default:[password]@[host]:[port]`
3. For SSL: `rediss://default:[password]@[host]:[port]`

### Option B: Render Redis
Created automatically via `render.yaml` blueprint.

---

## Step 3: Configure OAuth Providers

### Google OAuth
1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Create OAuth 2.0 Client ID
3. **Authorized Redirect URIs:**
   - `https://your-backend-name.onrender.com/api/v1/auth/google/callback`
4. Copy **Client ID** and **Client Secret**

### GitHub OAuth
1. Go to [GitHub Settings > Developer Settings > OAuth Apps](https://github.com/settings/developers)
2. New OAuth App
3. **Authorization Callback URL:**
   - `https://your-backend-name.onrender.com/api/v1/auth/github/callback`
4. Copy **Client ID** and generate **Client Secret**

---

## Step 4: Deploy Backend to Render

### Option A: Using Blueprint (Recommended)
1. Push code to GitHub
2. Go to [Render Dashboard](https://dashboard.render.com)
3. New → Blueprint
4. Connect your GitHub repo
5. Render will detect `render.yaml` and create all services
6. Add environment variables from `backend/.env.render.example`
7. Deploy!

### Option B: Manual Service Creation
1. **Web Service:**
   - Build: `pip install --no-cache-dir -r requirements.txt`
   - Start: `alembic upgrade head && gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT --timeout 120 --keep-alive 5`
   - Add all env vars from `.env.render.example`

2. **Worker Services (6x):** Repeat for each queue:
   - market_data, predictions, signals, news, notifications, beat
   - Build: Same as web
   - Start: `celery -A app.workers.celery_app worker -Q [queue] -c [concurrency] --loglevel=info`

---

## Step 5: Run Database Migrations

After backend deploys, run migrations:
```bash
# In Render shell or locally with production DATABASE_URL
DATABASE_URL=your-production-url alembic upgrade head
```

Or add to build command: `alembic upgrade head && gunicorn...`

---

## Step 6: Deploy Frontend to Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. New Project → Import from GitHub
3. Select your repo, set **Root Directory** to `frontend`
4. Vercel auto-detects Next.js
5. Add Environment Variables from `frontend/.env.production.example`:
   - `NEXT_PUBLIC_API_URL` = `https://your-backend-name.onrender.com/api/v1`
   - `NEXT_PUBLIC_WS_URL` = `https://your-backend-name.onrender.com`
   - `NEXT_PUBLIC_APP_URL` = `https://your-frontend-name.vercel.app`
6. Deploy!

---

## Step 7: Update OAuth Redirect URLs

After getting your actual URLs:

### Google Cloud Console
- Update redirect URI to: `https://your-backend.onrender.com/api/v1/auth/google/callback`

### GitHub OAuth App
- Update callback URL to: `https://your-backend.onrender.com/api/v1/auth/github/callback`

### Vercel/Render CORS
- Backend `ALLOWED_ORIGINS` = `https://your-frontend.vercel.app`
- Frontend `NEXT_PUBLIC_API_URL` = `https://your-backend.onrender.com/api/v1`

---

## Step 8: Test OAuth Flow

1. Visit `https://your-frontend.vercel.app/login`
2. Click "Google" → Should redirect to Google consent
3. After consent → Redirects to backend → Creates/finds user → Sets cookies → Redirects to dashboard
4. Same for "GitHub"

---

## Environment Variables Checklist

### Backend (Render)
- [ ] `ENVIRONMENT=production`
- [ ] `SECRET_KEY` (32+ chars, generate with `openssl rand -base64 32`)
- [ ] `DATABASE_URL` (your PostgreSQL connection string)
- [ ] `REDIS_URL` (your Redis connection string)
- [ ] `ALLOWED_ORIGINS` (your Vercel URL)
- [ ] `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URL`
- [ ] `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_REDIRECT_URL`
- [ ] `SMTP_*` (optional, for emails)
- [ ] `VAPID_*` (optional, for push notifications)
- [ ] `SENTRY_DSN` (optional)

### Frontend (Vercel)
- [ ] `NEXT_PUBLIC_API_URL` (your Render backend URL + /api/v1)
- [ ] `NEXT_PUBLIC_WS_URL` (your Render backend URL)
- [ ] `NEXT_PUBLIC_APP_URL` (your Vercel URL)
- [ ] `NEXT_PUBLIC_SENTRY_DSN` (optional)

---

## Troubleshooting

### OAuth Not Working?
1. Check redirect URLs match exactly in OAuth provider settings
2. Check browser console for CORS errors
3. Verify backend logs for OAuth callback errors
4. Ensure `ALLOWED_ORIGINS` includes Vercel URL

### Database Connection Failed?
1. Verify DATABASE_URL format: `postgresql+asyncpg://user:pass@host:5432/db`
2. Check firewall/IP allowlist (Supabase/Neon: allow all or Render IPs)
3. Run migrations: `alembic upgrade head`

### Redis Connection Failed?
1. Verify REDIS_URL format
2. For Upstash: use `rediss://` for SSL
3. Check Redis instance allows external connections

### CORS Errors?
```python
# In backend main.py - ensure this matches:
CORS_ORIGINS = ["https://your-frontend.vercel.app"]
# Not: "https://your-frontend.vercel.app/" (no trailing slash)
```

---

## Production Considerations

1. **SSL/TLS** - Handled automatically by Vercel & Render
2. **Custom Domains** - Add in Vercel/Render settings
3. **Monitoring** - Sentry DSN in both frontend & backend
4. **Backups** - Enable PostgreSQL point-in-time recovery
5. **Scaling** - Upgrade Render plans for more workers
6. **Secrets** - Never commit `.env` files, use platform secret management

---

## Quick Commands

```bash
# Generate secret key
openssl rand -base64 32

# Run migrations locally against production DB
DATABASE_URL=your-prod-url alembic upgrade head

# Test backend health
curl https://your-backend.onrender.com/health

# Test OAuth URLs
curl https://your-backend.onrender.com/api/v1/auth/google
curl https://your-backend.onrender.com/api/v1/auth/github
```

---

## Support

- Backend logs: Render Dashboard → Service → Logs
- Frontend logs: Vercel Dashboard → Project → Functions → Logs
- Database: Supabase/Neon Dashboard → Logs
- Redis: Upstash Dashboard → Logs