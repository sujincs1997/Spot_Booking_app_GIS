import { Router } from 'express';
import { z } from 'zod';
import { authenticate, logAudit } from '../middleware/auth.js';
import { evaluateGeofence } from '../utils/geo.js';
const verifyLocationSchema = z.object({
    temple_id: z.number().int().positive(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).nullable().optional(),
});
export function createLocationRouter(db) {
    const router = Router();
    // Allows both authenticated and anonymous pre-checks (when logged in, checks travel velocity history)
    router.post('/verify', async (req, res, next) => {
        // Optionally extract user if Bearer token is present
        if (req.headers.authorization?.startsWith('Bearer ')) {
            authenticate(req, res, (err) => {
                if (err)
                    return next(err);
                next();
            });
        }
        else {
            next();
        }
    }, async (req, res) => {
        const parsed = verifyLocationSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coordinates payload' });
            return;
        }
        const { temple_id, latitude, longitude, accuracy } = parsed.data;
        const temple = await db.queryOne(`SELECT id, temple_name, latitude, longitude, geofence_radius, booking_enabled
       FROM temples WHERE id = ?`, [temple_id]);
        if (!temple) {
            res.status(404).json({ error: 'Temple not found.' });
            return;
        }
        let previousSample = null;
        if (req.user) {
            const recentBooking = await db.queryOne(`SELECT booking_latitude, booking_longitude, booking_timestamp
         FROM bookings
         WHERE user_id = ? AND booking_latitude IS NOT NULL AND booking_longitude IS NOT NULL
         ORDER BY id DESC LIMIT 1`, [req.user.id]);
            if (recentBooking?.booking_latitude != null && recentBooking.booking_longitude != null) {
                previousSample = {
                    latitude: recentBooking.booking_latitude,
                    longitude: recentBooking.booking_longitude,
                    timestampIso: recentBooking.booking_timestamp,
                };
            }
        }
        const evaluation = evaluateGeofence({
            userLat: latitude,
            userLng: longitude,
            accuracyMeters: accuracy ?? null,
            templeLat: temple.latitude,
            templeLng: temple.longitude,
            geofenceRadiusMeters: temple.geofence_radius,
            previousSample,
        });
        const bookingEnabled = Boolean(temple.booking_enabled);
        const finalEligible = evaluation.eligible && bookingEnabled;
        await logAudit(db, {
            userId: req.user?.id ?? null,
            templeId: temple.id,
            action: finalEligible ? 'LOCATION_VERIFY_ELIGIBLE' : 'LOCATION_VERIFY_DENIED',
            ipAddress: req.ip,
            details: {
                distance_meters: evaluation.distanceMeters,
                geofence_radius: evaluation.geofenceRadiusMeters,
                accuracy_meters: evaluation.accuracyMeters,
                risk_score: evaluation.riskScore,
                risk_flags: evaluation.riskFlags,
            },
        });
        res.json({
            temple_id: temple.id,
            temple_name: temple.temple_name,
            temple_coordinates: {
                latitude: temple.latitude,
                longitude: temple.longitude,
            },
            user_coordinates: {
                latitude,
                longitude,
                accuracy_meters: evaluation.accuracyMeters,
            },
            distance_meters: evaluation.distanceMeters,
            geofence_radius_meters: evaluation.geofenceRadiusMeters,
            inside_geofence: evaluation.insideGeofence,
            accuracy_valid: evaluation.accuracyValid,
            booking_enabled: bookingEnabled,
            booking_status: finalEligible ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
            eligible: finalEligible,
            risk_score: evaluation.riskScore,
            risk_flags: evaluation.riskFlags,
            require_operator_verification: evaluation.requireOperatorVerification,
            message: !bookingEnabled
                ? 'Spot booking is currently paused by the temple administration.'
                : evaluation.reason,
        });
    });
    return router;
}
//# sourceMappingURL=location.routes.js.map