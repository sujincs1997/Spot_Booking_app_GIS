import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  MapPin,
  Play,
  Plus,
  Save,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { GeofenceMap } from '../components/GeofenceMap';
import { useApp } from '../context/AppContext';
import { subscribeTempleQueue } from '../lib/ws';
import type { Booking, Temple } from '../types';

interface DashboardData {
  date: string;
  kpis: {
    total_bookings_today: number;
    active_queue: number;
    checked_in: number;
    served_devotees: number;
    cancelled_bookings: number;
    absent_devotees: number;
    total_slot_capacity: number;
    available_capacity: number;
  };
  active_bookings: Booking[];
}

interface ReportsData {
  daily_stats: Array<{
    slot_date: string;
    total_bookings: number;
    served: number;
    cancelled: number;
    absent: number;
    avg_distance_meters: number;
  }>;
  peak_slots: Array<{
    start_time: string;
    end_time: string;
    category: string;
    total_booked: number;
    total_capacity: number;
  }>;
  recent_audits: Array<{
    id: number;
    action: string;
    timestamp: string;
    full_name?: string;
    role?: string;
    details: string;
  }>;
}

export function AdminDashboardPage() {
  const { user, apiFetch } = useApp();
  const [tab, setTab] = useState<'queue' | 'geofence' | 'manage' | 'reports'>('queue');
  const [temples, setTemples] = useState<Temple[]>([]);
  const [selectedTempleId, setSelectedTempleId] = useState<number>(1);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [reports, setReports] = useState<ReportsData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Geofence editor state
  const [editLat, setEditLat] = useState(8.4829);
  const [editLng, setEditLng] = useState(76.9436);
  const [editRadius, setEditRadius] = useState(300);
  const [editCapacity, setEditCapacity] = useState(500);
  const [editOpening, setEditOpening] = useState('04:30');
  const [editClosing, setEditClosing] = useState('20:30');
  const [editEnabled, setEditEnabled] = useState(true);
  const [editAllowMulti, setEditAllowMulti] = useState(false);

  // New slot state
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotStart, setSlotStart] = useState('12:00');
  const [slotEnd, setSlotEnd] = useState('14:00');
  const [slotCategory, setSlotCategory] = useState('Special Darshan');
  const [slotCapacity, setSlotCapacity] = useState(60);

  // New temple state
  const [newTempleName, setNewTempleName] = useState('');
  const [newTempleAddress, setNewTempleAddress] = useState('');
  const [newTempleDistrict, setNewTempleDistrict] = useState('Ernakulam');
  const [newTempleLat, setNewTempleLat] = useState(9.9674);
  const [newTempleLng, setNewTempleLng] = useState(76.2991);
  const [newTempleRadius, setNewTempleRadius] = useState(300);

  const loadTemples = useCallback(() => {
    apiFetch<{ temples: Temple[] }>('/api/temples')
      .then((res) => {
        setTemples(res.temples);
        const current = res.temples.find((t) => t.id === selectedTempleId) ?? res.temples[0];
        if (current) {
          setSelectedTempleId(current.id);
          setEditLat(current.latitude);
          setEditLng(current.longitude);
          setEditRadius(current.geofence_radius);
          setEditCapacity(current.daily_capacity);
          setEditOpening(current.opening_time);
          setEditClosing(current.closing_time);
          setEditEnabled(current.booking_enabled);
          setEditAllowMulti(current.allow_multiple_bookings);
        }
      })
      .catch((err: Error) => setError(err.message));
  }, [apiFetch, selectedTempleId]);

  const loadDashboard = useCallback(() => {
    apiFetch<DashboardData>(`/api/admin/dashboard?temple_id=${selectedTempleId}`)
      .then(setDashboard)
      .catch((err: Error) => setError(err.message));
  }, [apiFetch, selectedTempleId]);

  const loadReports = useCallback(() => {
    apiFetch<ReportsData>(`/api/admin/reports?temple_id=${selectedTempleId}`)
      .then(setReports)
      .catch((err: Error) => setError(err.message));
  }, [apiFetch, selectedTempleId]);

  useEffect(() => {
    loadTemples();
  }, [loadTemples]);

  useEffect(() => {
    loadDashboard();
    loadReports();
    const unsub = subscribeTempleQueue(selectedTempleId, () => {
      loadDashboard();
    });
    return () => unsub();
  }, [selectedTempleId, loadDashboard, loadReports]);

  const currentTemple = temples.find((t) => t.id === selectedTempleId) ?? temples[0];

  const handleSelectTemple = (tid: number) => {
    setSelectedTempleId(tid);
    const t = temples.find((item) => item.id === tid);
    if (t) {
      setEditLat(t.latitude);
      setEditLng(t.longitude);
      setEditRadius(t.geofence_radius);
      setEditCapacity(t.daily_capacity);
      setEditOpening(t.opening_time);
      setEditClosing(t.closing_time);
      setEditEnabled(t.booking_enabled);
      setEditAllowMulti(t.allow_multiple_bookings);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/temples/${selectedTempleId}/settings`, {
        method: 'PUT',
        body: JSON.stringify({
          latitude: editLat,
          longitude: editLng,
          geofence_radius: editRadius,
          daily_capacity: editCapacity,
          opening_time: editOpening,
          closing_time: editClosing,
          booking_enabled: editEnabled,
          allow_multiple_bookings: editAllowMulti,
        }),
      });
      setNotice('Geofence & temple operational settings updated.');
      loadTemples();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCallNext = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/operator/queue/next', {
        method: 'POST',
        body: JSON.stringify({ temple_id: selectedTempleId }),
      });
      setNotice(res.message);
      loadDashboard();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleBookingStatusAction = async (
    bookingId: number,
    action: 'complete' | 'absent' | 'cancel',
  ) => {
    setError(null);
    try {
      if (action === 'cancel') {
        await apiFetch(`/api/bookings/${bookingId}`, { method: 'DELETE' });
        setNotice('Booking cancelled and slot capacity restored.');
      } else {
        const res = await apiFetch<{ message: string }>(
          `/api/operator/queue/${bookingId}/${action}`,
          { method: 'POST' },
        );
        setNotice(res.message);
      }
      loadDashboard();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch(`/api/admin/temples/${selectedTempleId}/slots`, {
        method: 'POST',
        body: JSON.stringify({
          slot_date: slotDate,
          start_time: slotStart,
          end_time: slotEnd,
          category: slotCategory,
          capacity: Number(slotCapacity),
        }),
      });
      setNotice('New queue slot added successfully.');
      loadDashboard();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateTemple = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ temple: Temple }>('/api/admin/temples', {
        method: 'POST',
        body: JSON.stringify({
          temple_name: newTempleName,
          address: newTempleAddress,
          district: newTempleDistrict,
          latitude: Number(newTempleLat),
          longitude: Number(newTempleLng),
          geofence_radius: Number(newTempleRadius),
          daily_capacity: 400,
        }),
      });
      setNotice(`Temple "${res.temple.temple_name}" registered.`);
      setNewTempleName('');
      setNewTempleAddress('');
      loadTemples();
      setSelectedTempleId(res.temple.id);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRetentionCleanup = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ message: string; anonymized_records: number }>(
        '/api/admin/retention/cleanup',
        { method: 'POST' },
      );
      setNotice(`${res.message} (${res.anonymized_records} records anonymized)`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center text-red-700 font-semibold">
        Temple Administrator access required.
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#4A121F]">
            Temple Administrator Console
          </h1>
          <p className="text-sm text-[#6E4726]">
            Manage GPS geofencing, capacity limits, live queue progression, and daily reports.
          </p>
        </div>

        <select
          value={selectedTempleId}
          onChange={(e) => handleSelectTemple(Number(e.target.value))}
          className="px-4 py-2.5 rounded-xl border border-[#D4B98C] bg-white text-sm font-semibold text-[#4A121F]"
        >
          {temples.map((t) => (
            <option key={t.id} value={t.id}>
              {t.temple_name}
            </option>
          ))}
        </select>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Bookings Today',
            value: dashboard?.kpis.total_bookings_today ?? 0,
            accent: 'text-[#4A121F]',
          },
          {
            label: 'Active Queue',
            value: dashboard?.kpis.active_queue ?? 0,
            accent: 'text-[#D97706]',
          },
          {
            label: 'Available Slot Capacity',
            value: dashboard?.kpis.available_capacity ?? 0,
            accent: 'text-emerald-700',
          },
          {
            label: 'Served Devotees',
            value: dashboard?.kpis.served_devotees ?? 0,
            accent: 'text-[#6B1D2F]',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl border border-[#E7D8BE] p-5 shadow-sm">
            <div className="text-xs font-semibold text-[#6E4726]">{kpi.label}</div>
            <div className={`text-3xl font-extrabold mt-1 ${kpi.accent}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E7D8BE] pb-3">
        {[
          { id: 'queue', label: 'Live Queue & Bookings', icon: Activity },
          { id: 'geofence', label: 'Geofence & Settings', icon: Sliders },
          { id: 'manage', label: 'Add Temple & Slots', icon: Plus },
          { id: 'reports', label: 'Reports & Audit Logs', icon: BarChart3 },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
              tab === item.id
                ? 'bg-[#6B1D2F] text-white shadow-sm'
                : 'bg-[#F7EFE0] text-[#4A121F] hover:bg-[#EFE0C4]'
            }`}
          >
            <item.icon className="w-4 h-4" />
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Live Queue */}
      {tab === 'queue' && (
        <div className="bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-lg text-[#4A121F]">
              Today&apos;s Active Bookings ({dashboard?.date})
            </h2>
            <button
              type="button"
              onClick={handleCallNext}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold"
            >
              <Play className="w-4 h-4" />
              Call Next Token
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7EFE0] text-[#4A121F] uppercase">
                <tr>
                  <th className="px-3 py-2.5">Token</th>
                  <th className="px-3 py-2.5">Devotee</th>
                  <th className="px-3 py-2.5">Slot</th>
                  <th className="px-3 py-2.5">GPS Distance</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2CA]">
                {!dashboard || dashboard.active_bookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#6E4726]">
                      No bookings recorded today for this temple yet.
                    </td>
                  </tr>
                ) : (
                  dashboard.active_bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-3 py-3 font-extrabold text-[#4A121F]">#{b.token_number}</td>
                      <td className="px-3 py-3">
                        <div className="font-semibold">{b.full_name}</div>
                        <div className="text-[11px] text-[#6E4726]">{b.mobile_number}</div>
                      </td>
                      <td className="px-3 py-3">
                        {b.start_time}–{b.end_time}
                        <div className="text-[11px] text-[#6E4726]">{b.category}</div>
                      </td>
                      <td className="px-3 py-3">{Math.round(b.distance_meters)}m</td>
                      <td className="px-3 py-3 uppercase font-bold">{b.booking_status}</td>
                      <td className="px-3 py-3 text-right space-x-1.5">
                        {['confirmed', 'checked_in', 'serving'].includes(b.booking_status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleBookingStatusAction(b.id, 'complete')}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold"
                            >
                              Served
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBookingStatusAction(b.id, 'absent')}
                              className="px-2.5 py-1 rounded-lg border border-amber-300 text-amber-800 font-semibold"
                            >
                              Absent
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBookingStatusAction(b.id, 'cancel')}
                              className="px-2 py-1 rounded-lg border border-red-200 text-red-700 font-semibold"
                            >
                              <Trash2 className="w-3 h-3 inline" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Geofence & Settings */}
      {tab === 'geofence' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            <GeofenceMap
              templeLat={editLat}
              templeLng={editLng}
              templeName={currentTemple?.temple_name || 'Temple'}
              geofenceRadius={editRadius}
              editable
              onSelectCoordinates={(lat, lng) => {
                setEditLat(lat);
                setEditLng(lng);
              }}
              heightClass="h-[420px]"
            />
          </div>

          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4"
          >
            <h2 className="font-bold text-lg text-[#4A121F] flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#D97706]" />
              Geofence &amp; Operational Rules
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#6E4726] mb-1">Latitude</label>
                <input
                  type="number"
                  step="0.000001"
                  value={editLat}
                  onChange={(e) => setEditLat(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#6E4726] mb-1">Longitude</label>
                <input
                  type="number"
                  step="0.000001"
                  value={editLng}
                  onChange={(e) => setEditLng(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6E4726] mb-1.5">
                Geofence Radius: <strong>{editRadius} meters</strong>
              </label>
              <div className="flex flex-wrap gap-2 mb-2">
                {[100, 200, 300, 500, 1000].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setEditRadius(r)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                      editRadius === r
                        ? 'bg-[#6B1D2F] text-white border-[#6B1D2F]'
                        : 'bg-[#FFFDF8] text-[#4A121F] border-[#D4B98C]'
                    }`}
                  >
                    {r}m
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={50}
                max={2000}
                step={25}
                value={editRadius}
                onChange={(e) => setEditRadius(Number(e.target.value))}
                className="w-full accent-[#D97706]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#6E4726] mb-1">
                  Daily Capacity
                </label>
                <input
                  type="number"
                  min={1}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#6E4726] mb-1">Opening</label>
                <input
                  type="text"
                  value={editOpening}
                  onChange={(e) => setEditOpening(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#6E4726] mb-1">Closing</label>
                <input
                  type="text"
                  value={editClosing}
                  onChange={(e) => setEditClosing(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#FFFDF8] border border-[#E7D8BE] cursor-pointer">
                <span className="text-xs font-bold text-[#4A121F]">
                  Enable Spot Booking (Uncheck for Emergency Suspension)
                </span>
                <input
                  type="checkbox"
                  checked={editEnabled}
                  onChange={(e) => setEditEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#6B1D2F]"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#FFFDF8] border border-[#E7D8BE] cursor-pointer">
                <span className="text-xs font-bold text-[#4A121F]">
                  Allow Multiple Active Bookings per Devotee
                </span>
                <input
                  type="checkbox"
                  checked={editAllowMulti}
                  onChange={(e) => setEditAllowMulti(e.target.checked)}
                  className="w-4 h-4 accent-[#6B1D2F]"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-semibold text-sm"
            >
              <Save className="w-4 h-4" />
              Save Geofence Settings
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Add Temple & Slots */}
      {tab === 'manage' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddSlot}
            className="bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4"
          >
            <h2 className="font-bold text-lg text-[#4A121F]">
              Add Queue Slot ({currentTemple?.temple_name})
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={slotDate}
                  onChange={(e) => setSlotDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Capacity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={slotCapacity}
                  onChange={(e) => setSlotCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Start Time</label>
                <input
                  type="text"
                  required
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">End Time</label>
                <input
                  type="text"
                  required
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Darshan Category</label>
              <select
                value={slotCategory}
                onChange={(e) => setSlotCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
              >
                <option value="General Darshan">General Darshan</option>
                <option value="Special Darshan">Special Darshan</option>
                <option value="Senior Citizen / Divyang">Senior Citizen / Divyang</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#D97706] text-white font-semibold text-sm"
            >
              Create Queue Slot
            </button>
          </form>

          <form
            onSubmit={handleCreateTemple}
            className="bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4"
          >
            <h2 className="font-bold text-lg text-[#4A121F]">Register New Temple</h2>
            <input
              type="text"
              required
              placeholder="Temple Name (e.g., Chottanikkara Devi Temple)"
              value={newTempleName}
              onChange={(e) => setNewTempleName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
            />
            <input
              type="text"
              required
              placeholder="Full Address"
              value={newTempleAddress}
              onChange={(e) => setNewTempleAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="District"
                value={newTempleDistrict}
                onChange={(e) => setNewTempleDistrict(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
              />
              <input
                type="number"
                placeholder="Radius (m)"
                value={newTempleRadius}
                onChange={(e) => setNewTempleRadius(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Latitude"
                value={newTempleLat}
                onChange={(e) => setNewTempleLat(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
              />
              <input
                type="number"
                step="0.0001"
                placeholder="Longitude"
                value={newTempleLng}
                onChange={(e) => setNewTempleLng(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#D4B98C] text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#6B1D2F] text-white font-semibold text-sm"
            >
              Add Temple &amp; Initialize Slots
            </button>
          </form>
        </div>
      )}

      {/* Tab 4: Reports & Audit Logs */}
      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-[#E7D8BE]">
            <div className="flex items-center gap-2 text-xs text-[#6E4726]">
              <Shield className="w-4 h-4 text-[#D97706]" />
              <span>Enforce GPS coordinate retention policy (anonymize expired location fields).</span>
            </div>
            <button
              type="button"
              onClick={handleRetentionCleanup}
              className="px-4 py-2 rounded-xl border border-[#D4B98C] bg-[#F7EFE0] text-xs font-bold text-[#4A121F]"
            >
              Run Retention Cleanup
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#E7D8BE] p-5">
              <h3 className="font-bold text-base text-[#4A121F] mb-3">Daily Booking Summary</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7EFE0]">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Served</th>
                      <th className="px-3 py-2">Cancelled</th>
                      <th className="px-3 py-2">Avg Dist</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE2CA]">
                    {(reports?.daily_stats ?? []).map((row) => (
                      <tr key={row.slot_date}>
                        <td className="px-3 py-2 font-semibold">{row.slot_date}</td>
                        <td className="px-3 py-2">{row.total_bookings}</td>
                        <td className="px-3 py-2 text-emerald-700 font-bold">{row.served}</td>
                        <td className="px-3 py-2">{row.cancelled}</td>
                        <td className="px-3 py-2">{row.avg_distance_meters ?? 0}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E7D8BE] p-5">
              <h3 className="font-bold text-base text-[#4A121F] mb-3">Peak Slot Analytics</h3>
              <div className="space-y-2.5">
                {(reports?.peak_slots ?? []).map((s, idx) => {
                  const pct = s.total_capacity
                    ? Math.round((Number(s.total_booked) / Number(s.total_capacity)) * 100)
                    : 0;
                  return (
                    <div key={`${s.start_time}-${s.category}-${idx}`} className="text-xs">
                      <div className="flex justify-between font-semibold mb-1">
                        <span>
                          {s.start_time}–{s.end_time} ({s.category})
                        </span>
                        <span>
                          {s.total_booked} / {s.total_capacity} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F7EFE0] overflow-hidden">
                        <div
                          className="h-full bg-[#D97706]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E7D8BE] p-5">
            <h3 className="font-bold text-base text-[#4A121F] mb-3">Recent Security &amp; Audit Logs</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7EFE0]">
                  <tr>
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Actor</th>
                    <th className="px-3 py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE2CA]">
                  {(reports?.recent_audits ?? []).slice(0, 15).map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {new Date(a.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#6B1D2F]">
                        {a.action}
                      </td>
                      <td className="px-3 py-2">{a.full_name || 'Guest / System'}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-[#6E4726] max-w-md truncate">
                        {a.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
