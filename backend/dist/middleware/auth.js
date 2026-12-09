import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
export function normalizeMobile(input) {
    const trimmed = input.replace(/[\s\-()]/g, '');
    if (/^\d{10}$/.test(trimmed)) {
        return `+91${trimmed}`;
    }
    if (/^91\d{10}$/.test(trimmed)) {
        return `+${trimmed}`;
    }
    return trimmed;
}
export function signAuthToken(user) {
    return jwt.sign({
        sub: String(user.id),
        fullName: user.fullName,
        mobileNumber: user.mobileNumber,
        role: user.role,
        assignedTempleId: user.assignedTempleId,
    }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}
export function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentication required. Please log in.' });
        return;
    }
    const token = header.slice('Bearer '.length).trim();
    try {
        const decoded = jwt.verify(token, env.jwtSecret);
        req.user = {
            id: Number(decoded.sub),
            fullName: decoded.fullName,
            mobileNumber: decoded.mobileNumber,
            role: decoded.role,
            assignedTempleId: decoded.assignedTempleId ?? null,
        };
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
}
export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required.' });
            return;
        }
        if (!roles.includes(req.user.role)) {
            res.status(403).json({
                error: `Access denied. Required role: ${roles.join(' or ')}.`,
            });
            return;
        }
        next();
    };
}
export async function logAudit(db, params) {
    try {
        await db.execute(`INSERT INTO audit_logs (user_id, temple_id, action, ip_address, details)
       VALUES (?, ?, ?, ?, ?)`, [
            params.userId ?? null,
            params.templeId ?? null,
            params.action,
            params.ipAddress ?? null,
            JSON.stringify(params.details ?? {}),
        ]);
    }
    catch (err) {
        console.error('Audit log insert failed:', err);
    }
}
//# sourceMappingURL=auth.js.map