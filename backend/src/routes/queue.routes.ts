import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { getTodayIstDate } from '../db/seed.js';
import { authenticate, logAudit, requireRole } from '../middleware/auth.js';
import { verifySignedQrPayload } from '../utils/qr.js';
import { refreshQueueStatus } from '../utils/queueService.js';
import type { QueueHub } from '../ws/queueHub.js';

const verifyQrSchema = z.object({
  qr_payload: z.string().min(4),
  temple_id: z.number().int().positive().optional(),
});

const nextQueueSchema = z.object({
  temple_id: z.number().int().positive(),
  allow_confirmed_fallback: z.boolean().optional(),
});

export function createQueueRouter(db: DbClient, queueHub: QueueHub): {
  publicQueueRouter: Router;
  operatorQueueRouter: Router;
} {
  const publicQueueRouter = Router();
  const operatorQueueRouter = Router();

  // Public live queue snapshot
  publicQueueRouter.get('/:temple_id', async (req, res) => {
    const templeId = Number(req.params.temple_id);
    if (!Number.isInteger(templeId) || templeId <= 0) {
      res.status(400).json({ error: 'Invalid temple ID.' });
      return;
    }

    const snapshot = await refreshQueueStatus(db, templeId);
    if (!snapshot) {
      res.status(404).json({ error: 'Temple not found.' });
      return;
    }

    res.json({ queue: snapshot });
  });

  // Operator & Admin protected queue controls
  operatorQueueRouter.use(authenticate, requireRole('operator', 'admin'));

  // Verify QR code authenticity, expiry, temple match, and duplicate scan state
  operatorQueueRouter.post('/verify-qr', async (req, res) => {
    const parsed = verifyQrSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid QR scan payload' });
      return;
    }

    const rawInput = parsed.data.qr_payload.trim();
    let bookingRef = rawInput;
    let signatureVerified = false;

    if (rawInput.startsWith('{')) {
      const verified = verifySignedQrPayload(rawInput);
      if (!verified.valid) {
        await logAudit(db, {
          userId: req.user!.id,
          templeId: parsed.data.temple_id ?? null,
          action: 'QR_VERIFY_INVALID_SIGNATURE',
          ipAddress: req.ip,
          details: { error: verified.error },
        });
        res.status(400).json({ valid: false, error: verified.error });
        return;
      }
      bookingRef = verified.payload.ref;
      signatureVerified = true;
    }

    const booking = await db.queryOne<{
      id: number;
      booking_reference: string;
      user_id: number;
      temple_id: number;
      slot_id: number;
      slot_date: string;
      token_number: number;
      booking_status: string;
      distance_meters: number;
      risk_score: number;
      risk_flags: string;
      qr_scan_count: number;
      checked_in_at: string | null;
      full_name: string;
      mobile_number: string;
      temple_name: string;
      start_time: string;
      end_time: string;
      category: string;
    }>(
      `SELECT b.*, u.full_name, u.mobile_number, t.temple_name, s.start_time, s.end_time, s.category
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       JOIN temples t ON t.id = b.temple_id
       JOIN queue_slots s ON s.id = b.slot_id
       WHERE b.booking_reference = ?`,
      [bookingRef],
    );

    if (!booking) {
      res.status(404).json({ valid: false, error: 'Booking record not found for this QR code.' });
      return;
    }

    if (parsed.data.temple_id && booking.temple_id !== parsed.data.temple_id) {
      res.status(409).json({
        valid: false,
        error: `This QR belongs to ${booking.temple_name}, not the selected temple.`,
      });
      return;
    }

    const todayIst = getTodayIstDate(0);
    const isExpired = booking.slot_date < todayIst || booking.booking_status === 'expired';
    const isDuplicateScan = booking.qr_scan_count > 0 || booking.booking_status !== 'confirmed';

    await logAudit(db, {
      userId: req.user!.id,
      templeId: booking.temple_id,
      action: 'QR_SCANNED',
      ipAddress: req.ip,
      details: {
        booking_id: booking.id,
        booking_reference: booking.booking_reference,
        signature_verified: signatureVerified,
        status: booking.booking_status,
        scan_count: booking.qr_scan_count,
      },
    });

    res.json({
      valid: !isExpired && booking.booking_status !== 'cancelled',
      signature_verified: signatureVerified,
      is_expired: isExpired,
      is_duplicate_scan: isDuplicateScan,
      can_checkin: !isExpired && booking.booking_status === 'confirmed' && booking.qr_scan_count === 0,
      booking: {
        ...booking,
        risk_flags: (() => {
          try {
            return JSON.parse(booking.risk_flags);
          } catch {
            return [];
          }
        })(),
      },
    });
  });

  // Check-in devotee (prevents duplicate QR check-ins atomically)
  operatorQueueRouter.post('/:booking_id/checkin', async (req, res) => {
    const bookingId = Number(req.params.booking_id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const booking = await db.queryOne<{
      id: number;
      temple_id: number;
      slot_date: string;
      token_number: number;
      booking_reference: string;
      booking_status: string;
      qr_scan_count: number;
    }>('SELECT * FROM bookings WHERE id = ?', [bookingId]);

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (booking.slot_date < getTodayIstDate(0)) {
      res.status(400).json({ error: 'Cannot check in an expired past-date booking.' });
      return;
    }

    if (booking.booking_status !== 'confirmed' || booking.qr_scan_count > 0) {
      await logAudit(db, {
        userId: req.user!.id,
        templeId: booking.temple_id,
        action: 'DUPLICATE_QR_CHECKIN_BLOCKED',
        ipAddress: req.ip,
        details: {
          booking_id: booking.id,
          booking_reference: booking.booking_reference,
          current_status: booking.booking_status,
          qr_scan_count: booking.qr_scan_count,
        },
      });
      res.status(409).json({
        error: `Duplicate scan blocked: booking is already '${booking.booking_status}' (scans: ${booking.qr_scan_count}).`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const updateRes = await db.execute(
      `UPDATE bookings
       SET booking_status = 'checked_in',
           checked_in_at = ?,
           qr_scan_count = qr_scan_count + 1
       WHERE id = ? AND booking_status = 'confirmed' AND qr_scan_count = 0`,
      [nowIso, bookingId],
    );

    if (updateRes.changes === 0) {
      res.status(409).json({ error: 'Booking was already checked in concurrently.' });
      return;
    }

    await logAudit(db, {
      userId: req.user!.id,
      templeId: booking.temple_id,
      action: 'DEVOTEE_CHECKED_IN',
      ipAddress: req.ip,
      details: { booking_id: bookingId, token_number: booking.token_number },
    });

    const queue = await refreshQueueStatus(db, booking.temple_id, queueHub, 'BOOKING_CHECKED_IN');
    res.json({
      message: `Token #${booking.token_number} checked in successfully.`,
      queue,
    });
  });

  // Mark devotee as served / completed
  operatorQueueRouter.post('/:booking_id/complete', async (req, res) => {
    const bookingId = Number(req.params.booking_id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const booking = await db.queryOne<{
      id: number;
      temple_id: number;
      token_number: number;
      booking_status: string;
    }>('SELECT id, temple_id, token_number, booking_status FROM bookings WHERE id = ?', [bookingId]);

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (!['checked_in', 'serving', 'confirmed'].includes(booking.booking_status)) {
      res.status(409).json({
        error: `Cannot mark booking '${booking.booking_status}' as served.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    await db.execute(
      `UPDATE bookings SET booking_status = 'served', served_at = ? WHERE id = ?`,
      [nowIso, bookingId],
    );

    await logAudit(db, {
      userId: req.user!.id,
      templeId: booking.temple_id,
      action: 'DEVOTEE_SERVED',
      ipAddress: req.ip,
      details: { booking_id: bookingId, token_number: booking.token_number },
    });

    const queue = await refreshQueueStatus(db, booking.temple_id, queueHub, 'BOOKING_COMPLETED');
    res.json({
      message: `Token #${booking.token_number} marked as served.`,
      queue,
    });
  });

  // Mark devotee as absent / no-show
  operatorQueueRouter.post('/:booking_id/absent', async (req, res) => {
    const bookingId = Number(req.params.booking_id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const booking = await db.queryOne<{
      id: number;
      temple_id: number;
      token_number: number;
      booking_status: string;
    }>('SELECT id, temple_id, token_number, booking_status FROM bookings WHERE id = ?', [bookingId]);

    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    if (!['confirmed', 'checked_in', 'serving'].includes(booking.booking_status)) {
      res.status(409).json({
        error: `Cannot mark booking '${booking.booking_status}' as absent.`,
      });
      return;
    }

    await db.execute(`UPDATE bookings SET booking_status = 'absent' WHERE id = ?`, [bookingId]);

    await logAudit(db, {
      userId: req.user!.id,
      templeId: booking.temple_id,
      action: 'DEVOTEE_MARKED_ABSENT',
      ipAddress: req.ip,
      details: { booking_id: bookingId, token_number: booking.token_number },
    });

    const queue = await refreshQueueStatus(db, booking.temple_id, queueHub, 'QUEUE_UPDATED');
    res.json({
      message: `Token #${booking.token_number} marked as absent.`,
      queue,
    });
  });

  // Call the next token in queue
  operatorQueueRouter.post('/next', async (req, res) => {
    const parsed = nextQueueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request' });
      return;
    }

    const { temple_id, allow_confirmed_fallback = true } = parsed.data;
    const today = getTodayIstDate(0);

    const calledBooking = await db.transaction(async (tx) => {
      // Complete any currently serving token first
      await tx.execute(
        `UPDATE bookings
         SET booking_status = 'served', served_at = ?
         WHERE temple_id = ? AND slot_date = ? AND booking_status = 'serving'`,
        [new Date().toISOString(), temple_id, today],
      );

      // Prefer checked_in tokens first
      let nextCandidate = await tx.queryOne<{
        id: number;
        token_number: number;
        booking_reference: string;
      }>(
        `SELECT id, token_number, booking_reference
         FROM bookings
         WHERE temple_id = ? AND slot_date = ? AND booking_status = 'checked_in'
         ORDER BY token_number ASC LIMIT 1`,
        [temple_id, today],
      );

      if (!nextCandidate && allow_confirmed_fallback) {
        nextCandidate = await tx.queryOne<{
          id: number;
          token_number: number;
          booking_reference: string;
        }>(
          `SELECT id, token_number, booking_reference
           FROM bookings
           WHERE temple_id = ? AND slot_date = ? AND booking_status = 'confirmed'
           ORDER BY token_number ASC LIMIT 1`,
          [temple_id, today],
        );
      }

      if (!nextCandidate) {
        return null;
      }

      await tx.execute(`UPDATE bookings SET booking_status = 'serving' WHERE id = ?`, [
        nextCandidate.id,
      ]);
      return nextCandidate;
    });

    if (!calledBooking) {
      const queue = await refreshQueueStatus(db, temple_id, queueHub, 'QUEUE_UPDATED');
      res.json({
        message: 'No waiting tokens left in today’s queue.',
        called_token: null,
        queue,
      });
      return;
    }

    await logAudit(db, {
      userId: req.user!.id,
      templeId: temple_id,
      action: 'QUEUE_NEXT_CALLED',
      ipAddress: req.ip,
      details: {
        booking_id: calledBooking.id,
        token_number: calledBooking.token_number,
        booking_reference: calledBooking.booking_reference,
      },
    });

    const queue = await refreshQueueStatus(db, temple_id, queueHub, 'TOKEN_CALLED');
    res.json({
      message: `Now serving Token #${calledBooking.token_number}`,
      called_token: calledBooking,
      queue,
    });
  });

  return { publicQueueRouter, operatorQueueRouter };
}
