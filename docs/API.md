# REST & WebSocket API Reference

Base URL: `http://localhost:4000`

All protected routes require `Authorization: Bearer <JWT>`.

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
Register a new devotee account and trigger a 6-digit OTP challenge.
- **Body**: `{ "full_name": "Lakshmi Nair", "mobile_number": "9876543210", "preferred_language": "en" }`
- **Response `201`**: `{ "message": "...", "mobile_number": "+919876543210", "requires_otp": true, "expires_in_seconds": 300 }`

### `POST /api/auth/login`
- **OTP Flow**: `{ "mobile_number": "+919876543210" }` -> issues 6-digit OTP.
- **Password Flow (Staff/Admin)**: `{ "mobile_number": "+919876500001", "password": "Demo@1234" }` -> returns `{ "token": "...", "user": { ... } }`.

### `POST /api/auth/verify-otp`
- **Body**: `{ "mobile_number": "+919876543210", "otp": "123456" }`
- **Response `200`**: `{ "token": "<jwt>", "user": { "id": 1, "role": "devotee", ... } }`

### `GET /api/auth/me`
Returns the authenticated user profile.

---

## Temples (`/api/temples`)

- `GET /api/temples?q=<search>` — List temples with live queue token and today's remaining capacity.
- `GET /api/temples/:id` — Temple details + upcoming `queue_slots`.
- `GET /api/temples/:id/geofence` — Temple geofence center coordinates, radius (meters), and `booking_enabled` status.
- `GET /api/temples/:id/slots?date=YYYY-MM-DD` — Filter queue slots by date.

---

## Geolocation (`/api/location`)

### `POST /api/location/verify`
Evaluates submitted coordinates against the temple's geofence using Haversine distance, accuracy validation, and travel-velocity spoofing heuristics.
- **Body**: `{ "temple_id": 1, "latitude": 8.4832, "longitude": 76.9436, "accuracy": 14 }`
- **Response `200`**:
```json
{
  "temple_id": 1,
  "distance_meters": 33.36,
  "geofence_radius_meters": 300,
  "inside_geofence": true,
  "accuracy_valid": true,
  "booking_enabled": true,
  "booking_status": "ELIGIBLE",
  "eligible": true,
  "risk_score": 0,
  "risk_flags": [],
  "message": "Location verified within temple geofence."
}
```

---

## Bookings (`/api/bookings`)

- `POST /api/bookings` *(Authenticated)* — Transactional spot booking. Independently re-verifies GPS coordinates on the server, prevents duplicate active bookings per temple/date, atomically increments `queue_slots.booked_count`, assigns a unique daily `token_number`, and generates an HMAC-SHA256 signed QR payload + PNG DataURL.
- `GET /api/bookings/my` *(Authenticated)* — User's active bookings (with live `queue_position`, `personal_wait_minutes`, and QR DataURL) and booking history.
- `GET /api/bookings/:id` *(Authenticated owner/staff)* — Single booking details.
- `DELETE /api/bookings/:id` *(Authenticated owner/admin)* — Cancels booking and atomically releases slot capacity.

---

## Queue & Operator Controls (`/api/queue`, `/api/operator/queue`)

- `GET /api/queue/:temple_id` — Public live queue snapshot (`current_token`, `currently_serving`, `estimated_wait_time`, `waiting_count`, `recent_tokens`).
- `POST /api/operator/queue/verify-qr` *(Operator/Admin)* — Verifies HMAC signature, expiry, temple match, and duplicate scan status.
- `POST /api/operator/queue/:booking_id/checkin` *(Operator/Admin)* — Marks devotee `checked_in` once (`qr_scan_count = 1`); blocks duplicate scans with `409 Conflict`.
- `POST /api/operator/queue/next` *(Operator/Admin)* — Completes current `serving` token and calls next `checked_in` (or `confirmed`) token.
- `POST /api/operator/queue/:booking_id/complete` *(Operator/Admin)* — Marks devotee `served`.
- `POST /api/operator/queue/:booking_id/absent` *(Operator/Admin)* — Marks devotee `absent`.

---

## Admin (`/api/admin`)

- `GET /api/admin/dashboard?temple_id=1` — Daily KPIs and active bookings.
- `GET /api/admin/reports?temple_id=1` — Daily summaries, peak-hour slot utilization, and audit logs.
- `POST /api/admin/temples` — Register a new temple and initialize default slots.
- `PUT /api/admin/temples/:id` — Update temple details.
- `PUT /api/admin/temples/:id/settings` — Update geofence coordinates/radius, daily capacity, timings, or emergency `booking_enabled` toggle.
- `POST /api/admin/temples/:id/slots` — Add a new queue slot.
- `POST /api/admin/retention/cleanup` — Anonymize GPS coordinates older than `LOCATION_RETENTION_DAYS`.

---

## WebSockets (`/ws`)

Connect to `ws://localhost:4000/ws?templeId=1` or send:
```json
{ "action": "subscribe", "templeId": 1 }
```
Server broadcasts events:
- `BOOKING_CREATED`
- `BOOKING_CANCELLED`
- `BOOKING_CHECKED_IN`
- `BOOKING_COMPLETED`
- `TOKEN_CALLED`
- `QUEUE_UPDATED`
- `TEMPLE_SETTINGS_UPDATED`
