import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Play,
  QrCode,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { subscribeTempleQueue } from '../lib/ws';
import type { Booking, LiveQueueSnapshot, Temple } from '../types';

interface VerifyQrResponse {
  valid: boolean;
  signature_verified: boolean;
  is_expired: boolean;
  is_duplicate_scan: boolean;
  can_checkin: boolean;
  error?: string;
  booking?: Booking;
}

export function OperatorDashboardPage() {
  const { user, apiFetch } = useApp();
  const [temples, setTemples] = useState<Temple[]>([]);
  const [selectedTempleId, setSelectedTempleId] = useState<number>(
    user?.assigned_temple_id ?? 1,
  );
  const [queue, setQueue] = useState<LiveQueueSnapshot | null>(null);
  const [qrInput, setQrInput] = useState('');
  const [scanResult, setScanResult] = useState<VerifyQrResponse | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const loadQueue = useCallback(() => {
    apiFetch<{ queue: LiveQueueSnapshot }>(`/api/queue/${selectedTempleId}`)
      .then((res) => setQueue(res.queue))
      .catch((err: Error) => setError(err.message));
  }, [selectedTempleId, apiFetch]);

  useEffect(() => {
    apiFetch<{ temples: Temple[] }>('/api/temples')
      .then((res) => setTemples(res.temples))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    loadQueue();
    const unsub = subscribeTempleQueue(selectedTempleId, () => {
      loadQueue();
    });
    return () => unsub();
  }, [selectedTempleId, loadQueue]);

  useEffect(() => {
    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const verifyPayload = async (payload: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<VerifyQrResponse>('/api/operator/queue/verify-qr', {
        method: 'POST',
        body: JSON.stringify({
          qr_payload: payload.trim(),
          temple_id: selectedTempleId,
        }),
      });
      setScanResult(res);
    } catch (err) {
      setScanResult(null);
      setError((err as Error).message);
    }
  };

  const toggleCamera = async () => {
    setError(null);
    if (cameraActive) {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop().catch(() => {});
      }
      setCameraActive(false);
      return;
    }

    try {
      const qr = new Html5Qrcode('operator-qr-reader');
      scannerRef.current = qr;
      setCameraActive(true);
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          setQrInput(decodedText);
          verifyPayload(decodedText);
          qr.stop().catch(() => {});
          setCameraActive(false);
        },
        () => {},
      );
    } catch (err) {
      setCameraActive(false);
      setError(
        `Camera scanner unavailable (${(err as Error).message}). Use manual QR/Reference verification below.`,
      );
    }
  };

  const handleAction = async (
    bookingId: number,
    action: 'checkin' | 'complete' | 'absent',
  ) => {
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string; queue: LiveQueueSnapshot }>(
        `/api/operator/queue/${bookingId}/${action}`,
        { method: 'POST' },
      );
      setStatusMsg(res.message);
      setQueue(res.queue);
      if (scanResult?.booking?.id === bookingId) {
        setScanResult(null);
        setQrInput('');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCallNext = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ message: string; queue: LiveQueueSnapshot }>(
        '/api/operator/queue/next',
        {
          method: 'POST',
          body: JSON.stringify({ temple_id: selectedTempleId }),
        },
      );
      setStatusMsg(res.message);
      setQueue(res.queue);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user || !['operator', 'admin'].includes(user.role)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center text-red-700 font-semibold">
        Operator or Admin access required.
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#4A121F]">
            Gate Operator Queue Console
          </h1>
          <p className="text-sm text-[#6E4726]">
            Scan devotee QR tokens, verify authenticity, prevent duplicate entry, and advance queue.
          </p>
        </div>
        <select
          value={selectedTempleId}
          onChange={(e) => setSelectedTempleId(Number(e.target.value))}
          className="px-4 py-2.5 rounded-xl border border-[#D4B98C] bg-white text-sm font-semibold text-[#4A121F]"
        >
          {temples.map((t) => (
            <option key={t.id} value={t.id}>
              {t.temple_name}
            </option>
          ))}
        </select>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Grid: QR Scanner & Live Queue Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg text-[#4A121F] flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#D97706]" />
              QR Token Verification
            </h2>
            <button
              type="button"
              onClick={toggleCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6B1D2F] text-white text-xs font-semibold"
            >
              {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              {cameraActive ? 'Stop Camera' : 'Scan with Camera'}
            </button>
          </div>

          <div
            id="operator-qr-reader"
            className={`rounded-xl overflow-hidden border border-[#E7D8BE] ${
              cameraActive ? 'min-h-[240px]' : 'hidden'
            }`}
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (qrInput.trim()) verifyPayload(qrInput);
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-semibold text-[#6E4726]">
              Paste Signed QR Payload or Booking Reference
            </label>
            <textarea
              rows={3}
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder='e.g. {"v":1,"ref":"TSB-..."} or TSB-20261208-T1-001-...'
              className="w-full p-3 rounded-xl border border-[#D4B98C] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-semibold"
            >
              Verify Token Authenticity
            </button>
          </form>

          {scanResult && scanResult.booking && (
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                scanResult.can_checkin
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-amber-50 border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-[#4A121F]">
                  {scanResult.can_checkin ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                  ) : (
                    <XCircle className="w-5 h-5 text-amber-700" />
                  )}
                  Token #{scanResult.booking.token_number}
                </div>
                <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-white border">
                  {scanResult.booking.booking_status}
                </span>
              </div>

              <div className="text-xs space-y-1 text-[#1F2937]">
                <div>
                  <strong>Devotee:</strong> {scanResult.booking.full_name} (
                  {scanResult.booking.mobile_number})
                </div>
                <div>
                  <strong>Reference:</strong> {scanResult.booking.booking_reference}
                </div>
                <div>
                  <strong>Slot:</strong> {scanResult.booking.slot_date} (
                  {scanResult.booking.start_time}–{scanResult.booking.end_time})
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    HMAC Signature: {scanResult.signature_verified ? 'Verified' : 'Ref Lookup'} |
                    Scans: {scanResult.booking.qr_scan_count ?? 0}
                  </span>
                </div>
              </div>

              {scanResult.is_duplicate_scan && (
                <div className="text-xs font-bold text-red-700">
                  Duplicate / Already Processed: Check-in blocked to prevent reuse.
                </div>
              )}

              <div className="flex gap-2 pt-1">
                {scanResult.can_checkin && (
                  <button
                    type="button"
                    onClick={() => handleAction(scanResult.booking!.id, 'checkin')}
                    className="flex-1 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    Mark Arrived (Check In)
                  </button>
                )}
                {['checked_in', 'serving'].includes(scanResult.booking.booking_status) && (
                  <button
                    type="button"
                    onClick={() => handleAction(scanResult.booking!.id, 'complete')}
                    className="flex-1 py-2 rounded-xl bg-[#6B1D2F] text-white text-xs font-bold"
                  >
                    Mark Served
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Live Queue Panel */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E7D8BE] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase font-bold text-[#6E4726]">Currently Serving</div>
              <div className="text-3xl font-extrabold text-[#6B1D2F]">
                {queue?.current_token ? `Token #${queue.current_token}` : 'Not Started'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleCallNext}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-semibold text-sm shadow-sm"
            >
              <Play className="w-4 h-4" />
              Call Next Token
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center bg-[#FFFDF8] p-3 rounded-xl border border-[#EFE2CA]">
            <div>
              <div className="text-[11px] text-[#6E4726]">Waiting</div>
              <div className="text-xl font-bold text-[#4A121F]">{queue?.waiting_count ?? 0}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#6E4726]">Checked In</div>
              <div className="text-xl font-bold text-emerald-700">
                {queue?.checked_in_count ?? 0}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#6E4726]">Served Today</div>
              <div className="text-xl font-bold text-[#D97706]">
                {queue?.served_today_count ?? 0}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7EFE0] text-[#4A121F] uppercase">
                <tr>
                  <th className="px-3 py-2.5">Token</th>
                  <th className="px-3 py-2.5">Devotee</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2CA]">
                {!queue || queue.recent_tokens.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-[#6E4726]">
                      No active tokens in today&apos;s queue.
                    </td>
                  </tr>
                ) : (
                  queue.recent_tokens.map((tok) => (
                    <tr key={tok.id}>
                      <td className="px-3 py-3 font-extrabold text-[#4A121F]">
                        #{tok.token_number}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold">{tok.full_name}</div>
                        <div className="text-[11px] text-[#6E4726]">
                          {tok.start_time}–{tok.end_time}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#F7EFE0] text-[#4A121F]">
                          {tok.booking_status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right space-x-1.5">
                        {tok.booking_status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleAction(tok.id, 'checkin')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold"
                          >
                            <UserCheck className="w-3 h-3 inline mr-1" />
                            Arrive
                          </button>
                        )}
                        {['checked_in', 'serving'].includes(tok.booking_status) && (
                          <button
                            type="button"
                            onClick={() => handleAction(tok.id, 'complete')}
                            className="px-2.5 py-1 rounded-lg bg-[#6B1D2F] text-white font-semibold"
                          >
                            Served
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAction(tok.id, 'absent')}
                          className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 font-semibold"
                        >
                          Absent
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
