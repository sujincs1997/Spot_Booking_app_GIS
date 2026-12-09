import { Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function Footer() {
  const { t } = useApp();

  return (
    <footer className="mt-16 border-t border-[#E7D8BE] bg-[#F7EFE0]/70 text-[#4A121F]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="font-display text-lg font-bold">{t('brandName')}</div>
          <p className="text-xs text-[#6E4726] max-w-xl mt-1">
            {t('demoNotice')}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#6E4726] bg-white/80 px-3 py-2 rounded-xl border border-[#E7D8BE]">
          <Shield className="w-4 h-4 text-[#D97706] shrink-0" />
          <span>
            Privacy: Minimal GPS coordinates are verified server-side and anonymized after retention window.
          </span>
        </div>
      </div>
    </footer>
  );
}
