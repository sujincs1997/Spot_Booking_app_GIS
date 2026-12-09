import { Router } from 'express';
import { getTodayIstDate } from '../db/seed.js';
export function createTemplesRouter(db) {
    const router = Router();
    router.get('/', async (req, res) => {
        const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
        const today = getTodayIstDate(0);
        const rows = await db.query(`SELECT t.*,
              qs.current_token,
              qs.currently_serving,
              qs.estimated_wait_time,
              (SELECT SUM(s.capacity) FROM queue_slots s WHERE s.temple_id = t.id AND s.slot_date = ? AND s.status != 'suspended') AS today_capacity,
              (SELECT SUM(s.booked_count) FROM queue_slots s WHERE s.temple_id = t.id AND s.slot_date = ?) AS today_booked
       FROM temples t
       LEFT JOIN queue_status qs ON qs.temple_id = t.id
       WHERE (? = '' OR LOWER(t.temple_name) LIKE LOWER(?) OR LOWER(t.district) LIKE LOWER(?) OR LOWER(t.address) LIKE LOWER(?))
       ORDER BY t.id ASC`, [today, today, search, `%${search}%`, `%${search}%`, `%${search}%`]);
        const temples = rows.map((r) => ({
            ...r,
            booking_enabled: Boolean(r.booking_enabled),
            allow_multiple_bookings: Boolean(r.allow_multiple_bookings),
            is_demo: Boolean(r.is_demo),
            current_token: Number(r.current_token ?? 0),
            currently_serving: r.currently_serving ?? 'Not Started',
            estimated_wait_time: Number(r.estimated_wait_time ?? 0),
            today_capacity: Number(r.today_capacity ?? r.daily_capacity),
            today_booked: Number(r.today_booked ?? 0),
        }));
        res.json({ temples });
    });
    router.get('/:id', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const row = await db.queryOne(`SELECT t.*, qs.current_token, qs.currently_serving, qs.estimated_wait_time, qs.updated_at AS queue_updated_at
       FROM temples t
       LEFT JOIN queue_status qs ON qs.temple_id = t.id
       WHERE t.id = ?`, [templeId]);
        if (!row) {
            res.status(404).json({ error: 'Temple not found.' });
            return;
        }
        const today = getTodayIstDate(0);
        const slots = await db.query(`SELECT * FROM queue_slots
       WHERE temple_id = ? AND slot_date >= ?
       ORDER BY slot_date ASC, start_time ASC`, [templeId, today]);
        res.json({
            temple: {
                ...row,
                booking_enabled: Boolean(row.booking_enabled),
                allow_multiple_bookings: Boolean(row.allow_multiple_bookings),
                is_demo: Boolean(row.is_demo),
            },
            slots,
        });
    });
    router.get('/:id/geofence', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const temple = await db.queryOne(`SELECT id, temple_name, latitude, longitude, geofence_radius, booking_enabled, opening_time, closing_time
       FROM temples WHERE id = ?`, [templeId]);
        if (!temple) {
            res.status(404).json({ error: 'Temple not found.' });
            return;
        }
        res.json({
            geofence: {
                temple_id: temple.id,
                temple_name: temple.temple_name,
                latitude: temple.latitude,
                longitude: temple.longitude,
                geofence_radius_meters: temple.geofence_radius,
                booking_enabled: Boolean(temple.booking_enabled),
                opening_time: temple.opening_time,
                closing_time: temple.closing_time,
            },
        });
    });
    router.get('/:id/slots', async (req, res) => {
        const templeId = Number(req.params.id);
        if (!Number.isInteger(templeId) || templeId <= 0) {
            res.status(400).json({ error: 'Invalid temple ID.' });
            return;
        }
        const dateFilter = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
            ? req.query.date
            : null;
        const slots = dateFilter
            ? await db.query(`SELECT * FROM queue_slots WHERE temple_id = ? AND slot_date = ? ORDER BY start_time ASC`, [templeId, dateFilter])
            : await db.query(`SELECT * FROM queue_slots WHERE temple_id = ? AND slot_date >= ? ORDER BY slot_date ASC, start_time ASC`, [templeId, getTodayIstDate(0)]);
        res.json({ slots });
    });
    return router;
}
//# sourceMappingURL=temples.routes.js.map