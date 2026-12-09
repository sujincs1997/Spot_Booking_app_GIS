import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Crosshair,
  QrCode,
  Ticket,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { offsetCoordinatesMeters, requestBrowserLocation, type GpsReading } from '../lib/geo';
import type { Booking, GeofenceVerification, QueueSlot, Temple } from '../types';

export function BookingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, apiFetch, t } = useApp();

  const navState = location.state as {
    gpsReading?: GpsReading;
    verification?: GeofenceVerification;
  } | null;

  const [temple, setTemple] = useState<Temple | null>(null);
  const [slots, setSlots] = useState<QueueSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [gpsReading, setGpsReading] = useState<GpsReading | null>(navState?.gpsReading ?? null);
  const [verification, setVerification] = useState<GeofenceVerification | null>(
    navState?.verification ?? null,
  );
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<{ temple: Temple; slots: QueueSlot[] }>(`/api/temples/${id}`)
      .then((res) => {
        setTemple(res.temple);
        setSlots(res.slots);
        const firstOpen = res.slots.find((s) => s.status === 'open' && s.booked_count < s.capacity);
        if (firstOpen) setSelectedSlotId(firstOpen.id);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, apiFetch]);

  const verifyCoords = async (reading: GpsReading) => {
    if (!temple) return;
    setError(null);
    setGpsReading(reading);
    try {
      const res = await apiFetch<GeofenceVerification>('/api/location/verify', {
        method: 'POST',
        body: JSON.stringify({
          temple_id: temple.id,
          latitude: reading.latitude,
          longitude: reading.longitude,
          accuracy: reading.accuracy,
        }),
      });
      setVerification(res);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleBrowserGps = async () => {
    setError(null);
    try {
      const reading = await requestBrowserLocation();
      await verifyCoords(reading);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleConfirmBooking = async () => {
    if (!temple || !selectedSlotId || !gpsReading) return;
    if (!user) {
      navigate('/login', { state: { from: `/temples/${temple.id}/book` } });
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          temple_id: temple.id,
          slot_id: selectedSlotId,
          latitude: gpsReading.latitude,
          longitude: gpsReading.longitude,
          accuracy: gpsReading.accuracy,
        }),
      });
      setConfirmedBooking(res.booking);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-80 rounded-2xl bg-[#F7EFE0] animate-pulse" />
      </div>
    );
  }

  if (!temple) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center text-red-700">
        {error || 'Temple not found.'}
      </div>
    );
  }

  if (confirmedBooking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="bg-white rounded-3xl border-2 border-[#C8962E] shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-[#6B1D2F] to-[#8C2D19] text-white p-6 text-center">
            <CheckCircle2 className="w-12 h-12 text-[#FBBF24] mx-auto mb-2" />
            <h1 className="font-display text-3xl font-bold">Spot Token Confirmed</h1>
            <p className="text-xs text-[#FDE68A] mt-1">{confirmedBooking.temple_name}</p>
          </div>

          <div className="p-6 text-center space-y-5">
            <div className="inline-block px-6 py-3 rounded-2xl bg-[#F7EFE0] border border-[#D4B98C]">
              <div className="text-xs uppercase font-bold text-[#6E4726]">Token Number</div>
              <div className="text-5xl font-extrabold text-[#6B1D2F]">
                #{confirmedBooking.token_number}
              </div>
            </div>

            {confirmedBooking.qr_data_url && (
              <div className="flex flex-col items-center">
                <img
                  src={confirmedBooking.qr_data_url}
                  alt="Booking QR Code"
                  className="w-52 h-52 rounded-2xl border border-[#E7D8BE] p-2 bg-[#FFFDF8] shadow-sm"
                />
                <span className="text-[11px] text-[#6E4726] mt-2 inline-flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5 text-[#D97706]" />
                  Show this QR code at the Temple Gate Operator counter
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-left bg-[#FFFDF8] p-4 rounded-2xl border border-[#E7D8BE] text-xs">
              <div>
                <div className="text-[#6E4726]">Booking ID</div>
                <div className="font-mono font-bold text-[#4A121F] break-all">
                  {confirmedBooking.booking_reference}
                </div>
              </div>
              <div>
                <div className="text-[#6E4726]">Status</div>
                <div className="font-bold uppercase text-emerald-700">
                  {confirmedBooking.booking_status}
                </div>
              </div>
              <div>
                <div className="text-[#6E4726]">Darshan Date &amp; Slot</div>
                <div className="font-bold text-[#4A121F]">
                  {confirmedBooking.slot_date} ({confirmedBooking.start_time}–
                  {confirmedBooking.end_time})
                </div>
              </div>
              <div>
                <div className="text-[#6E4726]">Verified Distance</div>
                <div className="font-bold text-[#4A121F]">
                  {Math.round(confirmedBooking.distance_meters)}m from temple
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Link
                to="/my-bookings"
                className="flex-1 py-3 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-semibold text-sm transition"
              >
                Track Live Queue
              </Link>
              <Link
                to="/"
                className="px-5 py-3 rounded-xl border border-[#D4B98C] text-[#4A121F] font-semibold text-sm hover:bg-[#F7EFE0]"
              >
                Home
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <Link to={`/temples/${temple.id}`} className="text-xs font-semibold text-[#D97706] hover:underline">
            &larr; Back to Temple Map
          </Link>
          <h1 className="font-display text-3xl font-bold text-[#4A121F] mt-1">
            Book Darshan Spot — {temple.temple_name}
          </h1>
        </div>
      </div>

      {!user && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-900">
            <strong>Sign In Required:</strong> Please sign in with your mobile number &amp; OTP to
            confirm your spot token.
          </div>
          <Link
            to="/login"
            state={{ from: `/temples/${temple.id}/book` }}
            className="px-4 py-2 rounded-xl bg-[#D97706] text-white text-xs font-semibold shrink-0"
          >
            Sign In / Register
          </Link>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: GPS Status */}
      <div className="bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-lg text-[#4A121F]">
            Step 1: Live GPS Geofence Verification
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBrowserGps}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-semibold"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {t('detectLocation')}
            </button>
            <button
              type="button"
              onClick={() => {
                const c = offsetCoordinatesMeters(temple.latitude, temple.longitude, 60, 0);
                verifyCoords({
                  latitude: c.latitude,
                  longitude: c.longitude,
                  accuracy: 12,
                  source: 'demo_simulator',
                  capturedAt: new Date().toISOString(),
                });
              }}
              className="px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold"
            >
              Demo: Inside Fence
            </button>
          </div>
        </div>

        {verification ? (
          <div
            className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              verification.eligible
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <span className="font-semibold">
              {verification.eligible ? 'ELIGIBLE' : 'NOT ELIGIBLE'} — Distance:{' '}
              {Math.round(verification.distance_meters)}m / {verification.geofence_radius_meters}m
              permitted
            </span>
            <span>Accuracy: {verification.user_coordinates.accuracy_meters ?? '—'}m</span>
          </div>
        ) : (
          <p className="text-xs text-[#6E4726]">
            Please detect your GPS location before confirming a slot.
          </p>
        )}
      </div>

      {/* Step 2: Slot Selection */}
      <div className="bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4">
        <h2 className="font-bold text-lg text-[#4A121F] flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#D97706]" />
          Step 2: Select Darshan Slot
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {slots.map((slot) => {
            const remaining = Math.max(0, slot.capacity - slot.booked_count);
            const isFull = slot.status !== 'open' || remaining === 0;
            const selected = selectedSlotId === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={isFull}
                onClick={() => setSelectedSlotId(slot.id)}
                className={`text-left p-4 rounded-xl border-2 transition ${
                  selected
                    ? 'border-[#6B1D2F] bg-[#FFFDF8] shadow-sm'
                    : 'border-[#EFE2CA] hover:border-[#D4B98C]'
                } ${isFull ? 'opacity-50 cursor-not-allowed bg-gray-50' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#D97706]">{slot.slot_date}</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      isFull ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {isFull ? slot.status.toUpperCase() : `${remaining} spots left`}
                  </span>
                </div>
                <div className="font-bold text-base text-[#4A121F] mt-1 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#8C5A2B]" />
                  {slot.start_time} – {slot.end_time}
                </div>
                <div className="text-xs text-[#6E4726] mt-1">{slot.category}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Confirm */}
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!verification?.eligible || !selectedSlotId || submitting}
          onClick={handleConfirmBooking}
          className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-bold shadow-md transition disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Ticket className="w-5 h-5" />
          {submitting ? 'Confirming Spot Token...' : t('confirmBooking')}
        </button>
      </div>
    </div>
  );
}
