import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Crosshair,
  MapPin,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GeofenceMap } from '../components/GeofenceMap';
import { useApp } from '../context/AppContext';
import { offsetCoordinatesMeters, requestBrowserLocation, type GpsReading } from '../lib/geo';
import type { GeofenceVerification, QueueSlot, Temple } from '../types';

export function TempleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { apiFetch, lang, t } = useApp();

  const [temple, setTemple] = useState<Temple | null>(null);
  const [slots, setSlots] = useState<QueueSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [gpsReading, setGpsReading] = useState<GpsReading | null>(null);
  const [verification, setVerification] = useState<GeofenceVerification | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<{ temple: Temple; slots: QueueSlot[] }>(`/api/temples/${id}`)
      .then((res) => {
        setTemple(res.temple);
        setSlots(res.slots);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, apiFetch]);

  const verifyWithServer = useCallback(
    async (reading: GpsReading, templeId: number) => {
      setGpsReading(reading);
      const res = await apiFetch<GeofenceVerification>('/api/location/verify', {
        method: 'POST',
        body: JSON.stringify({
          temple_id: templeId,
          latitude: reading.latitude,
          longitude: reading.longitude,
          accuracy: reading.accuracy,
        }),
      });
      setVerification(res);
      return res;
    },
    [apiFetch],
  );

  const handleRealGps = useCallback(async () => {
    if (!temple) return;
    setGpsError(null);
    setGpsLoading(true);
    try {
      const reading = await requestBrowserLocation();
      await verifyWithServer(reading, temple.id);
    } catch (err) {
      setGpsError((err as Error).message);
    } finally {
      setGpsLoading(false);
    }
  }, [temple, verifyWithServer]);

  const handleSimulateGps = async (metersOffset: number) => {
    if (!temple) return;
    setGpsError(null);
    setGpsLoading(true);
    try {
      const coords = offsetCoordinatesMeters(temple.latitude, temple.longitude, metersOffset, 0);
      await verifyWithServer(
        {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: 12,
          source: 'demo_simulator',
          capturedAt: new Date().toISOString(),
        },
        temple.id,
      );
    } catch (err) {
      setGpsError((err as Error).message);
    } finally {
      setGpsLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="h-96 rounded-2xl bg-[#F7EFE0] animate-pulse" />
      </div>
    );
  }

  if (error || !temple) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <p className="text-red-700 font-semibold">{error || 'Temple not found.'}</p>
        <Link to="/" className="inline-block mt-4 text-sm text-[#6B1D2F] underline">
          Back to Temples
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-[#E7D8BE] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-5">
        <div className="lg:col-span-2 h-56 lg:h-auto bg-[#4A121F] relative">
          {temple.image_url && (
            <img
              src={temple.image_url}
              alt={temple.temple_name}
              className="w-full h-full object-cover"
            />
          )}
          {temple.is_demo && (
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#FBBF24] text-[#4A121F] text-xs font-bold shadow">
              DEMO TEMPLE
            </span>
          )}
        </div>
        <div className="lg:col-span-3 p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F7EFE0] text-[#6B1D2F]">
                {temple.district}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  temple.booking_enabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {temple.booking_enabled ? 'Spot Booking Enabled' : 'Spot Booking Suspended'}
              </span>
            </div>
            <h1 className="font-display text-3xl font-bold text-[#4A121F]">
              {lang === 'ml' && temple.temple_name_ml ? temple.temple_name_ml : temple.temple_name}
            </h1>
            <p className="text-sm text-[#6E4726] flex items-start gap-1.5 mt-1.5">
              <MapPin className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <span>{temple.address}</span>
            </p>
            <p className="text-sm text-gray-600 mt-3 leading-relaxed">{temple.description}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#EFE2CA]">
            <div>
              <div className="text-[11px] text-[#6E4726]">Geofence Radius</div>
              <div className="font-bold text-[#4A121F]">{temple.geofence_radius} meters</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6E4726]">Darshan Hours</div>
              <div className="font-bold text-[#4A121F]">
                {temple.opening_time} – {temple.closing_time}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6E4726]">Current Token</div>
              <div className="font-bold text-[#D97706]">
                {temple.current_token ? `Token #${temple.current_token}` : 'Not Started'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6E4726]">Daily Capacity</div>
              <div className="font-bold text-[#4A121F]">{temple.daily_capacity} devotees</div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive GPS Geofence Checker + Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <GeofenceMap
            templeLat={temple.latitude}
            templeLng={temple.longitude}
            templeName={temple.temple_name}
            geofenceRadius={temple.geofence_radius}
            userLat={gpsReading?.latitude}
            userLng={gpsReading?.longitude}
            userAccuracy={gpsReading?.accuracy}
            insideGeofence={verification?.inside_geofence ?? null}
            distanceMeters={verification?.distance_meters ?? null}
            heightClass="h-[390px]"
          />
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E7D8BE] shadow-sm p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-[#4A121F] flex items-center gap-2">
                <Compass className="w-5 h-5 text-[#D97706]" />
                GPS Eligibility Check
              </h2>
              {gpsReading && (
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[#F7EFE0] text-[#6E4726]">
                  {gpsReading.source === 'browser_gps' ? 'Live GPS' : 'Demo Sim'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleRealGps}
              disabled={gpsLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-semibold shadow-sm transition disabled:opacity-60"
            >
              {gpsLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
              {verification ? t('recheckLocation') : t('detectLocation')}
            </button>

            {gpsError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
            )}

            {verification ? (
              <div
                className={`p-4 rounded-xl border ${
                  verification.eligible
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  {verification.eligible ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-600" />
                  )}
                  {verification.eligible ? t('eligibleBadge') : t('notEligibleBadge')}
                </div>
                <p className="text-xs mt-1.5 leading-relaxed">{verification.message}</p>

                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-black/10 text-xs">
                  <div>
                    <div className="opacity-75">{t('distanceToTemple')}</div>
                    <div className="font-bold">{Math.round(verification.distance_meters)}m</div>
                  </div>
                  <div>
                    <div className="opacity-75">{t('permittedRadius')}</div>
                    <div className="font-bold">{verification.geofence_radius_meters}m</div>
                  </div>
                  <div>
                    <div className="opacity-75">{t('gpsAccuracy')}</div>
                    <div className="font-bold">
                      {verification.user_coordinates.accuracy_meters ?? '—'}m
                    </div>
                  </div>
                </div>

                {verification.risk_flags.length > 0 && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Risk Flags: {verification.risk_flags.join(', ')}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-[#FFFDF8] border border-[#E7D8BE] text-xs text-[#6E4726]">
                Tap <strong>{t('detectLocation')}</strong> to verify you are within{' '}
                <strong>{temple.geofence_radius}m</strong> of {temple.temple_name}.
              </div>
            )}

            {/* Demo GPS Simulator for Desktop Evaluation */}
            <div className="pt-3 border-t border-[#EFE2CA]">
              <div className="text-[11px] font-bold text-[#6E4726] uppercase tracking-wider mb-2">
                Demo GPS Tester (For Desktop / Remote Review)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSimulateGps(Math.min(80, Math.floor(temple.geofence_radius * 0.4)))}
                  className="px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition"
                >
                  Simulate Inside (~80m)
                </button>
                <button
                  type="button"
                  onClick={() => handleSimulateGps(temple.geofence_radius + 650)}
                  className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold transition"
                >
                  Simulate Outside (+650m)
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!verification?.eligible}
            onClick={() =>
              navigate(`/temples/${temple.id}/book`, {
                state: { gpsReading, verification },
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-semibold shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {t('proceedBooking')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Upcoming Slots Preview */}
      <div className="bg-white rounded-2xl border border-[#E7D8BE] p-6">
        <h2 className="font-display text-2xl font-bold text-[#4A121F] mb-4 flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#D97706]" />
          {t('availableSlots')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {slots.slice(0, 6).map((slot) => {
            const left = Math.max(0, slot.capacity - slot.booked_count);
            return (
              <div
                key={slot.id}
                className="p-4 rounded-xl border border-[#EFE2CA] bg-[#FFFDF8] flex items-center justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-[#D97706]">{slot.slot_date}</div>
                  <div className="font-bold text-sm text-[#4A121F]">
                    {slot.start_time} – {slot.end_time}
                  </div>
                  <div className="text-xs text-[#6E4726]">{slot.category}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold text-emerald-700">{left} left</div>
                  <div className="text-[11px] text-[#6E4726]">of {slot.capacity}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
