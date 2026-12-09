import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import type { DbClient } from '../db/database.js';
import {
  authenticate,
  logAudit,
  normalizeMobile,
  signAuthToken,
  type UserRole,
} from '../middleware/auth.js';
import { sendOtpSms } from '../utils/notifications.js';

const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  mobile_number: z.string().trim().min(10).max(20),
  password: z.string().min(6).max(100).optional(),
  preferred_language: z.enum(['en', 'ml']).optional(),
});

const loginSchema = z.object({
  mobile_number: z.string().trim().min(10).max(20),
  password: z.string().min(1).optional(),
});

const verifyOtpSchema = z.object({
  mobile_number: z.string().trim().min(10).max(20),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function createAuthRouter(db: DbClient): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data' });
      return;
    }

    const mobile = normalizeMobile(parsed.data.mobile_number);
    const existing = await db.queryOne<{ id: number }>(
      'SELECT id FROM users WHERE mobile_number = ?',
      [mobile],
    );
    if (existing) {
      res.status(409).json({ error: 'Mobile number is already registered. Please log in.' });
      return;
    }

    const passwordHash = await bcrypt.hash(
      parsed.data.password ?? crypto.randomBytes(24).toString('hex'),
      10,
    );

    const insertRes = await db.execute(
      `INSERT INTO users (full_name, mobile_number, password_hash, role, preferred_language)
       VALUES (?, ?, ?, 'devotee', ?)`,
      [
        parsed.data.full_name,
        mobile,
        passwordHash,
        parsed.data.preferred_language ?? 'en',
      ],
    );

    const otp = generateOtpCode();
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    await db.execute(
      `INSERT INTO otp_challenges (mobile_number, otp_hash, expires_at) VALUES (?, ?, ?)`,
      [mobile, otpHash, expiresAt],
    );

    await sendOtpSms(mobile, otp);
    await logAudit(db, {
      userId: insertRes.lastInsertRowid,
      action: 'USER_REGISTERED',
      ipAddress: req.ip,
      details: { mobile_number: mobile, role: 'devotee' },
    });

    res.status(201).json({
      message: 'Registration successful. Verify the OTP sent to your mobile number.',
      mobile_number: mobile,
      requires_otp: true,
      expires_in_seconds: 300,
      ...(env.allowDemoOtp ? { demo_otp: otp } : {}),
    });
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login request' });
      return;
    }

    const mobile = normalizeMobile(parsed.data.mobile_number);
    const user = await db.queryOne<{
      id: number;
      full_name: string;
      mobile_number: string;
      password_hash: string;
      role: UserRole;
      assigned_temple_id: number | null;
      preferred_language: string;
    }>(
      `SELECT id, full_name, mobile_number, password_hash, role, assigned_temple_id, preferred_language
       FROM users WHERE mobile_number = ?`,
      [mobile],
    );

    if (!user) {
      res.status(404).json({ error: 'Account not found for this mobile number. Please register first.' });
      return;
    }

    // Password-based login (Admin / Operator / optional Devotee password)
    if (parsed.data.password) {
      const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
      if (!valid) {
        await logAudit(db, {
          userId: user.id,
          action: 'LOGIN_FAILED_PASSWORD',
          ipAddress: req.ip,
          details: { mobile_number: mobile },
        });
        res.status(401).json({ error: 'Invalid mobile number or password.' });
        return;
      }

      const authUser = {
        id: user.id,
        fullName: user.full_name,
        mobileNumber: user.mobile_number,
        role: user.role,
        assignedTempleId: user.assigned_temple_id,
      };
      const token = signAuthToken(authUser);

      await logAudit(db, {
        userId: user.id,
        action: 'LOGIN_SUCCESS_PASSWORD',
        ipAddress: req.ip,
        details: { role: user.role },
      });

      res.json({
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          mobile_number: user.mobile_number,
          role: user.role,
          assigned_temple_id: user.assigned_temple_id,
          preferred_language: user.preferred_language,
        },
      });
      return;
    }

    // OTP challenge flow
    const otp = generateOtpCode();
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    await db.execute(
      `INSERT INTO otp_challenges (mobile_number, otp_hash, expires_at) VALUES (?, ?, ?)`,
      [mobile, otpHash, expiresAt],
    );

    await sendOtpSms(mobile, otp);
    await logAudit(db, {
      userId: user.id,
      action: 'OTP_REQUESTED',
      ipAddress: req.ip,
      details: { mobile_number: mobile },
    });

    res.json({
      message: 'OTP sent to your mobile number.',
      mobile_number: mobile,
      requires_otp: true,
      expires_in_seconds: 300,
      ...(env.allowDemoOtp ? { demo_otp: otp } : {}),
    });
  });

  router.post('/verify-otp', async (req, res) => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid OTP payload' });
      return;
    }

    const mobile = normalizeMobile(parsed.data.mobile_number);
    const challenge = await db.queryOne<{
      id: number;
      otp_hash: string;
      expires_at: string;
      verified: number | boolean;
      attempts: number;
    }>(
      `SELECT id, otp_hash, expires_at, verified, attempts
       FROM otp_challenges
       WHERE mobile_number = ?
       ORDER BY id DESC LIMIT 1`,
      [mobile],
    );

    if (!challenge || Boolean(challenge.verified)) {
      res.status(400).json({ error: 'No active OTP challenge found. Please request a new OTP.' });
      return;
    }

    if (Date.parse(challenge.expires_at) < Date.now()) {
      res.status(400).json({ error: 'OTP has expired. Please request a new OTP.' });
      return;
    }

    if (Number(challenge.attempts) >= 5) {
      res.status(429).json({ error: 'Too many invalid OTP attempts. Request a new OTP.' });
      return;
    }

    const matches = await bcrypt.compare(parsed.data.otp, challenge.otp_hash);
    if (!matches) {
      await db.execute('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?', [
        challenge.id,
      ]);
      res.status(401).json({ error: 'Incorrect OTP code.' });
      return;
    }

    await db.execute('UPDATE otp_challenges SET verified = 1 WHERE id = ?', [challenge.id]);

    const user = await db.queryOne<{
      id: number;
      full_name: string;
      mobile_number: string;
      role: UserRole;
      assigned_temple_id: number | null;
      preferred_language: string;
    }>(
      `SELECT id, full_name, mobile_number, role, assigned_temple_id, preferred_language
       FROM users WHERE mobile_number = ?`,
      [mobile],
    );

    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    const token = signAuthToken({
      id: user.id,
      fullName: user.full_name,
      mobileNumber: user.mobile_number,
      role: user.role,
      assignedTempleId: user.assigned_temple_id,
    });

    await logAudit(db, {
      userId: user.id,
      action: 'LOGIN_SUCCESS_OTP',
      ipAddress: req.ip,
      details: { role: user.role },
    });

    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        mobile_number: user.mobile_number,
        role: user.role,
        assigned_temple_id: user.assigned_temple_id,
        preferred_language: user.preferred_language,
      },
    });
  });

  router.get('/me', authenticate, async (req, res) => {
    const user = await db.queryOne<{
      id: number;
      full_name: string;
      mobile_number: string;
      role: UserRole;
      assigned_temple_id: number | null;
      preferred_language: string;
      created_at: string;
    }>(
      `SELECT id, full_name, mobile_number, role, assigned_temple_id, preferred_language, created_at
       FROM users WHERE id = ?`,
      [req.user!.id],
    );

    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user });
  });

  return router;
}
