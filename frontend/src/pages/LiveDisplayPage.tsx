import { Clock, Users, Wifi } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { subscribeTempleQueue } from '../lib/ws';
import type { LiveQueueSnapshot, Temple } from '../types';

export function LiveDisplayPage() {
  const { templeId } = useParams();
  const navigate = useNavigate();
  const { apiFetch } = useApp();

  const currentId = Number(templeId || 1);
  const [temples, setTemples] = useState<Temple[]>([]);
  const [queue, setQueue] = useState<LiveQueueSnapshot | null>(null);
  const [connected, setConnected] = useState(false);

  const loadQueue = useCallback(() => {
    apiFetch<{ queue: LiveQueueSnapshot }>(`/api/queue/${currentId}`)
      .then((res) => setQueue(res.queue))
      .catch(() => {});
  }, [currentId, apiFetch]);

  useEffect(() => {
    apiFetch<{ temples: Temple[] }>('/api/temples')
      .then((res) => setTemples(res.temples))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    loadQueue();
    setConnected(true);
    const unsub = subscribeTempleQueue(currentId, (evt) => {
      if (evt.payload && typeof evt.payload === 'object' && 'current_token' in evt.payload) {
        setQueue(evt.payload as unknown as LiveQueueSnapshot);
      } else {
        loadQueue();
      }
    });
    return () => {
      setConnected(false);
      unsub();
    };
  }, [currentId, loadQueue]);

  return (
    <div className="min-h-[80vh] bg-[#4A121F] text-[#FFFDF8] py-8 px-4 sm:px-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#8C2D19] pb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FBBF24]">
              <Wifi className={`w-4 h-4 ${connected ? 'text-emerald-400' : 'text-gray-400'}`} />
              Temple Courtyard Live Queue Screen
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold mt-1">
              {queue?.temple_name || 'Loading Temple...'}
            </h1>
            {queue?.temple_name_ml && (
              <p className="text-sm text-[#FDE68A]/85">{queue.temple_name_ml}</p>
            )}
          </div>

          <select
            value={currentId}
            onChange={(e) => navigate(`/display/${e.target.value}`)}
            className="px-4 py-2.5 rounded-xl bg-[#6B1D2F] border border-[#C8962E] text-sm font-semibold text-white"
          >
            {temples.map((t) => (
              <option key={t.id} value={t.id}>
                {t.temple_name}
              </option>
            ))}
          </select>
        </div>

        {/* Giant Now Serving Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-gradient-to-br from-[#6B1D2F] to-[#8C2D19] border-2 border-[#C8962E] rounded-3xl p-8 text-center flex flex-col justify-center shadow-xl">
            <div className="text-xs uppercase tracking-widest font-bold text-[#FDE68A]">
              Currently Serving Token
            </div>
            <div className="text-7xl sm:text-8xl font-extrabold text-[#FBBF24] my-4">
              {queue?.current_token ? `#${queue.current_token}` : '—'}
            </div>
            <div className="text-sm text-white/90">{queue?.currently_serving || 'Not Started'}</div>

            <div className="grid grid-cols-3 gap-3 mt-8 pt-6 border-t border-white/15 text-center">
              <div>
                <div className="text-[11px] text-[#FDE68A]">Waiting</div>
                <div className="text-2xl font-bold">{queue?.waiting_count ?? 0}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#FDE68A]">Arrived</div>
                <div className="text-2xl font-bold text-emerald-300">
                  {queue?.checked_in_count ?? 0}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#FDE68A]">Served</div>
                <div className="text-2xl font-bold text-[#FBBF24]">
                  {queue?.served_today_count ?? 0}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#FFFDF8] text-[#1F2937] rounded-3xl p-6 border-2 border-[#C8962E] shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-2xl font-bold text-[#4A121F] flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#D97706]" />
                  Upcoming Tokens in Queue
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-[#F7EFE0] text-[#6B1D2F]">
                  <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                  Est. Wait: {queue?.estimated_wait_time ?? 0} min
                </span>
              </div>

              {!queue || queue.recent_tokens.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#6E4726]">
                  No active tokens waiting in the queue right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {queue.recent_tokens.slice(0, 8).map((tok) => (
                    <div
                      key={tok.id}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                        tok.booking_status === 'serving'
                          ? 'bg-amber-50 border-[#D97706] shadow-sm'
                          : tok.booking_status === 'checked_in'
                            ? 'bg-emerald-50 border-emerald-200'
                            : 'bg-white border-[#E7D8BE]'
                      }`}
                    >
                      <div>
                        <div className="text-xl font-extrabold text-[#4A121F]">
                          #{tok.token_number}
                        </div>
                        <div className="text-xs text-[#6E4726] truncate max-w-[140px]">
                          {tok.category}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                          tok.booking_status === 'serving'
                            ? 'bg-[#D97706] text-white'
                            : tok.booking_status === 'checked_in'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-[#F7EFE0] text-[#4A121F]'
                        }`}
                      >
                        {tok.booking_status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#E7D8BE] text-[11px] text-[#6E4726] flex justify-between">
              <span>Auto-synced via WebSockets</span>
              <span>
                Last updated:{' '}
                {queue?.updated_at ? new Date(queue.updated_at).toLocaleTimeString() : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
