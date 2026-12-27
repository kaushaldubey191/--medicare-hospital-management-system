import type { ChartConfiguration } from 'chart.js';
import { ArrowRight, CalendarDays, DollarSign, Stethoscope, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api';
import type { DashboardSummary, UserRole } from '../types';
import { ChartCanvas } from './ChartCanvas';
import { EmptyState, StatusText } from './ui';

export type NavSection =
  | 'dashboard'
  | 'patients'
  | 'doctors'
  | 'departments'
  | 'appointments'
  | 'billing'
  | 'pharmacy'
  | 'laboratory'
  | 'reports';

export function DashboardView({
  role,
  onNavigate,
}: {
  role: UserRole;
  onNavigate: (section: NavSection) => void;
}) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardSummary>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const revenueChartConfig = useMemo<ChartConfiguration<'bar'>>(() => {
    const labels = data?.monthlyRevenue.map((m) => m.label) ?? [];
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Billed',
            data: data?.monthlyRevenue.map((m) => m.revenue) ?? [],
            backgroundColor: '#BFDBFE',
            borderRadius: 6,
            maxBarThickness: 28,
          },
          {
            label: 'Collected',
            data: data?.monthlyRevenue.map((m) => m.collected) ?? [],
            backgroundColor: '#1D4ED8',
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, color: '#475569' },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw))}`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#64748B', font: { size: 12 } } },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#E2E8F0' },
            ticks: {
              color: '#64748B',
              callback: (v) => `$${v}`,
            },
          },
        },
      },
    };
  }, [data]);

  const statusChartConfig = useMemo<ChartConfiguration<'doughnut'>>(() => {
    const map = data?.appointmentsByStatus;
    return {
      type: 'doughnut',
      data: {
        labels: ['Pending', 'Approved', 'Completed', 'Cancelled'],
        datasets: [
          {
            data: [
              map?.Pending ?? 0,
              map?.Approved ?? 0,
              map?.Completed ?? 0,
              map?.Cancelled ?? 0,
            ],
            backgroundColor: ['#D97706', '#2563EB', '#16A34A', '#DC2626'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, color: '#475569' },
          },
        },
      },
    };
  }, [data]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <EmptyState
        title="Dashboard unavailable"
        description={error || 'No dashboard metrics were returned by the server.'}
      />
    );
  }

  const kpis = [
    {
      label: 'Total Patients',
      value: data.totalPatients.toLocaleString(),
      sub: `${data.recentPatients.length} recent registrations`,
      icon: Users,
      section: 'patients' as NavSection,
    },
    {
      label: 'Total Doctors',
      value: data.totalDoctors.toLocaleString(),
      sub: `${data.departmentStats.length} active departments`,
      icon: Stethoscope,
      section: 'doctors' as NavSection,
    },
    {
      label: role === 'doctor' ? 'My Appointments' : 'Total Appointments',
      value: data.totalAppointments.toLocaleString(),
      sub: `${data.pendingAppointments} pending approval`,
      icon: CalendarDays,
      section: 'appointments' as NavSection,
    },
    {
      label: 'Total Revenue',
      value: formatCurrency(data.totalRevenue),
      sub: `${formatCurrency(data.unpaidBillsAmount)} outstanding`,
      icon: DollarSign,
      section: (role === 'doctor' ? 'reports' : 'billing') as NavSection,
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.section)}
              className="group rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <Icon className="h-4 w-4 text-blue-700" />
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {kpi.value}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 group-hover:text-blue-700">{kpi.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Monthly Revenue
              </h2>
              <p className="text-xs text-slate-500">Billed charges versus collected payments</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 whitespace-nowrap hover:underline"
            >
              Full reports
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <ChartCanvas config={revenueChartConfig} className="h-64 w-full" />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Appointment Status
            </h2>
            <p className="text-xs text-slate-500">Distribution across workflow states</p>
          </div>
          <ChartCanvas config={statusChartConfig} className="h-64 w-full" />
        </div>
      </div>

      {/* Tables row */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Today&apos;s Appointments
              </h2>
              <p className="text-xs text-slate-500">
                {data.todayAppointments.length} scheduled visit
                {data.todayAppointments.length === 1 ? '' : 's'} today
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="text-xs font-medium text-blue-700 whitespace-nowrap hover:underline"
            >
              Manage schedule
            </button>
          </div>
          {data.todayAppointments.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No appointments scheduled today"
                description="Book a new consultation to populate today's clinical queue."
                actionLabel={role !== 'doctor' ? 'Book Appointment' : undefined}
                onAction={role !== 'doctor' ? () => onNavigate('appointments') : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Time</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Physician</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.todayAppointments.map((apt) => (
                    <tr key={apt.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {apt.appointmentTime}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{apt.patientName}</p>
                        <p className="text-xs text-slate-500">{apt.reason}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{apt.doctorName}</td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {apt.departmentName}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusText status={apt.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Registrations
              </h2>
              <p className="text-xs text-slate-500">Latest patients added</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('patients')}
              className="text-xs font-medium text-blue-700 whitespace-nowrap hover:underline"
            >
              View all
            </button>
          </div>
          <ul className="divide-y divide-slate-100">
            {data.recentPatients.map((patient) => (
              <li key={patient.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{patient.fullName}</p>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono tabular-nums">{patient.patientCode}</span> ·{' '}
                    {patient.bloodGroup} · {patient.age} yrs
                  </p>
                </div>
                <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                  {formatDate(patient.registeredAt)}
                </span>
              </li>
            ))}
          </ul>
          {data.lowStockCount > 0 && (
            <div className="border-t border-slate-200 bg-amber-50/60 px-5 py-3">
              <button
                type="button"
                onClick={() => onNavigate('pharmacy')}
                className="flex w-full items-center justify-between text-xs font-medium text-amber-800 hover:underline"
              >
                <span>
                  {data.lowStockCount} pharmacy item{data.lowStockCount === 1 ? '' : 's'} below
                  reorder level
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
