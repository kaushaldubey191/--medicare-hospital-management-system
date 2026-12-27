import { Lock, ShieldCheck, Stethoscope, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { User } from '../types';
import { Field, inputClass } from './ui';

const HERO_IMAGE = '/src/assets/images/hospital_atrium_hero_1798256590155.jpg';

interface LoginViewProps {
  needsSetup: boolean;
  onAuthenticated: (user: User, token: string) => void;
}

export function LoginView({ needsSetup, onAuthenticated }: LoginViewProps) {
  const [heroFailed, setHeroFailed] = useState(false);
  const [mode, setMode] = useState<'setup' | 'login'>(needsSetup ? 'setup' : 'login');

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // First-run setup form state
  const [adminName, setAdminName] = useState('Hospital Administrator');
  const [adminEmail, setAdminEmail] = useState('admin@medicare.local');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [createSampleStaff, setCreateSampleStaff] = useState(true);
  const [staffPassword, setStaffPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (adminPassword.length < 8) {
      setError('Administrator password must be at least 8 characters long.');
      return;
    }
    if (adminPassword !== confirmPassword) {
      setError('Administrator passwords do not match.');
      return;
    }
    if (staffPassword && staffPassword.length < 8) {
      setError('Staff password must be at least 8 characters long, or leave blank to match admin.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          adminName,
          adminEmail,
          adminPassword,
          createSampleStaff,
          staffPassword: staffPassword || undefined,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] lg:grid lg:grid-cols-12">
      {/* Left architectural showcase */}
      <div className="relative hidden overflow-hidden bg-[#0F2557] lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        {!heroFailed ? (
          <img
            src={HERO_IMAGE}
            alt="MediCare Hospital modern sunlit atrium"
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F2557] via-[#1E3A8A] to-[#1D4ED8]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F2557]/45 to-[#0F2557]/25" />

        <div className="relative z-10 flex items-center gap-3 p-10">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-[#1D4ED8] shadow-sm">
            <Stethoscope className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-white">MediCare</span>
        </div>

        <div className="relative z-10 max-w-xl p-10 text-white">
          <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight [text-wrap:balance]">
            Unified clinical operations for modern hospitals.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-blue-50/90">
            Coordinate patient records, physician schedules, billing ledgers, pharmacy stock, and diagnostic laboratory reports from one secure role-based workspace.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/20 pt-6">
            <div>
              <p className="font-display text-2xl font-semibold tabular-nums">6</p>
              <p className="mt-0.5 text-xs text-blue-100/85">Clinical Departments</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold tabular-nums">11</p>
              <p className="mt-0.5 text-xs text-blue-100/85">Normalized Tables</p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold tabular-nums">3</p>
              <p className="mt-0.5 text-xs text-blue-100/85">Access Roles</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right auth panel */}
      <div className="flex min-h-screen flex-col items-center justify-center px-6 py-10 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
              <Stethoscope className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-bold text-slate-900">MediCare</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            {needsSetup && (
              <div className="mb-6 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('setup');
                    setError('');
                  }}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    mode === 'setup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  First-Run Setup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Staff Sign In
                </button>
              </div>
            )}

            {mode === 'setup' && needsSetup ? (
              <form onSubmit={handleSetup} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900">Initialize Admin Access</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Set the administrator password to secure this MediCare workspace. Passwords are salted and hashed on the server.
                  </p>
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                <Field label="Administrator Name" required>
                  <input
                    className={inputClass}
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Administrator Email" required>
                  <input
                    type="email"
                    className={inputClass}
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    required
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Password" required>
                    <input
                      type="password"
                      className={inputClass}
                      placeholder="Min. 8 characters"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Confirm Password" required>
                    <input
                      type="password"
                      className={inputClass}
                      placeholder="Repeat password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </Field>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={createSampleStaff}
                    onChange={(e) => setCreateSampleStaff(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                  />
                  <span>
                    Also create Doctor (<span className="font-mono">doctor@medicare.local</span>) and Receptionist (<span className="font-mono">reception@medicare.local</span>) logins to explore role permissions.
                  </span>
                </label>

                {createSampleStaff && (
                  <Field label="Optional Staff Password (defaults to Admin password)">
                    <input
                      type="password"
                      className={inputClass}
                      placeholder="Leave blank to match admin password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                    />
                  </Field>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {busy ? 'Creating Account...' : 'Complete Setup & Enter Dashboard'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900">Sign In to MediCare</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Use your hospital staff credentials to access your role dashboard.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[
                    { label: 'Admin', email: 'admin@medicare.local', icon: ShieldCheck },
                    { label: 'Doctor', email: 'doctor@medicare.local', icon: Stethoscope },
                    { label: 'Reception', email: 'reception@medicare.local', icon: UserRound },
                  ].map((item) => {
                    const Icon = item.icon;
                    const selected = email === item.email;
                    return (
                      <button
                        key={item.email}
                        type="button"
                        onClick={() => setEmail(item.email)}
                        className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                    {error}
                  </div>
                )}

                <Field label="Email Address" required>
                  <input
                    type="email"
                    className={inputClass}
                    placeholder="name@medicare.local"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Password" required>
                  <input
                    type="password"
                    className={inputClass}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {busy ? 'Signing In...' : 'Sign In'}
                </button>
              </form>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            MediCare Hospital Management System · Role-Based Clinical Operations
          </p>
        </div>
      </div>
    </div>
  );
}
