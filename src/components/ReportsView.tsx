import type { ChartConfiguration } from 'chart.js';
import { Database, Download, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  apiFetch,
  downloadAuthenticatedFile,
  exportCsv,
  formatCurrency,
  formatDate,
} from '../lib/api';
import type { Doctor, ReportSummary, User, UserRole } from '../types';
import { ChartCanvas } from './ChartCanvas';
import { EmptyState, Field, inputClass, Modal, StatusText } from './ui';

export function ReportsView({
  role,
  currentUserId,
  notify,
}: {
  role: UserRole;
  currentUserId: number;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [data, setData] = useState<ReportSummary | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);

  const [userOpen, setUserOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'receptionist' as UserRole,
    phone: '',
    doctorId: '' as string,
  });

  const isAdmin = role === 'admin';

  const loadData = async () => {
    setLoading(true);
    try {
      const reportRes = await apiFetch<ReportSummary>(`/api/reports?period=${period}`);
      setData(reportRes);
      if (isAdmin) {
        const [uRes, dRes] = await Promise.all([
          apiFetch<{ users: User[] }>('/api/users'),
          apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        ]);
        setUsers(uRes.users);
        setDoctors(dRes.doctors);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [period]);

  const revenueConfig = useMemo<ChartConfiguration<'line'>>(() => {
    return {
      type: 'line',
      data: {
        labels: data?.revenueTrend.map((r) => r.label) ?? [],
        datasets: [
          {
            label: 'Billed',
            data: data?.revenueTrend.map((r) => r.billed) ?? [],
            borderColor: '#93C5FD',
            backgroundColor: 'rgba(147, 197, 253, 0.16)',
            fill: true,
            tension: 0.3,
          },
          {
            label: 'Collected',
            data: data?.revenueTrend.map((r) => r.collected) ?? [],
            borderColor: '#1D4ED8',
            backgroundColor: 'rgba(29, 78, 216, 0.1)',
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw))}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, grid: { color: '#E2E8F0' } },
        },
      },
    };
  }, [data]);

  const appointmentConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    return {
      type: 'bar',
      data: {
        labels: data?.appointmentTrend.map((r) => r.label) ?? [],
        datasets: [
          {
            label: 'Completed',
            data: data?.appointmentTrend.map((r) => r.completed) ?? [],
            backgroundColor: '#16A34A',
            borderRadius: 4,
          },
          {
            label: 'Pending / Approved',
            data: data?.appointmentTrend.map((r) => r.pending) ?? [],
            backgroundColor: '#2563EB',
            borderRadius: 4,
          },
          {
            label: 'Cancelled',
            data: data?.appointmentTrend.map((r) => r.cancelled) ?? [],
            backgroundColor: '#DC2626',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, grid: { color: '#E2E8F0' } },
        },
      },
    };
  }, [data]);

  const handleExportRevenueCsv = () => {
    if (!data) return;
    exportCsv(
      `medicare-revenue-${period}.csv`,
      ['Period', 'Billed ($)', 'Collected ($)'],
      data.revenueTrend.map((r) => [r.label, r.billed, r.collected])
    );
    notify('success', 'Revenue CSV exported.');
  };

  const handleExportDoctorsCsv = () => {
    if (!data) return;
    exportCsv(
      'medicare-doctor-workload.csv',
      ['Doctor', 'Department', 'Total Appointments', 'Completed', 'Status'],
      data.doctorWorkload.map((d) => [
        d.fullName,
        d.departmentName,
        d.totalAppointments,
        d.completedAppointments,
        d.availabilityStatus,
      ])
    );
    notify('success', 'Doctor report CSV exported.');
  };

  const handleDownloadSql = async () => {
    try {
      await downloadAuthenticatedFile('/api/schema-sql', 'database.sql');
      notify('success', 'Downloaded MySQL schema (database.sql).');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          fullName: userForm.fullName,
          email: userForm.email,
          password: userForm.password,
          role: userForm.role,
          phone: userForm.phone,
          doctorId: userForm.role === 'doctor' && userForm.doctorId ? Number(userForm.doctorId) : null,
        }),
      });
      notify('success', `Created ${userForm.role} account for ${userForm.fullName}.`);
      setUserOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to create staff account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (u: User) => {
    try {
      await apiFetch(`/api/users/${u.id}`, { method: 'DELETE' });
      notify('success', `Removed account ${u.email}.`);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to delete account.');
    }
  };

  if (loading || !data) {
    return (
      <div className="space-y-5">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPeriod('monthly')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              period === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Monthly View
          </button>
          <button
            type="button"
            onClick={() => setPeriod('yearly')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              period === 'yearly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Yearly View
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportRevenueCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Revenue CSV
          </button>
          <button
            type="button"
            onClick={handleExportDoctorsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Doctors CSV
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF]"
            >
              <Database className="h-3.5 w-3.5" />
              Download database.sql
            </button>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Revenue Billed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(data.totals.revenueBilled)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Revenue Collected</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatCurrency(data.totals.revenueCollected)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {formatCurrency(data.totals.outstandingBalance)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Pharmacy Inventory Value</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {formatCurrency(data.totals.inventoryValue)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-slate-900">
            Revenue Trend ({period === 'monthly' ? 'Last 6 Months' : 'Yearly'})
          </h2>
          <p className="mb-4 text-xs text-slate-500">Comparison of billed invoices and receipts</p>
          <ChartCanvas config={revenueConfig} className="h-64 w-full" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-1 font-display text-base font-semibold text-slate-900">
            Appointment Report ({period === 'monthly' ? 'Last 6 Months' : 'Yearly'})
          </h2>
          <p className="mb-4 text-xs text-slate-500">Visit completion and cancellation volume</p>
          <ChartCanvas config={appointmentConfig} className="h-64 w-full" />
        </div>
      </div>

      {/* Doctor & Patient Reports */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Doctor Workload</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Physician</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 text-right">Total Visits</th>
                  <th className="px-4 py-3 text-right">Completed</th>
                  <th className="px-5 py-3 text-right">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.doctorWorkload.map((d) => (
                  <tr key={d.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{d.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{d.departmentName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {d.totalAppointments}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                      {d.completedAppointments}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <StatusText status={d.availabilityStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Patient Blood Groups
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Across {data.totals.patients} registered patients
          </p>
          <ul className="space-y-3">
            {data.bloodGroupDistribution.map((item) => {
              const pct =
                data.totals.patients > 0
                  ? Math.round((item.count / data.totals.patients) * 100)
                  : 0;
              return (
                <li key={item.bloodGroup}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">
                      {item.bloodGroup}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Pharmacy Alerts */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Pharmacy Stock Alert Report
          </h2>
        </div>
        {data.pharmacyAlerts.length === 0 ? (
          <div className="p-5 text-sm text-slate-500">All medicines are above reorder thresholds.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Reorder At</th>
                  <th className="px-5 py-3 text-right">Expiry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.pharmacyAlerts.map((m) => (
                  <tr key={m.id}>
                    <td className="px-5 py-3 font-mono text-xs text-blue-700">{m.sku}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.name}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-700">
                      {m.stockQuantity}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                      {m.reorderLevel}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-600 tabular-nums">
                      {formatDate(m.expiryDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Accounts Management (Admin only) */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Staff Accounts &amp; Role Access
              </h2>
              <p className="text-xs text-slate-500">
                Create or revoke Admin, Doctor, and Receptionist logins
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserForm({
                  fullName: '',
                  email: '',
                  password: '',
                  role: 'receptionist',
                  phone: '',
                  doctorId: '',
                });
                setUserOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Staff User
            </button>
          </div>
          {users.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No staff accounts" description="Create accounts for doctors and receptionists." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3 font-medium text-slate-900">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 capitalize text-slate-700">{u.role}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                        {u.phone || '—'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {u.id !== currentUserId && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            title="Delete staff account"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={userOpen}
        title="Add Staff Login Account"
        onClose={() => setUserOpen(false)}
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <input
                className={inputClass}
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                required
              />
            </Field>
            <Field label="Role" required>
              <select
                className={inputClass}
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
              >
                <option value="admin">Admin</option>
                <option value="doctor">Doctor</option>
                <option value="receptionist">Receptionist</option>
              </select>
            </Field>
            <Field label="Email Address" required>
              <input
                type="email"
                className={inputClass}
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                required
              />
            </Field>
            <Field label="Password (min. 8 chars)" required>
              <input
                type="password"
                minLength={8}
                className={inputClass}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                required
              />
            </Field>
            <Field label="Phone">
              <input
                className={inputClass}
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
              />
            </Field>
            {userForm.role === 'doctor' && (
              <Field label="Link Doctor Profile">
                <select
                  className={inputClass}
                  value={userForm.doctorId}
                  onChange={(e) => setUserForm({ ...userForm, doctorId: e.target.value })}
                >
                  <option value="">All appointments (unlinked)</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setUserOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
