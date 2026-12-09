-- ==============================================================================
-- Temple Spot Booking & GPS Geofencing System
-- SQLite Initial Migration (001_initial_schema.sql)
-- Mirrors PostgreSQL schema for zero-dependency local dev, demo, and CI tests.
-- ==============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name          TEXT NOT NULL,
    mobile_number      TEXT NOT NULL UNIQUE,
    password_hash      TEXT NOT NULL,
    role               TEXT NOT NULL CHECK (role IN ('devotee', 'admin', 'operator')),
    assigned_temple_id INTEGER NULL REFERENCES temples (id) ON DELETE SET NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ml')),
    is_demo            INTEGER NOT NULL DEFAULT 0,
    created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_users_mobile ON users (mobile_number);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

CREATE TABLE IF NOT EXISTS otp_challenges (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile_number TEXT NOT NULL,
    otp_hash      TEXT NOT NULL,
    expires_at    TEXT NOT NULL,
    verified      INTEGER NOT NULL DEFAULT 0,
    attempts      INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_otp_mobile_created ON otp_challenges (mobile_number, created_at DESC);

CREATE TABLE IF NOT EXISTS temples (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    temple_name             TEXT NOT NULL,
    temple_name_ml          TEXT NOT NULL DEFAULT '',
    address                 TEXT NOT NULL,
    district                TEXT NOT NULL DEFAULT 'Kerala',
    image_url               TEXT NOT NULL DEFAULT '',
    description             TEXT NOT NULL DEFAULT '',
    latitude                REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude               REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    geofence_radius         INTEGER NOT NULL DEFAULT 300 CHECK (geofence_radius BETWEEN 25 AND 5000),
    daily_capacity          INTEGER NOT NULL DEFAULT 500 CHECK (daily_capacity >= 1),
    opening_time            TEXT NOT NULL DEFAULT '04:30',
    closing_time            TEXT NOT NULL DEFAULT '20:30',
    booking_enabled         INTEGER NOT NULL DEFAULT 1,
    allow_multiple_bookings INTEGER NOT NULL DEFAULT 0,
    avg_service_minutes     INTEGER NOT NULL DEFAULT 3 CHECK (avg_service_minutes BETWEEN 1 AND 60),
    is_demo                 INTEGER NOT NULL DEFAULT 0,
    created_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_temples_booking_enabled ON temples (booking_enabled);

CREATE TABLE IF NOT EXISTS queue_slots (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    temple_id    INTEGER NOT NULL REFERENCES temples (id) ON DELETE CASCADE,
    slot_date    TEXT NOT NULL,
    start_time   TEXT NOT NULL,
    end_time     TEXT NOT NULL,
    category     TEXT NOT NULL DEFAULT 'General Darshan',
    capacity     INTEGER NOT NULL CHECK (capacity >= 1),
    booked_count INTEGER NOT NULL DEFAULT 0 CHECK (booked_count >= 0 AND booked_count <= capacity),
    status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'closed', 'suspended')),
    UNIQUE (temple_id, slot_date, start_time, end_time, category)
);

CREATE INDEX IF NOT EXISTS idx_slots_temple_date ON queue_slots (temple_id, slot_date, status);

CREATE TABLE IF NOT EXISTS bookings (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_reference   TEXT NOT NULL UNIQUE,
    user_id             INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    temple_id           INTEGER NOT NULL REFERENCES temples (id) ON DELETE CASCADE,
    slot_id             INTEGER NOT NULL REFERENCES queue_slots (id) ON DELETE RESTRICT,
    slot_date           TEXT NOT NULL,
    token_number        INTEGER NOT NULL CHECK (token_number >= 1),
    booking_status      TEXT NOT NULL DEFAULT 'confirmed'
                        CHECK (booking_status IN ('confirmed', 'checked_in', 'serving', 'served', 'cancelled', 'absent', 'expired')),
    booking_latitude    REAL NULL,
    booking_longitude   REAL NULL,
    location_accuracy   REAL NULL,
    distance_meters     REAL NOT NULL,
    risk_score          INTEGER NOT NULL DEFAULT 0,
    risk_flags          TEXT NOT NULL DEFAULT '[]',
    booking_timestamp   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    checked_in_at       TEXT NULL,
    served_at           TEXT NULL,
    qr_code_reference   TEXT NOT NULL UNIQUE,
    qr_scan_count       INTEGER NOT NULL DEFAULT 0,
    UNIQUE (temple_id, slot_date, token_number)
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_status ON bookings (user_id, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_temple_date_status ON bookings (temple_id, slot_date, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_reference ON bookings (booking_reference);

CREATE TABLE IF NOT EXISTS queue_status (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    temple_id           INTEGER NOT NULL UNIQUE REFERENCES temples (id) ON DELETE CASCADE,
    current_token       INTEGER NOT NULL DEFAULT 0,
    currently_serving   TEXT NULL,
    estimated_wait_time INTEGER NOT NULL DEFAULT 0,
    updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NULL REFERENCES users (id) ON DELETE SET NULL,
    temple_id  INTEGER NULL REFERENCES temples (id) ON DELETE SET NULL,
    action     TEXT NOT NULL,
    ip_address TEXT NULL,
    timestamp  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    details    TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_audit_temple_time ON audit_logs (temple_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON audit_logs (user_id, timestamp DESC);
