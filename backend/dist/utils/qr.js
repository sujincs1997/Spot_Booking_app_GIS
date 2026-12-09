import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { env } from '../config/env.js';
function computeSignature(ref, tid, tok, dt) {
    const message = `${ref}|${tid}|${tok}|${dt}`;
    return crypto
        .createHmac('sha256', env.qrHmacSecret)
        .update(message)
        .digest('hex')
        .slice(0, 32);
}
export function createSignedQrPayload(params) {
    const sig = computeSignature(params.bookingReference, params.templeId, params.tokenNumber, params.slotDate);
    const payload = {
        v: 1,
        ref: params.bookingReference,
        tid: params.templeId,
        tok: params.tokenNumber,
        dt: params.slotDate,
        sig,
    };
    return JSON.stringify(payload);
}
export function verifySignedQrPayload(raw) {
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return { valid: false, error: 'Malformed QR payload: expected JSON token.' };
    }
    if (!parsed || typeof parsed !== 'object') {
        return { valid: false, error: 'Invalid QR token structure.' };
    }
    const obj = parsed;
    if (obj.v !== 1 ||
        typeof obj.ref !== 'string' ||
        typeof obj.tid !== 'number' ||
        typeof obj.tok !== 'number' ||
        typeof obj.dt !== 'string' ||
        typeof obj.sig !== 'string') {
        return { valid: false, error: 'Missing required fields in QR token.' };
    }
    const expected = computeSignature(obj.ref, obj.tid, obj.tok, obj.dt);
    const actualBuf = Buffer.from(obj.sig, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
        return { valid: false, error: 'QR digital signature verification failed.' };
    }
    return { valid: true, payload: obj };
}
export async function generateQrDataUrl(qrContent) {
    return QRCode.toDataURL(qrContent, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 280,
        color: {
            dark: '#4A121F',
            light: '#FFFDF8',
        },
    });
}
//# sourceMappingURL=qr.js.map