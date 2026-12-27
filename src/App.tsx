import {
  BarChart3,
  Building2,
  CalendarDays,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  ReceiptText,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { AppointmentsView } from './components/AppointmentsView';
import { BillingView } from './components/BillingView';
import { DashboardView, type NavSection } from './components/DashboardView';
import { DepartmentsView } from './components/DepartmentsView';
import { DoctorsView } from './components/DoctorsView';
import { LaboratoryView } from './components/LaboratoryView';
import { LoginView } from './components/LoginView';
import { PatientsView } from './components/PatientsView';
import { PharmacyView } from './components/PharmacyView';
import { ReportsView } from './components/ReportsView';
import { Avatar, ToastBanner } from './components/ui';
import { apiFetch, setAuthToken } from './lib/api';
import type { User, UserRole } from './types';

interface NavItem {
  id: NavSection;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Daily clinical overview and key hospital metrics',
    icon: LayoutDashboard,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'patients',
    label: 'Patients',
    description: 'Patient registrations, IDs, and medical histories',
    icon: Users,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'doctors',
    label: 'Doctors',
    description: 'Physician roster, specialties, and availability',
    icon: Stethoscope,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'departments',
    label: 'Departments',
    description: 'Clinical units, wings, and department heads',
    icon: Building2,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'appointments',
    label: 'Appointments',
    description: 'Consultation scheduling and approval workflow',
    icon: CalendarDays,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'billing',
    label: 'Billing',
    description: 'Itemized patient invoices, payments, and receipts',
    icon: ReceiptText,
    roles: ['admin', 'receptionist'],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy',
    description: 'Medicine catalog, stock quantities, and expiry alerts',
    icon: Pill,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'laboratory',
    label: 'Laboratory',
    description: 'Diagnostic tests, patient orders, and uploaded reports',
    icon: FlaskConical,
    roles: ['admin', 'doctor', 'receptionist'],
  },
  {
    id: 'reports',
    label: 'Reports',
    description: 'Financial analytics, workload summaries, and exports',
    icon: BarChart3,
    roles: ['admin', 'doctor', 'receptionist'],
  },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const notify = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    apiFetch<{ needsSetup: boolean }>('/api/auth/status')
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => setNeedsSetup(false))
      .finally(() => setAuthReady(true));
  }, []);

  const handleAuthenticated = (authedUser: User, token: string) => {
    setAuthToken(token);
    setUser(authedUser);
    setNeedsSetup(false);
    setActiveSection('dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // proceed to clear client session regardless
    }
    setAuthToken(null);
    setUser(null);
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA]">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Stethoscope className="h-5 w-5 text-[#1D4ED8]" />
          <span>Loading MediCare HMS...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView needsSetup={needsSetup} onAuthenticated={handleAuthenticated} />;
  }

  const allowedNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentNav = allowedNav.find((item) => item.id === activeSection) ?? allowedNav[0];

  const handleNavigate = (section: NavSection) => {
    if (allowedNav.some((item) => item.id === section)) {
      setActiveSection(section);
      setMobileMenuOpen(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
            <Stethoscope className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            MediCare
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {allowedNav.map((item) => {
          const Icon = item.icon;
          const active = currentNav.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-blue-50 text-[#1D4ED8]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.fullName} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">{user.fullName}</p>
            <p className="truncate text-xs capitalize text-slate-500">{user.role}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-red-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] lg:flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-60">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-semibold text-slate-900">
                {currentNav.label}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">
                {currentNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden text-xs font-medium capitalize text-slate-500 sm:inline whitespace-nowrap">
              {user.role} Workspace
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50 lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1360px]">
            {currentNav.id === 'dashboard' && (
              <DashboardView role={user.role} onNavigate={handleNavigate} />
            )}
            {currentNav.id === 'patients' && (
              <PatientsView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'doctors' && (
              <DoctorsView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'departments' && (
              <DepartmentsView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'appointments' && (
              <AppointmentsView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'billing' && (
              <BillingView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'pharmacy' && (
              <PharmacyView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'laboratory' && (
              <LaboratoryView role={user.role} notify={notify} />
            )}
            {currentNav.id === 'reports' && (
              <ReportsView role={user.role} currentUserId={user.id} notify={notify} />
            )}
          </div>
        </main>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
