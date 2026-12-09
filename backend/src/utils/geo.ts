import { env } from '../config/env.js';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PreviousLocationSample {
  latitude: number;
  longitude: number;
  timestampIso: string;
}

export interface GeofenceCheckInput {
  userLat: number;
  userLng: number;
  accuracyMeters?: number | null;
  templeLat: number;
  templeLng: number;
  geofenceRadiusMeters: number;
  maxAccuracyMeters?: number;
  previousSample?: PreviousLocationSample | null;
}

export interface GeofenceEvaluation {
  distanceMeters: number;
  geofenceRadiusMeters: number;
  accuracyMeters: number | null;
  accuracyValid: boolean;
  insideGeofence: boolean;
  eligible: boolean;
  riskScore: number;
  riskFlags: string[];
  requireOperatorVerification: boolean;
  reason: string;
}

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters between two WGS84 coordinates
 * using the Haversine formula.
 */
export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(EARTH_RADIUS_METERS * c * 100) / 100;
}

export function isValidCoordinatePair(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  return true;
}

/**
 * Evaluates user GPS coordinates against a temple's geofence along with
 * accuracy validation and heuristic spoofing risk detection.
 */
export function evaluateGeofence(input: GeofenceCheckInput): GeofenceEvaluation {
  const maxAccuracy = input.maxAccuracyMeters ?? env.gpsMaxAccuracyMeters;
  const riskFlags: string[] = [];
  let riskScore = 0;

  if (!isValidCoordinatePair(input.userLat, input.userLng)) {
    return {
      distanceMeters: Infinity,
      geofenceRadiusMeters: input.geofenceRadiusMeters,
      accuracyMeters: input.accuracyMeters ?? null,
      accuracyValid: false,
      insideGeofence: false,
      eligible: false,
      riskScore: 100,
      riskFlags: ['INVALID_COORDINATES'],
      requireOperatorVerification: true,
      reason: 'Submitted GPS coordinates are out of valid geographic bounds.',
    };
  }

  // Null Island / default uninitialized GPS check
  if (Math.abs(input.userLat) < 0.0001 && Math.abs(input.userLng) < 0.0001) {
    riskScore += 80;
    riskFlags.push('NULL_ISLAND_COORDINATES');
  }

  const accuracy =
    input.accuracyMeters === undefined || input.accuracyMeters === null
      ? null
      : Number(input.accuracyMeters);

  let accuracyValid = true;
  if (accuracy === null || !Number.isFinite(accuracy) || accuracy <= 0) {
    accuracyValid = false;
    riskScore += 35;
    riskFlags.push('MISSING_OR_INVALID_ACCURACY');
  } else if (accuracy > maxAccuracy) {
    accuracyValid = false;
    riskScore += 25;
    riskFlags.push('LOW_GPS_ACCURACY');
  } else if (accuracy < 1) {
    // Consumer browser GPS rarely reports sub-meter accuracy; flag for audit
    riskScore += 15;
    riskFlags.push('UNUSUALLY_HIGH_PRECISION_REPORTED');
  }

  // Impossible travel speed check against user's previous recorded location
  if (input.previousSample) {
    const prevTime = Date.parse(input.previousSample.timestampIso);
    const nowTime = Date.now();
    const elapsedSeconds = Math.max((nowTime - prevTime) / 1000, 1);
    if (elapsedSeconds <= 3600) {
      const jumpMeters = haversineDistanceMeters(
        {
          latitude: input.previousSample.latitude,
          longitude: input.previousSample.longitude,
        },
        { latitude: input.userLat, longitude: input.userLng },
      );
      const speedMps = jumpMeters / elapsedSeconds;
      if (jumpMeters > 500 && speedMps > env.gpsMaxTravelSpeedMps) {
        riskScore += 60;
        riskFlags.push('IMPOSSIBLE_TRAVEL_VELOCITY');
      }
    }
  }

  const distanceMeters = haversineDistanceMeters(
    { latitude: input.userLat, longitude: input.userLng },
    { latitude: input.templeLat, longitude: input.templeLng },
  );

  const insideGeofence = distanceMeters <= input.geofenceRadiusMeters;
  const highRiskBlocked = riskFlags.includes('IMPOSSIBLE_TRAVEL_VELOCITY') || riskFlags.includes('NULL_ISLAND_COORDINATES');
  const eligible = insideGeofence && accuracyValid && !highRiskBlocked;
  const requireOperatorVerification = riskScore >= 30;

  let reason = 'Location verified within temple geofence.';
  if (highRiskBlocked) {
    reason = 'Suspicious location jump or invalid coordinate anomaly detected. Physical operator check required.';
  } else if (!accuracyValid) {
    reason =
      accuracy === null
        ? 'GPS accuracy metadata is required to verify your location.'
        : `GPS accuracy (${Math.round(accuracy)}m) exceeds the maximum allowed (${maxAccuracy}m). Please enable high-accuracy GPS outdoors.`;
  } else if (!insideGeofence) {
    reason = `You are ${Math.round(distanceMeters)}m away from the temple. You must be within ${input.geofenceRadiusMeters}m to book.`;
  }

  return {
    distanceMeters,
    geofenceRadiusMeters: input.geofenceRadiusMeters,
    accuracyMeters: accuracy,
    accuracyValid,
    insideGeofence,
    eligible,
    riskScore: Math.min(riskScore, 100),
    riskFlags,
    requireOperatorVerification,
    reason,
  };
}
