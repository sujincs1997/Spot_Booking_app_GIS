import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getTodayIstDate } from '../db/seed.js';
import { authenticate, logAudit, requireRole } from '../middleware/auth.js';
const templeCreateSchema = z.object({
    temple_name: z.string().trim().min(3).max(180),
    temple_name_ml: z.string().trim().max(240).optional().default(''),
    address: z.string().trim().min(5).max(500),
    district: z.string().trim().min(2).max(80).optional().default('Kerala'),
    image_url: z.string().trim().optional().default(''),
    description: z.string().trim().optional().default(''),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    geofence_radius: z.number().int().min(25).max(5000).default(300),
    daily_capacity: z.number().int().min(1).max(100000).default(500),
    opening_time: z.string().min(4).max(10).default('04:30'),
    closing_time: z.string().min(4).max(10).default('20:30'),
    booking_enabled: z.boolean().default(true),
    allow_multiple_bookings: z.boolean().default(false),
    avg_service_minutes: z.number().int().min(1).max(60).default(3),
});
const templeUpdateSchema = templeCreateSchema.partial();
const settingsSchema = z.object({
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    geofence_radius: z.number().int().min(25).max(5000).optional(),
    daily_capacity: z.number().int().min(1).max(100000).optional(),
    opening_time: z.string().min(4).max(10).optional(),
    closing_time: z.string().min(4).max(10).optional(),
    booking_enabled: z.boolean().optional(),
    allow_multiple_bookings: z.boolean().optional(),
    avg_service_minutes: z.number().int().min(1).max(60).optional(),
});
const createSlotSchema = z.object({
    slot_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    start_time: z.string().min(4).max(10),
    end_time: z.string().min(4).max(10),
    category: z.string().min(2).max(60).default('General Darshan'),
    capacity: z.number().int().min(1).max(10000),
});
export function createAdminRouter(db, queueHub) {
    const router = Router();
    router.use(authenticate, requireRole('admin'));
    router.get('/dashboard', async (req, res) => {
        const templeIdParam = req.query.temple_id ? Number(req.query.temple_id) : null;
        const today = getTodayIstDate(0);
        const summary = await db.queryOne(`SELECT
         COUNT(*) AS total_bookings_today,
         SUM(CASE WHEN booking_status IN ('confirmed', 'checked_in', 'serving') THEN 1 ELSE 0 END) AS active_queue_count,
         SUM(CASE WHEN booking_status = 'checked_in' THEN 1 ELSE 0 END) AS checked_in_count,
         SUM(CASE WHEN booking_status = 'served' THEN 1 ELSE 0 END) AS served_count,
         SUM(CASE WHEN booking_status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
         SUM(CASE WHEN booking_status = 'absent' THEN 1 ELSE 0 END) AS absent_count
       FROM bookings
       WHERE slot_date = ? AND (? IS NULL OR temple_id = ?)`, [today, templeIdParam, templeIdParam]);
        const capacityRow = await db.queryOne(`SELECT
         COALESCE(SUM(capacity), 0) AS total_capacity,
         COALESCE(SUM(booked_count), 0) AS total_booked
       FROM queue_slots
       WHERE slot_date = ? AND status != 'suspended' AND (? IS NULL OR temple_id = ?)`, [today, templeIdParam, templeIdParam]);
        const activeBookings = await db.query(`SELECT b.*, u.full_name, u.mobile_number, t.temple_name, s.start_time, s.end_time, s.category
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN temples t ON t.id = b.temple_id
       JOIN queue_slots s ON s.id = b.slot_id
       WHERE b.slot_date = ? AND (? IS NULL OR b.temple_id = ?)
       ORDER BY b.id DESC
       LIMIT 100`, [today, templeIdParam, templeIdParam]);
        const totalCap = Number(capacityRow?.total_capacity ?? 0);
        const totalBooked = Number(capacityRow?.total_booked ?? 0);
        res.json({
            date: today,
            kpis: {
                total_bookings_today: Number(summary?.total_bookings_today ?? 0),
                active_queue: Number(summary?.active_queue_count ?? 0),
                checked_in: Number(summary?.checked_in_count ?? 0),
                served_devotees: Number(summary?.served_count ?? 0),
                cancelled_bookings: Number(summary?.cancelled_count ?? 0),
                absent_devotees: Number(summary?.absent_count ?? 0),
                total_slot_capacity: totalCap,
                available_capacity: Math.max(0, totalCap - totalBooked),
            },
            active_bookings: activeBookings,
        });
    });
    router.get('/reports', async (req, res) => {
        const templeIdParam = req.query.temple_id ? Number(req.query.temple_id) : null;
        const dailyStats = await db.query(`SELECT slot_date,
              COUNT(*) AS total_bookings,
              SUM(CASE WHEN booking_status = 'served' THEN 1 ELSE 0 END) AS served,
              SUM(CASE WHEN booking_status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
              SUM(CASE WHEN booking_status = 'absent' THEN 1 ELSE 0 END) AS absent,
              ROUND(AVG(distance_meters), 1) AS avg_distance_meters
       FROM bookings
       WHERE (? IS NULL OR temple_id = ?)
       GROUP BY slot_date
       ORDER BY slot_date DESC
       LIMIT 30`, [templeIdParam, templeIdParam]);
        const peakSlots = await db.query(`SELECT s.start_time, s.end_time, s.category,
              SUM(s.booked_count) AS total_booked,
              SUM(s.capacity) AS total_capacity
       FROM queue_slots s
       WHERE (? IS NULL OR s.temple_id = ?)
       GROUP BY s.start_time, s.end_time, s.category
       ORDER BY total_booked DESC`, [templeIdParam, templeIdParam]);
        const recentAudits = await db.query(`SELECT a.*, u.full_name, u.role
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE (? IS NULL OR a.temple_id = ?)
       ORDER BY a.id DESC
       LIMIT 50`, [templeIdParam, templeIdParam]);
        res.json({
            daily_stats: dailyStats,
            peak_slots: peakSlots,
            recent_audits: recentAudits,
        });
    });
    router.post('/temples', async (req, res) => {
        const parsed = templeCreateSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid temple payload' });
            return;
        }
        const d = parsed.data;
        const insertRes = await db.execute(`INSERT INTO temples (
         temple_name, temple_name_ml, address, district, image_url, description,
         latitude, longitude, geofence_radius, daily_capacity,
         opening_time, closing_time, booking_enabled, allow_multiple_bookings, avg_service_minutes, is_demo
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`, [
            d.temple_name,
            d.temple_name_ml,
            d.address,
            d.district,
            d.image_url,
            d.description,
            d.latitude,
            d.longitude,
            d.geofence_radius,
            d.daily_capacity,
            d.opening_time,
            d.closing_time,
            d.booking_enabled ? 1 : 0,
            d.allow_multiple_bookings ? 1 : 0,
            d.avg_service_minutes,
        ]);
        const templeId = insertRes.lastInsertRowid;
        await db.execute(`INSERT INTO queue_status (temple_id, current_token, currently_serving, estimated_wait_time)
       VALUES (?, 0, 'Not Started', 0)`, [templeId]);
        // Seed default slots for today
        const today = getTodayIstDate(0);
        const defaultSlots = [
            { start: '06:00', end: '09:00', category: 'General Darshan', capacity: Math.max(20, Math.floor(d.daily_capacity * 0.4)) },
            { start: '09:00', end: '12:00', category: 'Special Darshan', capacity: Math.max(20, Math.floor(d.daily_capacity * 0.3)) },
            { start: '16:30', end: '20:00', category: 'General Darshan', capacity: Math.max(20, Math.floor(d.daily_capacity * 0.3)) },
        ];
        for (const s of defaultSlots) {
            await db.execute(`INSERT INTO queue_slots (temple_id, slot_date, start_time, end_time, category, capacity, booked_count, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'open')`, [templeId, today, s.start, s.end, s.category, s.capacity]);
        }
        await logAudit(db, {
            userId: req.user.id,
            templeId,
            action: 'TEMPLE_CREATED',
            ipAddress: req.ip,
            details: { temple_name: d.temple_name, geofence_radius: d.geofence_radius },
        });
        const temple = await db.queryOne('SELECT * FROM temples WHERE id = ?', [templeId]);
        res.status(201).json({ temple });
    });
    router.put('/temples/:id', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const parsed = templeUpdateSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload' });
            return;
        }
        const existing = await db.queryOne('SELECT * FROM temples WHERE id = ?', [templeId]);
        if (!existing) {
            res.status(404).json({ error: 'Temple not found.' });
            return;
        }
        const d = parsed.data;
        await db.execute(`UPDATE temples SET
         temple_name = ?,
         temple_name_ml = ?,
         address = ?,
         district = ?,
         image_url = ?,
         description = ?,
         latitude = ?,
         longitude = ?,
         geofence_radius = ?,
         daily_capacity = ?,
         opening_time = ?,
         closing_time = ?,
         booking_enabled = ?,
         allow_multiple_bookings = ?,
         avg_service_minutes = ?,
         updated_at = ?
       WHERE id = ?`, [
            d.temple_name ?? existing.temple_name,
            d.temple_name_ml ?? existing.temple_name_ml,
            d.address ?? existing.address,
            d.district ?? existing.district,
            d.image_url ?? existing.image_url,
            d.description ?? existing.description,
            d.latitude ?? existing.latitude,
            d.longitude ?? existing.longitude,
            d.geofence_radius ?? existing.geofence_radius,
            d.daily_capacity ?? existing.daily_capacity,
            d.opening_time ?? existing.opening_time,
            d.closing_time ?? existing.closing_time,
            d.booking_enabled !== undefined
                ? d.booking_enabled
                    ? 1
                    : 0
                : existing.booking_enabled,
            d.allow_multiple_bookings !== undefined
                ? d.allow_multiple_bookings
                    ? 1
                    : 0
                : existing.allow_multiple_bookings,
            d.avg_service_minutes ?? existing.avg_service_minutes,
            new Date().toISOString(),
            templeId,
        ]);
        await logAudit(db, {
            userId: req.user.id,
            templeId,
            action: 'TEMPLE_UPDATED',
            ipAddress: req.ip,
            details: d,
        });
        const updated = await db.queryOne('SELECT * FROM temples WHERE id = ?', [templeId]);
        queueHub.broadcast({
            type: 'TEMPLE_SETTINGS_UPDATED',
            templeId,
            payload: { temple: updated },
        });
        res.json({ temple: updated });
    });
    router.put('/temples/:id/settings', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const parsed = settingsSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings payload' });
            return;
        }
        const existing = await db.queryOne('SELECT * FROM temples WHERE id = ?', [templeId]);
        if (!existing) {
            res.status(404).json({ error: 'Temple not found.' });
            return;
        }
        const s = parsed.data;
        await db.execute(`UPDATE temples SET
         latitude = ?,
         longitude = ?,
         geofence_radius = ?,
         daily_capacity = ?,
         opening_time = ?,
         closing_time = ?,
         booking_enabled = ?,
         allow_multiple_bookings = ?,
         avg_service_minutes = ?,
         updated_at = ?
       WHERE id = ?`, [
            s.latitude ?? existing.latitude,
            s.longitude ?? existing.longitude,
            s.geofence_radius ?? existing.geofence_radius,
            s.daily_capacity ?? existing.daily_capacity,
            s.opening_time ?? existing.opening_time,
            s.closing_time ?? existing.closing_time,
            s.booking_enabled !== undefined
                ? s.booking_enabled
                    ? 1
                    : 0
                : existing.booking_enabled,
            s.allow_multiple_bookings !== undefined
                ? s.allow_multiple_bookings
                    ? 1
                    : 0
                : existing.allow_multiple_bookings,
            s.avg_service_minutes ?? existing.avg_service_minutes,
            new Date().toISOString(),
            templeId,
        ]);
        await logAudit(db, {
            userId: req.user.id,
            templeId,
            action: 'TEMPLE_SETTINGS_UPDATED',
            ipAddress: req.ip,
            details: s,
        });
        const updated = await db.queryOne('SELECT * FROM temples WHERE id = ?', [templeId]);
        const normalized = updated
            ? {
                ...updated,
                booking_enabled: Boolean(updated.booking_enabled),
                allow_multiple_bookings: Boolean(updated.allow_multiple_bookings),
            }
            : null;
        queueHub.broadcast({
            type: 'TEMPLE_SETTINGS_UPDATED',
            templeId,
            payload: { temple: normalized },
        });
        res.json({ temple: normalized });
    });
    router.post('/temples/:id/slots', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const parsed = createSlotSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid slot payload' });
            return;
        }
        const d = parsed.data;
        try {
            const result = await db.execute(`INSERT INTO queue_slots (temple_id, slot_date, start_time, end_time, category, capacity, booked_count, status)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'open')`, [templeId, d.slot_date, d.start_time, d.end_time, d.category, d.capacity]);
            const slot = await db.queryOne('SELECT * FROM queue_slots WHERE id = ?', [
                result.lastInsertRowid,
            ]);
            res.status(201).json({ slot });
        }
        catch {
            res.status(409).json({ error: 'A slot with this date, time range, and category already exists.' });
        }
    });
    router.post('/retention/cleanup', async (req, res) => {
        const cutoffIso = new Date(Date.now() - env.locationRetentionDays * 86400 * 1000).toISOString();
        const result = await db.execute(`UPDATE bookings
       SET booking_latitude = NULL, booking_longitude = NULL, location_accuracy = NULL
       WHERE booking_timestamp < ? AND booking_latitude IS NOT NULL`, [cutoffIso]);
        await logAudit(db, {
            userId: req.user.id,
            action: 'LOCATION_RETENTION_CLEANUP',
            ipAddress: req.ip,
            details: { cutoff: cutoffIso, anonymized_records: result.changes },
        });
        res.json({
            message: 'Location retention policy applied.',
            retention_days: env.locationRetentionDays,
            anonymized_records: result.changes,
        });
    });
    return router;
}
//# sourceMappingURL=admin.routes.js.map