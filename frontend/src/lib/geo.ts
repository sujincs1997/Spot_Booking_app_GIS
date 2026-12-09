export interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number;
  source: 'browser_gps' | 'demo_simulator';
  capturedAt: string;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

export function requestBrowserLocation(): Promise<GpsReading> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('HTML5 Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 20),
          source: 'browser_gps',
          capturedAt: new Date(pos.timestamp).toISOString(),
        });
      },
      (err) => {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            reject(
              new Error(
                'Location permission was denied. Please allow location access in browser settings to verify temple proximity.',
              ),
            );
            break;
          case err.POSITION_UNAVAILABLE:
            reject(
              new Error(
                'GPS signal unavailable. Please move to an open area or enable high-accuracy location.',
              ),
            );
            break;
          case err.TIMEOUT:
            reject(new Error('GPS location request timed out. Please try again.'));
            break;
          default:
            reject(new Error('Unable to detect your GPS location.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 5000,
      },
    );
  });
}

/**
 * Generates an offset coordinate N meters north-east of a temple center
 * for explicit Demo/Testing Simulator mode.
 */
export function offsetCoordinatesMeters(
  baseLat: number,
  baseLng: number,
  metersNorth: number,
  metersEast: number,
): { latitude: number; longitude: number } {
  const latOffset = metersNorth / 111320;
  const lngOffset = metersEast / (111320 * Math.cos((baseLat * Math.PI) / 180));
  return {
    latitude: Number((baseLat + latOffset).toFixed(6)),
    longitude: Number((baseLng + lngOffset).toFixed(6)),
  };
}
