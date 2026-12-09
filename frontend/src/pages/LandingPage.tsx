import { ArrowRight, Clock, Compass, MapPin, Navigation, QrCode, Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { Temple } from '../types';

export function LandingPage() {
  const { apiFetch, lang, t } = useApp();
  const [temples, setTemples] = useState<Temple[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      apiFetch<{ temples: Temple[] }>(`/api/temples?q=${encodeURIComponent(query)}`)
        .then((res) => {
          setTemples(res.temples);
          setError(null);
        })
        .catch((err: Error) => setError(err.message))
        .finally(() => setLoading(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, apiFetch]);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#4A121F] via-[#6B1D2F] to-[#8C2D19] text-[#FFFDF8]">
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(circle_at_top_right,#FBBF24,transparent_60%)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-20 relative">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FBBF24]/20 border border-[#FBBF24]/40 text-[#FDE68A] text-xs font-semibold tracking-wide mb-5">
              <Navigation className="w-3.5 h-3.5" />
              {t('heroBadge')}
            </span>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-bold leading-tight text-white">
              {t('heroTitle')}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#FDE68A]/90 leading-relaxed max-w-2xl">
              {t('heroSubtitle')}
            </p>

            {/* Search Bar */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3 max-w-2xl">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-[#8C5A2B] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('searchPlaceholder')}
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#FFFDF8] text-[#1F2937] placeholder-[#8C5A2B]/70 border border-[#E7D8BE] focus:outline-none focus:ring-2 focus:ring-[#FBBF24] shadow-lg text-sm sm:text-base"
                />
              </div>
              <a
                href="#temples-list"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-semibold shadow-lg transition shrink-0"
              >
                {t('exploreTemples')}
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Temple Directory */}
      <section id="temples-list" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#4A121F]">
              Registered Kerala Temples
            </h2>
            <p className="text-sm text-[#6E4726] mt-1">
              Select a temple to check your GPS distance and claim an active darshan token.
            </p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F7EFE0] text-[#6B1D2F] border border-[#E7D8BE]">
            {temples.length} Temples Active
          </span>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-72 rounded-2xl bg-[#F7EFE0] animate-pulse" />
            ))}
          </div>
        ) : temples.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-[#E7D8BE]">
            <p className="text-[#6E4726]">No temples match your search query.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {temples.map((temple) => {
              const remaining = Math.max(
                0,
                (temple.today_capacity ?? temple.daily_capacity) - (temple.today_booked ?? 0),
              );
              return (
                <div
                  key={temple.id}
                  className="bg-white rounded-2xl border border-[#E7D8BE] shadow-sm hover:shadow-md transition overflow-hidden flex flex-col"
                >
                  <div className="relative h-44 bg-[#4A121F]">
                    {temple.image_url && (
                      <img
                        src={temple.image_url}
                        alt={temple.temple_name}
                        className="w-full h-full object-cover opacity-85"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      {temple.is_demo && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FBBF24] text-[#4A121F]">
                          DEMO
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          temple.booking_enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-red-600 text-white'
                        }`}
                      >
                        {temple.booking_enabled ? 'Spot Booking Open' : 'Booking Paused'}
                      </span>
                    </div>
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <h3 className="font-display text-2xl font-bold leading-snug">
                        {lang === 'ml' && temple.temple_name_ml
                          ? temple.temple_name_ml
                          : temple.temple_name}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-white/90 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                        <span className="truncate">{temple.address}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#FFFDF8] p-3 rounded-xl border border-[#EFE2CA]">
                      <div>
                        <div className="text-[11px] text-[#6E4726]">Geofence</div>
                        <div className="text-sm font-bold text-[#4A121F]">
                          {temple.geofence_radius}m
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E4726]">Serving Now</div>
                        <div className="text-sm font-bold text-[#D97706]">
                          {temple.current_token ? `#${temple.current_token}` : 'Ready'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#6E4726]">Slots Left</div>
                        <div className="text-sm font-bold text-emerald-700">{remaining}</div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#6E4726]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                        {temple.opening_time} – {temple.closing_time}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#D97706]" />
                        Est. wait: {temple.estimated_wait_time ?? 0} min
                      </span>
                    </div>

                    <div className="flex gap-2.5">
                      <Link
                        to={`/temples/${temple.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white text-sm font-semibold transition"
                      >
                        <Compass className="w-4 h-4" />
                        Check GPS &amp; Book
                      </Link>
                      <Link
                        to={`/display/${temple.id}`}
                        className="px-3.5 py-2.5 rounded-xl border border-[#D4B98C] text-[#4A121F] hover:bg-[#F7EFE0] text-sm font-semibold transition"
                      >
                        Live Queue
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="bg-[#F7EFE0]/70 border-y border-[#E7D8BE] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl font-bold text-[#4A121F] text-center mb-8">
            {t('howItWorksTitle')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { icon: MapPin, title: t('step1Title'), desc: t('step1Desc') },
              { icon: QrCode, title: t('step2Title'), desc: t('step2Desc') },
              { icon: Clock, title: t('step3Title'), desc: t('step3Desc') },
            ].map((item) => (
              <div
                key={item.title}
                className="bg-white rounded-2xl p-6 border border-[#E7D8BE] shadow-sm"
              >
                <div className="w-11 h-11 rounded-xl bg-[#D97706]/15 text-[#D97706] flex items-center justify-center mb-4">
                  <item.icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-lg text-[#4A121F]">{item.title}</h3>
                <p className="text-sm text-[#6E4726] mt-2 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
