# KshetraSeva — Temple Spot Booking & GPS Geofencing Queue System

A full-stack, mobile-first web application for **Temple Spot Booking and Real-Time Queue Management using GPS Geofencing**. Devotees can claim a queue token **only** when physically present inside the temple's configured GPS perimeter, verified independently on the server using the Haversine formula and anti-spoofing heuristics.

---

## Key Capabilities

### 1. GPS Geofencing & Anti-Abuse Security
- **HTML5 Geolocation API** (`enableHighAccuracy: true`) with permission, unavailable, and timeout handling.
- **Interactive Leaflet + OpenStreetMap Map** showing the temple marker, geofence circle, user's GPS position, accuracy halo, and live geodesic distance line.
- **Authoritative Server-Side Validation** (`POST /api/location/verify` and re-validated inside `POST /api/bookings` transaction):
  - Haversine great-circle distance calculation.
  - GPS accuracy threshold check (`GPS_MAX_ACCURACY_METERS`, default 150m).
  - Heuristic risk detection: Null-Island `(0,0)` check, sub-meter synthetic precision flag, and impossible travel velocity detection against prior bookings.
  - Note: Browser-based GPS cannot provide absolute hardware anti-spoofing guarantees; suspicious risk flags trigger `require_operator_verification` at the physical gate counter.
- **Demo GPS Tester**: Included on the Temple Details & Booking pages so reviewers on desktop browsers can test both *Inside Geofence* and *Outside Geofence* flows against the real server validation logic.

### 2. Three Role-Based Portals
- **Devotee / User**: Mobile + OTP registration/login, bilingual English & Malayalam (`മലയാളം`) UI, temple search, GPS eligibility check, slot selection, HMAC-signed QR pass, real-time WebSocket queue tracking, cancellation (releasing slot capacity), and visit history.
- **Queue Operator (`/operator`)**: Camera QR scanner (`html5-qrcode`) + manual payload/reference verifier, HMAC signature verification, duplicate QR check-in prevention, mark arrived / served / absent, and Call Next Token controls.
- **Temple Administrator (`/admin`)**: Live KPIs, interactive map click-to-set temple coordinates, geofence radius presets/slider (100m–2000m), capacity & timing settings, emergency booking suspension toggle, slot & temple creation, peak-hour/daily reports, audit logs, and GPS data retention cleanup.
- **Live Temple Display (`/display/:templeId`)**: High-contrast courtyard display board synced in real time over WebSockets (`/ws`).

---

## Architecture & Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, React Router, Leaflet.js, `html5-qrcode`, Lucide Icons.
- **Backend**: Node.js, Express, TypeScript, WebSockets (`ws`), JWT (`jsonwebtoken`), `bcryptjs`, `qrcode`, `zod`, `helmet`, `express-rate-limit`.
- **Database**:
  - **Production**: PostgreSQL + PostGIS (`backend/migrations/postgres/001_initial_schema.sql` with `GEOGRAPHY(POINT, 4326)`, GiST spatial index, and `check_temple_geofence` PL/pgSQL function).
  - **Local Dev / Zero-Setup Demo**: Built-in Node 24 SQLite (`backend/migrations/sqlite/001_initial_schema.sql`) selected automatically when `DB_CLIENT=sqlite`.

---

## Quick Start (Local Development)

### Prerequisites
- Node.js **v22.13+** or **v24+** (tested on Node v24.16.0)
- npm **10+**

### 1. Configure Environment
```bash
cp .env.example .env
```

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Run Backend & Frontend
Terminal 1 (Backend API + WebSockets on `http://localhost:4000`):
```bash
npm run dev:backend
```

Terminal 2 (Frontend Vite Dev Server on `http://localhost:5173`):
```bash
npm run dev:frontend
```

On startup, the backend automatically applies migrations and seeds **DEMO DATA** (4 Kerala demo temples, today & tomorrow queue slots, and 3 demo role accounts).

---

## Demo Accounts (Testing Only)

| Role | Mobile Number | Authentication |
| :--- | :--- | :--- |
| **Devotee** | `+919876543210` | OTP login (when `ALLOW_DEMO_OTP=true`, the 6-digit OTP is shown in the UI & server logs) |
| **Queue Operator** | `+919876500002` | Password: `Demo@1234` |
| **Temple Admin** | `+919876500001` | Password: `Demo@1234` |

---

## Running Tests & Production Builds

```bash
# Backend unit + Supertest integration suite (14 tests)
npm run test:backend

# TypeScript compile check (Backend)
npm run build:backend

# TypeScript + Vite production bundle (Frontend)
npm run build:frontend
```

---

## Documentation
- [API Reference](docs/API.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
- [PostgreSQL + PostGIS Schema](backend/migrations/postgres/001_initial_schema.sql)
- [SQLite Schema](backend/migrations/sqlite/001_initial_schema.sql)
