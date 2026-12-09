import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { DbClient } from '../src/db/database.js';
import { createDatabase } from '../src/db/database.js';
import { getTodayIstDate, seedDemoData } from '../src/db/seed.js';

describe('Temple Spot Booking Full Integration Suite', () => {
  let db: DbClient;
  let app: ReturnType<typeof createApp>['app'];
  let devoteeToken = '';
  let adminToken = '';
  let operatorToken = '';
  let templeId = 1;
  let slotId = 1;
  let createdBookingId = 0;
  let createdQrPayload = '';

  const templeLat = 8.4829;
  const templeLng = 76.9436;

  beforeAll(async () => {
    db = await createDatabase({ dialect: 'sqlite', sqlitePath: ':memory:' });
    await seedDemoData(db);
    ({ app } = createApp(db, { isTest: true }));
  });

  afterAll(async () => {
    await db.close();
  });

  it('registers a new devotee and completes OTP verification', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      full_name: 'Karthik Varma',
      mobile_number: '9988776655',
      preferred_language: 'en',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.requires_otp).toBe(true);
    expect(regRes.body.demo_otp).toMatch(/^\d{6}$/);

    const verifyRes = await request(app).post('/api/auth/verify-otp').send({
      mobile_number: '9988776655',
      otp: regRes.body.demo_otp,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.token).toBeTruthy();
    expect(verifyRes.body.user.role).toBe('devotee');
    devoteeToken = verifyRes.body.token;
  });

  it('logs in demo admin and operator accounts', async () => {
    const adminRes = await request(app).post('/api/auth/login').send({
      mobile_number: '+919876500001',
      password: 'Demo@1234',
    });
    expect(adminRes.status).toBe(200);
    adminToken = adminRes.body.token;

    const opRes = await request(app).post('/api/auth/login').send({
      mobile_number: '+919876500002',
      password: 'Demo@1234',
    });
    expect(opRes.status).toBe(200);
    operatorToken = opRes.body.token;
  });

  it('lists temples and fetches slots for the demo temple', async () => {
    const listRes = await request(app).get('/api/temples');
    expect(listRes.status).toBe(200);
    expect(listRes.body.temples.length).toBeGreaterThanOrEqual(1);
    templeId = listRes.body.temples[0].id;

    const detailRes = await request(app).get(`/api/temples/${templeId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.slots.length).toBeGreaterThan(0);
    slotId = detailRes.body.slots[0].id;
  });

  it('rejects location verification and booking when outside geofence', async () => {
    const locRes = await request(app)
      .post('/api/location/verify')
      .set('Authorization', `Bearer ${devoteeToken}`)
      .send({
        temple_id: templeId,
        latitude: templeLat + 0.01, // ~1.1km away
        longitude: templeLng,
        accuracy: 18,
      });
    expect(locRes.status).toBe(200);
    expect(locRes.body.eligible).toBe(false);
    expect(locRes.body.booking_status).toBe('NOT_ELIGIBLE');

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${devoteeToken}`)
      .send({
        temple_id: templeId,
        slot_id: slotId,
        latitude: templeLat + 0.01,
        longitude: templeLng,
        accuracy: 18,
      });
    expect(bookRes.status).toBe(403);
    expect(bookRes.body.code).toBe('GEOFENCE_VERIFICATION_FAILED');
  });

  it('creates booking inside geofence, generates QR, and prevents duplicate booking', async () => {
    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${devoteeToken}`)
      .send({
        temple_id: templeId,
        slot_id: slotId,
        latitude: templeLat + 0.0005, // ~55m away
        longitude: templeLng,
        accuracy: 12,
      });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.token_number).toBe(1);
    expect(bookRes.body.booking.qr_data_url).toContain('data:image/png;base64');
    createdBookingId = bookRes.body.booking.id;
    createdQrPayload = bookRes.body.booking.qr_code_reference;

    // Duplicate booking for same user + temple + date must be rejected
    const dupRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${devoteeToken}`)
      .send({
        temple_id: templeId,
        slot_id: slotId,
        latitude: templeLat + 0.0005,
        longitude: templeLng,
        accuracy: 12,
      });
    expect(dupRes.status).toBe(409);
  });

  it('operator verifies QR, checks in devotee once, blocks duplicate scan, calls next, and completes', async () => {
    const verifyRes = await request(app)
      .post('/api/operator/queue/verify-qr')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ qr_payload: createdQrPayload, temple_id: templeId });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);
    expect(verifyRes.body.can_checkin).toBe(true);

    const checkinRes = await request(app)
      .post(`/api/operator/queue/${createdBookingId}/checkin`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(checkinRes.status).toBe(200);

    // Duplicate QR scan / re-check-in must be blocked
    const dupCheckinRes = await request(app)
      .post(`/api/operator/queue/${createdBookingId}/checkin`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(dupCheckinRes.status).toBe(409);

    const nextRes = await request(app)
      .post('/api/operator/queue/next')
      .set('Authorization', `Bearer ${operatorToken}`)
      .send({ temple_id: templeId });
    expect(nextRes.status).toBe(200);
    expect(nextRes.body.called_token.token_number).toBe(1);

    const completeRes = await request(app)
      .post(`/api/operator/queue/${createdBookingId}/complete`)
      .set('Authorization', `Bearer ${operatorToken}`);
    expect(completeRes.status).toBe(200);
  });

  it('prevents over-capacity concurrent bookings and releases capacity on cancellation', async () => {
    // Create a tight 1-capacity slot as admin
    const today = getTodayIstDate(0);
    const slotRes = await request(app)
      .post(`/api/admin/temples/${templeId}/slots`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        slot_date: today,
        start_time: '20:30',
        end_time: '21:30',
        category: 'Night Darshan Test',
        capacity: 1,
      });
    expect(slotRes.status).toBe(201);
    const tightSlotId = slotRes.body.slot.id;

    // Register two devotees
    const users: string[] = [];
    for (const phone of ['9111111111', '9222222222']) {
      const r = await request(app).post('/api/auth/register').send({
        full_name: `User ${phone}`,
        mobile_number: phone,
      });
      const v = await request(app).post('/api/auth/verify-otp').send({
        mobile_number: phone,
        otp: r.body.demo_otp,
      });
      users.push(v.body.token);
    }

    const [b1, b2] = await Promise.all([
      request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${users[0]}`)
        .send({
          temple_id: templeId,
          slot_id: tightSlotId,
          latitude: templeLat,
          longitude: templeLng,
          accuracy: 10,
        }),
      request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${users[1]}`)
        .send({
          temple_id: templeId,
          slot_id: tightSlotId,
          latitude: templeLat,
          longitude: templeLng,
          accuracy: 10,
        }),
    ]);

    const statuses = [b1.status, b2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = b1.status === 201 ? b1.body.booking : b2.body.booking;
    const loserToken = b1.status === 201 ? users[1] : users[0];

    // Cancel winner -> releases capacity so loser can book
    const cancelRes = await request(app)
      .delete(`/api/bookings/${winner.id}`)
      .set('Authorization', `Bearer ${b1.status === 201 ? users[0] : users[1]}`);
    expect(cancelRes.status).toBe(200);

    const retryRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${loserToken}`)
      .send({
        temple_id: templeId,
        slot_id: tightSlotId,
        latitude: templeLat,
        longitude: templeLng,
        accuracy: 10,
      });
    expect(retryRes.status).toBe(201);
  });

  it('allows admin to update geofence settings and suspend booking', async () => {
    const updateRes = await request(app)
      .put(`/api/admin/temples/${templeId}/settings`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        geofence_radius: 500,
        booking_enabled: false,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.temple.geofence_radius).toBe(500);
    expect(updateRes.body.temple.booking_enabled).toBe(false);

    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.total_bookings_today).toBeGreaterThanOrEqual(1);
  });
});
