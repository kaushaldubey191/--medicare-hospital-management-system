import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatDate } from '../lib/api';
import type {
  Appointment,
  AppointmentStatus,
  Department,
  Doctor,
  Patient,
  UserRole,
} from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

const STATUSES: AppointmentStatus[] = ['Pending', 'Approved', 'Completed', 'Cancelled'];

export function AppointmentsView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patientId: 0,
    doctorId: 0,
    departmentId: 0,
    appointmentDate: new Date().toISOString().slice(0, 10),
    appointmentTime: '10:00',
    reason: '',
    notes: '',
    status: 'Pending' as AppointmentStatus,
  });

  const [deleting, setDeleting] = useState<Appointment | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const canBook = role === 'admin' || role === 'receptionist';

  const loadData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);

      const [aptRes, patRes, docRes, depRes] = await Promise.all([
        apiFetch<{ appointments: Appointment[] }>(`/api/appointments?${qs.toString()}`),
        apiFetch<{ patients: Patient[] }>('/api/patients'),
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        apiFetch<{ departments: Department[] }>('/api/departments'),
      ]);
      setAppointments(aptRes.appointments);
      setPatients(patRes.patients);
      setDoctors(docRes.doctors);
      setDepartments(depRes.departments);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(loadData, 160);
    return () => window.clearTimeout(t);
  }, [search, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    const defaultDoc = doctors[0];
    setForm({
      patientId: patients[0]?.id ?? 0,
      doctorId: defaultDoc?.id ?? 0,
      departmentId: defaultDoc?.departmentId ?? departments[0]?.id ?? 0,
      appointmentDate: new Date().toISOString().slice(0, 10),
      appointmentTime: '10:00',
      reason: '',
      notes: '',
      status: 'Pending',
    });
    setFormOpen(true);
  };

  const openEdit = (apt: Appointment) => {
    setEditing(apt);
    setForm({
      patientId: apt.patientId,
      doctorId: apt.doctorId,
      departmentId: apt.departmentId,
      appointmentDate: apt.appointmentDate,
      appointmentTime: apt.appointmentTime,
      reason: apt.reason,
      notes: apt.notes,
      status: apt.status,
    });
    setFormOpen(true);
  };

  const handleDoctorChange = (doctorId: number) => {
    const doc = doctors.find((d) => d.id === doctorId);
    setForm((prev) => ({
      ...prev,
      doctorId,
      departmentId: doc ? doc.departmentId : prev.departmentId,
    }));
  };

  const handleQuickStatus = async (apt: Appointment, nextStatus: AppointmentStatus) => {
    try {
      const payload =
        role === 'doctor'
          ? { status: nextStatus, notes: apt.notes }
          : {
              patientId: apt.patientId,
              doctorId: apt.doctorId,
              departmentId: apt.departmentId,
              appointmentDate: apt.appointmentDate,
              appointmentTime: apt.appointmentTime,
              reason: apt.reason,
              notes: apt.notes,
              status: nextStatus,
            };
      await apiFetch(`/api/appointments/${apt.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      notify('success', `Appointment ${apt.appointmentCode} marked ${nextStatus}.`);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        editing && role === 'doctor'
          ? { status: form.status, notes: form.notes }
          : {
              ...form,
              patientId: Number(form.patientId),
              doctorId: Number(form.doctorId),
              departmentId: Number(form.departmentId),
            };
      if (editing) {
        await apiFetch(`/api/appointments/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', 'Appointment updated.');
      } else {
        await apiFetch('/api/appointments', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Appointment booked successfully.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to save appointment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/appointments/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Removed appointment ${deleting.appointmentCode}.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to delete appointment.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search patient, doctor, ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {['', ...STATUSES].map((st) => (
              <button
                key={st || 'all'}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st || 'All'}
              </button>
            ))}
          </div>
        </div>

        {canBook && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Book Appointment
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : appointments.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No appointments found"
              description="Adjust your status filter or schedule a new patient consultation."
              actionLabel={canBook ? 'Book Appointment' : undefined}
              onAction={canBook ? openCreate : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Doctor &amp; Department</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {appointments.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700 whitespace-nowrap">
                      {apt.appointmentCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 whitespace-nowrap">
                        {apt.patientName}
                      </p>
                      <p className="font-mono text-xs text-slate-500">{apt.patientCode}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800 whitespace-nowrap">{apt.doctorName}</p>
                      <p className="text-xs text-slate-500">{apt.departmentName}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDate(apt.appointmentDate)} · {apt.appointmentTime}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                      {apt.reason}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={apt.status} />
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <select
                          aria-label={`Update status for ${apt.appointmentCode}`}
                          value={apt.status}
                          onChange={(e) =>
                            handleQuickStatus(apt, e.target.value as AppointmentStatus)
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => openEdit(apt)}
                          title="Edit appointment"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {canBook && (
                          <button
                            type="button"
                            onClick={() => setDeleting(apt)}
                            title="Delete appointment"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editing ? `Edit Appointment · ${editing.appointmentCode}` : 'Book Appointment'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {(!editing || canBook) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Patient" required>
                <select
                  className={inputClass}
                  value={form.patientId}
                  onChange={(e) => setForm({ ...form, patientId: Number(e.target.value) })}
                  required
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.patientCode})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Doctor" required>
                <select
                  className={inputClass}
                  value={form.doctorId}
                  onChange={(e) => handleDoctorChange(Number(e.target.value))}
                  required
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} — {d.departmentName}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Department" required>
                <select
                  className={inputClass}
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: Number(e.target.value) })}
                  required
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Status" required>
                <select
                  className={inputClass}
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as AppointmentStatus })
                  }
                >
                  {STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Appointment Date" required>
                <input
                  type="date"
                  className={inputClass}
                  value={form.appointmentDate}
                  onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                  required
                />
              </Field>
              <Field label="Appointment Time" required>
                <input
                  type="time"
                  className={inputClass}
                  value={form.appointmentTime}
                  onChange={(e) => setForm({ ...form, appointmentTime: e.target.value })}
                  required
                />
              </Field>
            </div>
          )}

          {editing && role === 'doctor' && (
            <Field label="Appointment Status" required>
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AppointmentStatus })}
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {(!editing || canBook) && (
            <Field label="Reason for Visit" required>
              <input
                className={inputClass}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="e.g. Cardiology follow-up"
                required
              />
            </Field>
          )}

          <Field label="Clinical Notes">
            <textarea
              rows={3}
              className={inputClass}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Appointment' : 'Book Appointment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Appointment"
        message={`Cancel and delete appointment ${deleting?.appointmentCode ?? ''}?`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
