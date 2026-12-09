# Production Deployment Guide

## 1. HTTPS Requirement for Browser GPS
Modern browsers **block `navigator.geolocation` on insecure HTTP origins** (except `localhost`). You **must** serve the frontend and API over **HTTPS** (`https://`) with valid TLS certificates in staging and production, and use **WSS** (`wss://`) for WebSockets.

## 2. Database Setup (PostgreSQL + PostGIS)
1. Provision PostgreSQL 15+ with the **PostGIS** extension installed.
2. Create the database and apply the migration:
   ```bash
   psql "$DATABASE_URL" -f backend/migrations/postgres/001_initial_schema.sql
   ```
3. Set environment variables in `.env`:
   ```env
   NODE_ENV=production
   DB_CLIENT=postgres
   DATABASE_URL=postgresql://user:strong_password@db-host:5432/temple_spot_booking
   ALLOW_DEMO_OTP=false
   JWT_SECRET=<64-char-random-hex>
   QR_HMAC_SECRET=<64-char-random-hex>
   CORS_ORIGIN=https://temples.example.org
   ```

## 3. Build & Run Services
```bash
# Backend
cd backend
npm ci
npm run build
npm start

# Frontend (build static assets for Nginx / CDN)
cd ../frontend
npm ci
npm run build
```

## 4. Reverse Proxy (Nginx Example)
Configure Nginx to serve `frontend/dist` and proxy `/api` and `/ws` (with WebSocket upgrade headers) to the Node backend (`127.0.0.1:4000`):
```nginx
location /api/ {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}

location /ws {
    proxy_pass http://127.0.0.1:4000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
```

## 5. Security & Data Retention Checklist
- Rotate `JWT_SECRET` and `QR_HMAC_SECRET` before launch.
- Ensure `ALLOW_DEMO_OTP=false` and configure a real SMS gateway in `backend/src/utils/notifications.ts`.
- Schedule a daily cron job calling `POST /api/admin/retention/cleanup` (or a PostgreSQL pg_cron statement) to clear GPS coordinates older than `LOCATION_RETENTION_DAYS`.
- Remove or disable demo seed accounts (`WHERE is_demo = TRUE`) before production launch.
