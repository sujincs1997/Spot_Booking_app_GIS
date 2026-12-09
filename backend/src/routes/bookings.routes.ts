import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { getTodayIstDate } from '../db/seed.js';
import { authenticate, logAudit } from '../middleware/auth.js';
import { evaluateGeofence } from '../utils/geo.js';
import { sendBookingConfirmationWhatsApp } from '../utils/notifications.js';
import { createSignedQrPayload, generateQrDataUrl } from '../utils/qr.js';
import { refreshQueueStatus } from '../utils/queueService.js';
import type { QueueHub } from '../ws/queueHub.js';

const createBookingSchema = z.object({
  temple_id: z.number().int().positive(),
  slot_id: z.number().int().positive(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).nullable().optional(),
});

class HttpError extends Error {
  status: number;
  details?: Record<string, unknown>;
  constructor(status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function createBookingsRouter(db: DbClient, queueHub: QueueHub): Router {
  const router = Router();

  router.post('/', authenticate, async (req, res) => {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid booking request' });
      return;
    }

    const { temple_id, slot_id, latitude, longitude, accuracy } = parsed.data;
    const userId = req.user!.id;

    try {
      const created = await db.transaction(async (tx) => {
        const temple = await tx.queryOne<{
          id: number;
          temple_name: string;
          latitude: number;
          longitude: number;
          geofence_radius: number;
          daily_capacity: number;
          booking_enabled: number | boolean;
          allow_multiple_bookings: number | boolean;
          avg_service_minutes: number;
        }>('SELECT * FROM temples WHERE id = ?', [temple_id]);

        if (!temple) {
          throw new HttpError(404, 'Temple not found.');
        }

        if (!Boolean(temple.booking_enabled)) {
          throw new HttpError(
            403,
            'Spot booking is currently suspended by the temple administration.',
          );
        }

        // Fetch previous booking coordinates for impossible-travel anti-spoofing check
        const prevBooking = await tx.queryOne<{
          booking_latitude: number | null;
          booking_longitude: number | null;
          booking_timestamp: string;
        }>(
          `SELECT booking_latitude, booking_longitude, booking_timestamp
           FROM bookings
           WHERE user_id = ? AND booking_latitude IS NOT NULL AND booking_longitude IS NOT NULL
           ORDER BY id DESC LIMIT 1`,
          [userId],
        );

        // Mandatory server-side GPS geofence verification
        const geoEval = evaluateGeofence({
          userLat: latitude,
          userLng: longitude,
          accuracyMeters: accuracy ?? null,
          templeLat: temple.latitude,
          templeLng: temple.longitude,
          geofenceRadiusMeters: temple.geofence_radius,
          previousSample:
            prevBooking?.booking_latitude != null && prevBooking?.booking_longitude != null
              ? {
                  latitude: prevBooking.booking_latitude,
                  longitude: prevBooking.booking_longitude,
                  timestampIso: prevBooking.booking_timestamp,
                }
              : null,
        });

        if (!geoEval.eligible) {
          throw new HttpError(403, geoEval.reason, {
            code: 'GEOFENCE_VERIFICATION_FAILED',
            distance_meters: geoEval.distanceMeters,
            geofence_radius_meters: geoEval.geofenceRadiusMeters,
            risk_flags: geoEval.riskFlags,
          });
        }

        const slot = await tx.queryOne<{
          id: number;
          temple_id: number;
          slot_date: string;
          start_time: string;
          end_time: string;
          category: string;
          capacity: number;
          booked_count: number;
          status: string;
        }>('SELECT * FROM queue_slots WHERE id = ? AND temple_id = ?', [slot_id, temple_id]);

        if (!slot) {
          throw new HttpError(404, 'Selected queue slot was not found for this temple.');
        }

        const todayIst = getTodayIstDate(0);
        if (slot.slot_date < todayIst) {
          throw new HttpError(400, 'Cannot book a slot for a past date.');
        }

        if (slot.status !== 'open') {
          throw new HttpError(409, `Selected slot is currently ${slot.status}.`);
        }

        // Duplicate active booking check
        if (!Boolean(temple.allow_multiple_bookings)) {
          const existingActive = await tx.queryOne<{ id: number; booking_reference: string }>(
            `SELECT id, booking_reference FROM bookings
             WHERE user_id = ? AND temple_id = ? AND slot_date = ?
               AND booking_status IN ('confirmed', 'checked_in', 'serving')`,
            [userId, temple_id, slot.slot_date],
          );
          if (existingActive) {
            throw new HttpError(
              409,
              `You already have an active booking (${existingActive.booking_reference}) at this temple for ${slot.slot_date}.`,
            );
          }
        }

        // Daily temple capacity guard
        const dailyBookedRow = await tx.queryOne<{ cnt: number }>(
          `SELECT COUNT(*) as cnt FROM bookings
           WHERE temple_id = ? AND slot_date = ? AND booking_status NOT IN ('cancelled', 'expired')`,
          [temple_id, slot.slot_date],
        );
        if (Number(dailyBookedRow?.cnt ?? 0) >= temple.daily_capacity) {
          throw new HttpError(409, 'Temple daily spot booking capacity has been reached.');
        }

        // Atomic capacity increment to prevent concurrent overbooking
        const slotUpdate = await tx.execute(
          `UPDATE queue_slots
           SET booked_count = booked_count + 1,
               status = CASE WHEN booked_count + 1 >= capacity THEN 'full' ELSE status END
           WHERE id = ? AND status = 'open' AND booked_count < capacity`,
          [slot_id],
        );

        if (slotUpdate.changes === 0) {
          throw new HttpError(409, 'Selected queue slot is full. Please choose another slot.');
        }

        const maxTokenRow = await tx.queryOne<{ max_token: number | null }>(
          `SELECT MAX(token_number) as max_token FROM bookings WHERE temple_id = ? AND slot_date = ?`,
          [temple_id, slot.slot_date],
        );
        const tokenNumber = Number(maxTokenRow?.max_token ?? 0) + 1;

        const randSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        const dateCompact = slot.slot_date.replace(/-/g, '');
        const bookingReference = `TSB-${dateCompact}-T${temple_id}-${String(tokenNumber).padStart(3, '0')}-${randSuffix}`;

        const qrCodeReference = createSignedQrPayload({
          bookingReference,
          templeId: temple_id,
          tokenNumber,
          slotDate: slot.slot_date,
        });

        const insertBooking = await tx.execute(
          `INSERT INTO bookings (
             booking_reference, user_id, temple_id, slot_id, slot_date, token_number,
             booking_status, booking_latitude, booking_longitude, location_accuracy,
             distance_meters, risk_score, risk_flags, qr_code_reference
           ) VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?)`,
          [
            bookingReference,
            userId,
            temple_id,
            slot_id,
            slot.slot_date,
            tokenNumber,
            latitude,
            longitude,
            geoEval.accuracyMeters,
            geoEval.distanceMeters,
            geoEval.riskScore,
            JSON.stringify(geoEval.riskFlags),
            qrCodeReference,
          ],
        );

        return {
          bookingId: insertBooking.lastInsertRowid,
          bookingReference,
          tokenNumber,
          qrCodeReference,
          templeName: temple.temple_name,
          slotDate: slot.slot_date,
          slotStart: slot.start_time,
          slotEnd: slot.end_time,
          category: slot.category,
          distanceMeters: geoEval.distanceMeters,
          riskFlags: geoEval.riskFlags,
        };
      });

      const qrDataUrl = await generateQrDataUrl(created.qrCodeReference);

      await logAudit(db, {
        userId,
        templeId: temple_id,
        action: 'BOOKING_CREATED',
        ipAddress: req.ip,
        details: {
          booking_id: created.bookingId,
          booking_reference: created.bookingReference,
          token_number: created.tokenNumber,
          distance_meters: created.distanceMeters,
          risk_flags: created.riskFlags,
        },
      });

      const queueSnapshot = await refreshQueueStatus(db, temple_id, queueHub, 'BOOKING_CREATED');

      await sendBookingConfirmationWhatsApp({
        mobileNumber: req.user!.mobileNumber,
        templeName: created.templeName,
        bookingReference: created.bookingReference,
        tokenNumber: created.tokenNumber,
        slotDate: created.slotDate,
        slotTime: `${created.slotStart} - ${created.slotEnd}`,
      });

      const booking = await db.queryOne(
        `SELECT b.*, t.temple_name, t.temple_name_ml, t.address AS temple_address,
                s.start_time, s.end_time, s.category
         FROM bookings b
         JOIN temples t ON t.id = b.temple_id
         JOIN queue_slots s ON s.id = b.slot_id
         WHERE b.id = ?`,
        [created.bookingId],
      );

      res.status(201).json({
        message: 'Spot booking confirmed!',
        booking: {
          ...booking,
          qr_data_url: qrDataUrl,
        },
        queue_status: queueSnapshot,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message, ...(err.details ?? {}) });
        return;
      }
      console.error('Booking creation error:', err);
      res.status(500).json({ error: 'Unable to complete booking. Please try again.' });
    }
  });

