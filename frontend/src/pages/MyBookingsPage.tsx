import { Clock, MapPin, QrCode, RefreshCw, Ticket, Trash2, Wifi } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { subscribeTempleQueue } from '../lib/ws';
import type { Booking } from '../types';

export function MyBookingsPage() {
  const { user, apiFetch } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wsLive, setWsLive] = useState(false);

  const loadBookings = useCallback(() => {
    if (!user) return;
    setLoading(true);
    apiFetch<{ bookings: Booking[] }>('/api/bookings/my')
      .then((res) => {
        setBookings(res.bookings);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user, apiFetch]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const activeBookings = bookings.filter((b) =>
    ['confirmed', 'checked_in', 'serving'].includes(b.booking_status),
  );
  const historyBookings = bookings.filter(
    (b) => !['confirmed', 'checked_in', 'serving'].includes(b.booking_status),
  );

  // Subscribe to real-time WebSocket queue updates for active temples
  useEffect(() => {
    const templeIds = Array.from(new Set(activeBookings.map((b) => b.temple_id)));
    if (templeIds.length === 0) return;

    setWsLive(true);
    const unsubs = templeIds.map((tid) =>
      subscribeTempleQueue(tid, () => {
        loadBookings();
      }),
    );

    return () => {
      setWsLive(false);
      unsubs.forEach((fn) => fn());
    };
  }, [activeBookings.map((b) => b.temple_id).join(','), loadBookings]);

  const handleCancel = async (bookingId: number) => {
    if (!window.confirm('Cancel this spot booking? Your queue token will be released.')) return;
    try {
      await apiFetch(`/api/bookings/${bookingId}`, { method: 'DELETE' });
      loadBookings();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <p className="text-[#4A121F] font-semibold mb-4">Sign in to view your spot bookings.</p>
        <Link to="/login" className="px-6 py-3 rounded-xl bg-[#D97706] text-white font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#4A121F]">My Darshan Bookings</h1>
          <p className="text-sm text-[#6E4726]">
            Live queue tracking, QR gate passes, and past visit history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {wsLive && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
              <Wifi className="w-3.5 h-3.5" />
              Live Queue Sync
            </span>
          )}
          <button
            type="button"
            onClick={loadBookings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D4B98C] text-xs font-semibold text-[#4A121F] hover:bg-[#F7EFE0]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Active Bookings */}
      <section className="space-y-4">
        <h2 className="font-bold text-lg text-[#4A121F] flex items-center gap-2">
          <Ticket className="w-5 h-5 text-[#D97706]" />
          Active Queue Passes ({activeBookings.length})
        </h2>

        {loading && bookings.length === 0 ? (
          <div className="h-48 rounded-2xl bg-[#F7EFE0] animate-pulse" />
        ) : activeBookings.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E7D8BE] p-8 text-center">
            <p className="text-sm text-[#6E4726]">You have no active spot bookings right now.</p>
            <Link
              to="/"
              className="inline-block mt-4 px-5 py-2.5 rounded-xl bg-[#6B1D2F] text-white text-sm font-semibold"
            >
              Find a Temple
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {activeBookings.map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-3xl border-2 border-[#C8962E] shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12"
              >
                <div className="md:col-span-8 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase">
                      {b.booking_status.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-xs text-[#6E4726]">{b.booking_reference}</span>
                  </div>

                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#4A121F]">
                      {b.temple_name}
                    </h3>
                    <p className="text-xs text-[#6E4726] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
                      {b.temple_address}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FFFDF8] p-3.5 rounded-2xl border border-[#EFE2CA]">
                    <div>
                      <div className="text-[11px] text-[#6E4726]">Your Token</div>
                      <div className="text-2xl font-extrabold text-[#6B1D2F]">#{b.token_number}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6E4726]">Serving Now</div>
                      <div className="text-xl font-bold text-[#D97706]">
                        {b.current_token ? `#${b.current_token}` : 'Waiting'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6E4726]">Queue Position</div>
                      <div className="text-xl font-bold text-[#4A121F]">
                        {b.booking_status === 'serving' ? 'Now!' : `#${b.queue_position ?? 1}`}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#6E4726]">Est. Wait</div>
                      <div className="text-xl font-bold text-emerald-700">
                        {b.personal_wait_minutes ?? 0} min
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E4726]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                      {b.slot_date} • {b.start_time}–{b.end_time} ({b.category})
                    </span>
                    {['confirmed', 'checked_in'].includes(b.booking_status) && (
                      <button
                        type="button"
                        onClick={() => handleCancel(b.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>

                <div className="md:col-span-4 bg-[#F7EFE0]/70 border-t md:border-t-0 md:border-l border-[#E7D8BE] p-6 flex flex-col items-center justify-center text-center">
                  {b.qr_data_url && (
                    <img
                      src={b.qr_data_url}
                      alt={`QR for token ${b.token_number}`}
                      className="w-44 h-44 rounded-xl bg-white p-2 border border-[#D4B98C] shadow-sm"
                    />
                  )}
                  <div className="mt-2 text-xs font-semibold text-[#4A121F] inline-flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-[#D97706]" />
                    Gate Check-In QR
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Booking History */}
      <section className="space-y-4">
        <h2 className="font-bold text-lg text-[#4A121F]">
          Booking History ({historyBookings.length})
        </h2>
        {historyBookings.length === 0 ? (
          <p className="text-xs text-[#6E4726]">No past bookings yet.</p>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E7D8BE] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7EFE0] text-[#4A121F] uppercase">
                  <tr>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Temple</th>
                    <th className="px-4 py-3">Date &amp; Slot</th>
                    <th className="px-4 py-3">Token</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE2CA]">
                  {historyBookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{b.booking_reference}</td>
                      <td className="px-4 py-3 font-medium">{b.temple_name}</td>
                      <td className="px-4 py-3">
                        {b.slot_date} ({b.start_time}–{b.end_time})
                      </td>
                      <td className="px-4 py-3 font-bold">#{b.token_number}</td>
                      <td className="px-4 py-3 uppercase font-semibold">{b.booking_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
