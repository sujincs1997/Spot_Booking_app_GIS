import { describe, expect, it } from 'vitest';
import { evaluateGeofence, haversineDistanceMeters } from '../src/utils/geo.js';
import { createSignedQrPayload, verifySignedQrPayload } from '../src/utils/qr.js';

describe('GPS Geofencing & QR Security Unit Tests', () => {
  const templeLat = 8.4829;
  const templeLng = 76.9436;

  it('computes Haversine distance accurately for nearby points', () => {
    // ~111m north of temple
    const dist = haversineDistanceMeters(
      { latitude: templeLat + 0.001, longitude: templeLng },
      { latitude: templeLat, longitude: templeLng },
    );
    expect(dist).toBeGreaterThan(105);
    expect(dist).toBeLessThan(120);
  });

  it('marks user inside 300m radius with good accuracy as ELIGIBLE', () => {
    const result = evaluateGeofence({
      userLat: templeLat + 0.001,
      userLng: templeLng,
      accuracyMeters: 15,
      templeLat,
      templeLng,
      geofenceRadiusMeters: 300,
    });
    expect(result.insideGeofence).toBe(true);
    expect(result.accuracyValid).toBe(true);
    expect(result.eligible).toBe(true);
  });

  it('blocks user outside 300m radius', () => {
    const result = evaluateGeofence({
      userLat: templeLat + 0.005, // ~555m away
      userLng: templeLng,
      accuracyMeters: 15,
      templeLat,
      templeLng,
      geofenceRadiusMeters: 300,
    });
    expect(result.insideGeofence).toBe(false);
    expect(result.eligible).toBe(false);
    expect(result.distanceMeters).toBeGreaterThan(500);
  });

  it('blocks booking when GPS accuracy exceeds threshold', () => {
    const result = evaluateGeofence({
      userLat: templeLat,
      userLng: templeLng,
      accuracyMeters: 450,
      templeLat,
      templeLng,
      geofenceRadiusMeters: 300,
      maxAccuracyMeters: 150,
    });
    expect(result.insideGeofence).toBe(true);
    expect(result.accuracyValid).toBe(false);
    expect(result.eligible).toBe(false);
    expect(result.riskFlags).toContain('LOW_GPS_ACCURACY');
  });

  it('detects impossible travel velocity spoofing risk', () => {
    const fiveSecondsAgo = new Date(Date.now() - 5000).toISOString();
    const result = evaluateGeofence({
      userLat: templeLat,
      userLng: templeLng,
      accuracyMeters: 12,
      templeLat,
      templeLng,
      geofenceRadiusMeters: 300,
      previousSample: {
        latitude: 10.5944, // ~250 km away 5 seconds ago
        longitude: 76.0394,
        timestampIso: fiveSecondsAgo,
      },
    });
    expect(result.eligible).toBe(false);
    expect(result.riskFlags).toContain('IMPOSSIBLE_TRAVEL_VELOCITY');
    expect(result.requireOperatorVerification).toBe(true);
  });

  it('creates and verifies HMAC-signed QR payloads and rejects tampering', () => {
    const raw = createSignedQrPayload({
      bookingReference: 'TSB-20261208-T1-001-ABC123',
      templeId: 1,
      tokenNumber: 1,
      slotDate: '2026-12-08',
    });
    const verified = verifySignedQrPayload(raw);
    expect(verified.valid).toBe(true);

    const tampered = raw.replace('"tok":1', '"tok":999');
    const tamperedResult = verifySignedQrPayload(tampered);
    expect(tamperedResult.valid).toBe(false);
  });
});
