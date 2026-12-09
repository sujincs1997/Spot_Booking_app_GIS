import { KeyRound, Phone, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { User } from '../types';

export function LoginPage() {
  const { apiFetch, setAuth } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  const [mode, setMode] = useState<'otp' | 'register' | 'staff'>('otp');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await apiFetch<{ mobile_number: string; demo_otp?: string }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({
              full_name: fullName,
              mobile_number: mobile,
            }),
          },
        );
        setMobile(res.mobile_number);
        setOtpSent(true);
        setDemoOtpHint(res.demo_otp ?? null);
      } else {
        const res = await apiFetch<{ mobile_number: string; demo_otp?: string }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ mobile_number: mobile }),
          },
        );
        setMobile(res.mobile_number);
        setOtpSent(true);
        setDemoOtpHint(res.demo_otp ?? null);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: mobile, otp }),
      });
      setAuth(res.token, res.user);
      navigate(redirectTo);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile_number: mobile, password }),
      });
      setAuth(res.token, res.user);
      if (res.user.role === 'admin') navigate('/admin');
      else if (res.user.role === 'operator') navigate('/operator');
      else navigate(redirectTo);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role: 'devotee' | 'admin' | 'operator') => {
    setError(null);
    setOtpSent(false);
    setDemoOtpHint(null);
    if (role === 'devotee') {
      setMode('otp');
      setMobile('+919876543210');
    } else if (role === 'admin') {
      setMode('staff');
      setMobile('+919876500001');
      setPassword('Demo@1234');
    } else {
      setMode('staff');
      setMobile('+919876500002');
      setPassword('Demo@1234');
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl border border-[#E7D8BE] shadow-md overflow-hidden">
        <div className="bg-[#6B1D2F] text-white px-6 py-5">
          <h1 className="font-display text-2xl font-bold">Sign In to KshetraSeva</h1>
          <p className="text-xs text-[#FDE68A] mt-1">
            Mobile OTP authentication for Devotees, and role-secured login for Admin &amp; Operators.
          </p>
        </div>

        <div className="p-6">
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-[#F7EFE0] p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setOtpSent(false);
                setError(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
                mode === 'otp' ? 'bg-white text-[#6B1D2F] shadow-sm' : 'text-[#6E4726]'
              }`}
            >
              Devotee OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setOtpSent(false);
                setError(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
                mode === 'register' ? 'bg-white text-[#6B1D2F] shadow-sm' : 'text-[#6E4726]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('staff');
                setOtpSent(false);
                setError(null);
              }}
              className={`py-2 px-2 rounded-lg text-xs font-semibold transition ${
                mode === 'staff' ? 'bg-white text-[#6B1D2F] shadow-sm' : 'text-[#6E4726]'
              }`}
            >
              Admin / Operator
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {mode === 'staff' ? (
            <form onSubmit={handleStaffLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A121F] mb-1">
                  Staff Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#8C5A2B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+919876500001"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4B98C] text-sm focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A121F] mb-1">Password</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#8C5A2B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4B98C] text-sm focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#6B1D2F] hover:bg-[#4A121F] text-white font-semibold text-sm transition disabled:opacity-60"
              >
                {loading ? 'Signing in...' : 'Sign In as Staff'}
              </button>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#4A121F] mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserPlus className="w-4 h-4 text-[#8C5A2B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Lakshmi Nair"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4B98C] text-sm focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#4A121F] mb-1">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#8C5A2B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit mobile or +91..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#D4B98C] text-sm focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-semibold text-sm transition disabled:opacity-60"
              >
                {loading
                  ? 'Sending OTP...'
                  : mode === 'register'
                    ? 'Register & Send OTP'
                    : 'Send Login OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              {demoOtpHint && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs">
                  <strong>Demo SMS OTP:</strong>{' '}
                  <span className="font-mono font-bold text-sm">{demoOtpHint}</span> (displayed only
                  when <code className="bg-amber-100 px-1 rounded">ALLOW_DEMO_OTP=true</code>)
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#4A121F] mb-1">
                  Enter 6-digit OTP sent to {mobile}
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full px-4 py-3 rounded-xl border border-[#D4B98C] text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-[#D97706]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm transition disabled:opacity-60"
              >
                {loading ? 'Verifying...' : 'Verify OTP & Continue'}
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full text-xs text-[#6B1D2F] font-semibold hover:underline"
              >
                Change mobile number
              </button>
            </form>
          )}

          {/* Demo Accounts Quick-Fill */}
          <div className="mt-6 pt-5 border-t border-[#E7D8BE]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E4726] mb-2.5">
              <ShieldCheck className="w-4 h-4 text-[#D97706]" />
              Demo Accounts (Testing Only)
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('devotee')}
                className="px-2.5 py-2 rounded-lg border border-[#E7D8BE] bg-[#FFFDF8] hover:bg-[#F7EFE0] text-[11px] font-semibold text-[#4A121F]"
              >
                Demo Devotee
              </button>
              <button
                type="button"
                onClick={() => fillDemo('operator')}
                className="px-2.5 py-2 rounded-lg border border-[#E7D8BE] bg-[#FFFDF8] hover:bg-[#F7EFE0] text-[11px] font-semibold text-[#4A121F]"
              >
                Demo Operator
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="px-2.5 py-2 rounded-lg border border-[#E7D8BE] bg-[#FFFDF8] hover:bg-[#F7EFE0] text-[11px] font-semibold text-[#4A121F]"
              >
                Demo Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
