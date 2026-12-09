-- ==============================================================================
-- Temple Spot Booking & GPS Geofencing System
-- PostgreSQL + PostGIS Initial Migration (001_initial_schema.sql)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. Users
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    mobile_number   VARCHAR(20) NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            VARCHAR(20) NOT NULL CHECK (role IN ('devotee', 'admin', 'operator')),
    assigned_temple_id INTEGER NULL,
    preferred_language VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ml')),
    is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_mobile ON users (mobile_number);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- ------------------------------------------------------------------------------
-- 2. OTP Challenges
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS otp_challenges (
    id              SERIAL PRIMARY KEY,
    mobile_number   VARCHAR(20) NOT NULL,
    otp_hash        TEXT NOT NULL,
    expires_at      TIMESTAMPTZ NOT NULL,
    verified        BOOLEAN NOT NULL DEFAULT FALSE,
    attempts        INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_mobile_created ON otp_challenges (mobile_number, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. Temples (with PostGIS Geography Point)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS temples (
    id                      SERIAL PRIMARY KEY,
    temple_name             VARCHAR(180) NOT NULL,
    temple_name_ml          VARCHAR(240) NOT NULL DEFAULT '',
    address                 TEXT NOT NULL,
    district                VARCHAR(80) NOT NULL DEFAULT 'Kerala',
    image_url               TEXT NOT NULL DEFAULT '',
    description             TEXT NOT NULL DEFAULT '',
    latitude                DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude               DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    geog                    GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (
                                ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                            ) STORED,
    geofence_radius         INTEGER NOT NULL DEFAULT 300 CHECK (geofence_radius BETWEEN 25 AND 5000),
    daily_capacity          INTEGER NOT NULL DEFAULT 500 CHECK (daily_capacity >= 1),
    opening_time            VARCHAR(10) NOT NULL DEFAULT '04:30',
    closing_time            VARCHAR(10) NOT NULL DEFAULT '20:30',
    booking_enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    allow_multiple_bookings BOOLEAN NOT NULL DEFAULT FALSE,
    avg_service_minutes     INTEGER NOT NULL DEFAULT 3 CHECK (avg_service_minutes BETWEEN 1 AND 60),
    is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_temples_geog ON temples USING GIST (geog);
CREATE INDEX IF NOT EXISTS idx_temples_booking_enabled ON temples (booking_enabled);

ALTER TABLE users
    ADD CONSTRAINT fk_users_assigned_temple
    FOREIGN KEY (assigned_temple_id) REFERENCES temples (id) ON DELETE SET NULL;

-- ------------------------------------------------------------------------------
-- 4. Queue_Slots
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS queue_slots (
    id              SERIAL PRIMARY KEY,
    temple_id       INTEGER NOT NULL REFERENCES temples (id) ON DELETE CASCADE,
    slot_date       DATE NOT NULL,
    start_time      VARCHAR(10) NOT NULL,
    end_time        VARCHAR(10) NOT NULL,
    category        VARCHAR(60) NOT NULL DEFAULT 'General Darshan',
    capacity        INTEGER NOT NULL CHECK (capacity >= 1),
    booked_count    INTEGER NOT NULL DEFAULT 0 CHECK (booked_count >= 0 AND booked_count <= capacity),
    status          VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'closed', 'suspended')),
    UNIQUE (temple_id, slot_date, start_time, end_time, category)
);

CREATE INDEX IF NOT EXISTS idx_slots_temple_date ON queue_slots (temple_id, slot_date, status);

-- ------------------------------------------------------------------------------
-- 5. Bookings
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
    id                  SERIAL PRIMARY KEY,
    booking_reference   VARCHAR(40) NOT NULL UNIQUE,
    user_id             INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    temple_id           INTEGER NOT NULL REFERENCES temples (id) ON DELETE CASCADE,
    slot_id             INTEGER NOT NULL REFERENCES queue_slots (id) ON DELETE RESTRICT,
    slot_date           DATE NOT NULL,
    token_number        INTEGER NOT NULL CHECK (token_number >= 1),
    booking_status      VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                        CHECK (booking_status IN ('confirmed', 'checked_in', 'serving', 'served', 'cancelled', 'absent', 'expired')),
    booking_latitude    DOUBLE PRECISION NULL,
    booking_longitude   DOUBLE PRECISION NULL,
    location_accuracy   DOUBLE PRECISION NULL,
    distance_meters     DOUBLE PRECISION NOT NULL,
    risk_score          INTEGER NOT NULL DEFAULT 0,
    risk_flags          TEXT NOT NULL DEFAULT '[]',
    booking_timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checked_in_at       TIMESTAMPTZ NULL,
    served_at           TIMESTAMPTZ NULL,
    qr_code_reference   TEXT NOT NULL UNIQUE,
    qr_scan_count       INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uq_temple_date_token UNIQUE (temple_id, slot_date, token_number)
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_status ON bookings (user_id, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_temple_date_status ON bookings (temple_id, slot_date, booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_reference ON bookings (booking_reference);

-- ------------------------------------------------------------------------------
-- 6. Queue_Status
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS queue_status (
    id                  SERIAL PRIMARY KEY,
    temple_id           INTEGER NOT NULL UNIQUE REFERENCES temples (id) ON DELETE CASCADE,
    current_token       INTEGER NOT NULL DEFAULT 0,
    currently_serving   VARCHAR(60) NULL,
    estimated_wait_time INTEGER NOT NULL DEFAULT 0,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 7. Audit_Logs
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id          BIGSERIAL PRIMARY KEY,
    user_id     INTEGER NULL REFERENCES users (id) ON DELETE SET NULL,
    temple_id   INTEGER NULL REFERENCES temples (id) ON DELETE SET NULL,
    action      VARCHAR(80) NOT NULL,
    ip_address  VARCHAR(64) NULL,
    timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    details     JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_temple_time ON audit_logs (temple_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON audit_logs (user_id, timestamp DESC);

-- ------------------------------------------------------------------------------
-- Example PostGIS Spatial Geofence Query Function
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION check_temple_geofence(
    p_temple_id INTEGER,
    p_lat DOUBLE PRECISION,
    p_lng DOUBLE PRECISION
)
RETURNS TABLE (
    distance_meters DOUBLE PRECISION,
    geofence_radius INTEGER,
    is_eligible BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ST_Distance(
            t.geog,
            ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography
        ) AS distance_meters,
        t.geofence_radius,
        ST_DWithin(
            t.geog,
            ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
            t.geofence_radius
        ) AS is_eligible
    FROM temples t
    WHERE t.id = p_temple_id;
END;
$$ LANGUAGE plpgsql STABLE;