  router.get('/my', authenticate, async (req, res) => {
    const rows = await db.query<{
      id: number;
      booking_reference: string;
      user_id: number;
      temple_id: number;
      slot_id: number;
      slot_date: string;
      token_number: number;
      booking_status: string;
      distance_meters: number;
      booking_timestamp: string;
      checked_in_at: string | null;
      served_at: string | null;
      qr_code_reference: string;
      temple_name: string;
      temple_name_ml: string;
      temple_address: string;
      avg_service_minutes: number;
      start_time: string;
      end_time: string;
      category: string;
      current_token: number | null;
      currently_serving: string | null;
      estimated_wait_time: number | null;
    }>(
      `SELECT b.*,
              t.temple_name, t.temple_name_ml, t.address AS temple_address, t.avg_service_minutes,
              s.start_time, s.end_time, s.category,
              qs.current_token, qs.currently_serving, qs.estimated_wait_time
       FROM bookings b
       JOIN temples t ON t.id = b.temple_id
       JOIN queue_slots s ON s.id = b.slot_id
       LEFT JOIN queue_status qs ON qs.temple_id = b.temple_id
       WHERE b.user_id = ?
       ORDER BY b.id DESC`,
      [req.user!.id],
    );

    const bookings = await Promise.all(
      rows.map(async (b) => {
        let queuePosition = 0;
        if (['confirmed', 'checked_in', 'serving'].includes(b.booking_status)) {
          const ahead = await db.queryOne<{ cnt: number }>(
            `SELECT COUNT(*) AS cnt FROM bookings
             WHERE temple_id = ? AND slot_date = ?
               AND booking_status IN ('confirmed', 'checked_in', 'serving')
               AND token_number < ?`,
            [b.temple_id, b.slot_date, b.token_number],
          );
          queuePosition = Number(ahead?.cnt ?? 0) + (b.booking_status === 'serving' ? 0 : 1);
        }
        const qrDataUrl = await generateQrDataUrl(b.qr_code_reference);
        return {
          ...b,
          queue_position: queuePosition,
          personal_wait_minutes:
            b.booking_status === 'serving'
              ? 0
              : Math.max(0, queuePosition - 1) * Number(b.avg_service_minutes ?? 3),
          qr_data_url: qrDataUrl,
        };
      }),
    );

    res.json({ bookings });
  });

