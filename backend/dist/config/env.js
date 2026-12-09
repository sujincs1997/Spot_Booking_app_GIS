import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();
export const env = {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 4000),
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    dbClient: (process.env.DB_CLIENT ?? 'sqlite').toLowerCase(),
    sqlitePath: process.env.SQLITE_PATH ?? path.resolve(__dirname, '../../data/temple_booking.db'),
    databaseUrl: process.env.DATABASE_URL ?? '',
    jwtSecret: process.env.JWT_SECRET ?? 'dev-only-change-this-jwt-secret-in-production-min-32-chars',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
    qrHmacSecret: process.env.QR_HMAC_SECRET ?? 'dev-only-change-this-qr-hmac-secret-in-production-32-chars',
    gpsMaxAccuracyMeters: Number(process.env.GPS_MAX_ACCURACY_METERS ?? 150),
    gpsMaxTravelSpeedMps: Number(process.env.GPS_MAX_TRAVEL_SPEED_MPS ?? 45),
    locationRetentionDays: Number(process.env.LOCATION_RETENTION_DAYS ?? 30),
    allowDemoOtp: (process.env.ALLOW_DEMO_OTP ?? 'true').toLowerCase() === 'true',
    smsProvider: process.env.SMS_PROVIDER ?? 'console',
    whatsappWebhookUrl: process.env.WHATSAPP_WEBHOOK_URL ?? '',
};
if (env.nodeEnv === 'production') {
    if (env.jwtSecret.startsWith('dev-only')) {
        throw new Error('JWT_SECRET must be set to a secure random secret in production');
    }
    if (env.qrHmacSecret.startsWith('dev-only')) {
        throw new Error('QR_HMAC_SECRET must be set to a secure random secret in production');
    }
}
//# sourceMappingURL=env.js.map