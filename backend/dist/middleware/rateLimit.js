import rateLimit from 'express-rate-limit';
export function createRateLimiters(isTest = false) {
    const skipInTest = () => isTest;
    return {
        generalLimiter: rateLimit({
            windowMs: 60 * 1000,
            max: 180,
            standardHeaders: true,
            legacyHeaders: false,
            skip: skipInTest,
            message: { error: 'Too many requests. Please slow down.' },
        }),
        authLimiter: rateLimit({
            windowMs: 15 * 60 * 1000,
            max: 25,
            standardHeaders: true,
            legacyHeaders: false,
            skip: skipInTest,
            message: { error: 'Too many authentication attempts. Please wait a few minutes.' },
        }),
        geoLimiter: rateLimit({
            windowMs: 60 * 1000,
            max: 45,
            standardHeaders: true,
            legacyHeaders: false,
            skip: skipInTest,
            message: { error: 'Location verification rate limit reached. Try again shortly.' },
        }),
        bookingLimiter: rateLimit({
            windowMs: 60 * 1000,
            max: 15,
            standardHeaders: true,
            legacyHeaders: false,
            skip: skipInTest,
            message: { error: 'Booking request limit exceeded. Please wait a moment.' },
        }),
    };
}
//# sourceMappingURL=rateLimit.js.map