  router.get('/:id', authenticate, async (req, res) => {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const row = await db.queryOne<{
      id: number;
      user_id: number;
      temple_id: number;
      slot_date: string;
      token_number: number;
      booking_status: string;
      qr_code_reference: string;
      avg_service_minutes: number;
    }>(
      `SELECT b.*, t.temple_name, t.temple_name_ml, t.address AS temple_address, t.avg_service_minutes,
              s.start_time, s.end_time, s.category,
              qs.current_token, qs.currently_serving, qs.estimated_wait_time
       FROM bookings b
       JOIN temples t ON t.id = b.temple_id
       JOIN queue_slots s ON s.id = b.slot_id
       LEFT JOIN queue_status qs ON qs.temple_id = b.temple_id
       WHERE b.id = ?`,
      [bookingId],
    );

    if (!row) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (row.user_id !== req.user!.id && req.user!.role === 'devotee') {
      res.status(403).json({ error: 'You are not authorized to view this booking.' });
      return;
    }

    let queuePosition = 0;
    if (['confirmed', 'checked_in', 'serving'].includes(row.booking_status)) {
      const ahead = await db.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM bookings
         WHERE temple_id = ? AND slot_date = ?
           AND booking_status IN ('confirmed', 'checked_in', 'serving')
           AND token_number < ?`,
        [row.temple_id, row.slot_date, row.token_number],
      );
      queuePosition = Number(ahead?.cnt ?? 0) + (row.booking_status === 'serving' ? 0 : 1);
    }

    const qrDataUrl = await generateQrDataUrl(row.qr_code_reference);
    res.json({
      booking: {
        ...row,
        queue_position: queuePosition,
        personal_wait_minutes: Math.max(0, queuePosition - 1) * Number(row.avg_service_minutes ?? 3),
        qr_data_url: qrDataUrl,
      },
    });
  });

  router.delete('/:id', authenticate, async (req, res) => {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    try {
      const cancelled = await db.transaction(async (tx) => {
        const booking = await tx.queryOne<{
          id: number;
          user_id: number;
          temple_id: number;
          slot_id: number;
          booking_reference: string;
          booking_status: string;
        }>('SELECT * FROM bookings WHERE id = ?', [bookingId]);

        if (!booking) {
          throw new HttpError(404, 'Booking not found.');
        }

        if (booking.user_id !== req.user!.id && req.user!.role !== 'admin') {
          throw new HttpError(403, 'You are not authorized to cancel this booking.');
        }

        if (!['confirmed', 'checked_in'].includes(booking.booking_status)) {
          throw new HttpError(
            409,
            `Booking cannot be cancelled because its status is '${booking.booking_status}'.`,
          );
        }

        await tx.execute(`UPDATE bookings SET booking_status = 'cancelled' WHERE id = ?`, [
          bookingId,
        ]);

        // Release allocated slot capacity and re-open slot if it was marked full
        await tx.execute(
          `UPDATE queue_slots
           SET booked_count = CASE WHEN booked_count > 0 THEN booked_count - 1 ELSE 0 END,
               status = CASE WHEN status = 'full' THEN 'open' ELSE status END
           WHERE id = ?`,
          [booking.slot_id],
        );

        return booking;
      });

      await logAudit(db, {
        userId: req.user!.id,
        templeId: cancelled.temple_id,
        action: 'BOOKING_CANCELLED',
        ipAddress: req.ip,
        details: {
          booking_id: bookingId,
          booking_reference: cancelled.booking_reference,
        },
      });

      const queueSnapshot = await refreshQueueStatus(
        db,
        cancelled.temple_id,
        queueHub,
        'BOOKING_CANCELLED',
      );

      res.json({
        message: 'Booking cancelled and queue slot capacity released.',
        booking_id: bookingId,
        queue_status: queueSnapshot,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('Cancel booking error:', err);
      res.status(500).json({ error: 'Unable to cancel booking.' });
    }
  });

  return router;
}
