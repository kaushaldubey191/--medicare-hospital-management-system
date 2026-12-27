import { Mail, Pencil, Phone, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatCurrency } from '../lib/api';
import type { Department, Doctor, DoctorAvailability, UserRole } from '../types';
import { Avatar, ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

const AVAILABILITIES: DoctorAvailability[] = ['Available', 'In Consultation', 'On Leave'];

export function DoctorsView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    departmentId: 1,
    specialization: '',
    qualification: '',
    experienceYears: 5,
    consultationFee: 150,
    phone: '',
    email: '',
    availabilityStatus: 'Available' as DoctorAvailability,
    scheduleSummary: 'Mon - Fri, 09:00 - 17:00',
  });

  const [deleting, setDeleting] = useState<Doctor | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isAdmin = role === 'admin';

  const loadData = async () => {
    setLoading(true);
    try {
      const [docRes, deptRes] = await Promise.all([
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        apiFetch<{ departments: Department[] }>('/api/departments'),
      ]);
      setDoctors(docRes.doctors);
      setDepartments(deptRes.departments);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load doctors.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = doctors.filter((d) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !d.fullName.toLowerCase().includes(q) &&
      !d.specialization.toLowerCase().includes(q) &&
      !(d.departmentName ?? '').toLowerCase().includes(q)
    ) {
      return false;
    }
    if (deptFilter && String(d.departmentId) !== deptFilter) return false;
    if (statusFilter && d.availabilityStatus !== statusFilter) return false;
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      departmentId: departments[0]?.id ?? 1,
      specialization: '',
      qualification: '',
      experienceYears: 5,
      consultationFee: 150,
      phone: '',
      email: '',
      availabilityStatus: 'Available',
      scheduleSummary: 'Mon - Fri, 09:00 - 17:00',
    });
    setFormOpen(true);
  };

  const openEdit = (d: Doctor) => {
    setEditing(d);
    setForm({
      fullName: d.fullName,
      departmentId: d.departmentId,
      specialization: d.specialization,
      qualification: d.qualification,
      experienceYears: d.experienceYears,
      consultationFee: d.consultationFee,
      phone: d.phone,
      email: d.email,
      availabilityStatus: d.availabilityStatus,
      scheduleSummary: d.scheduleSummary,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        departmentId: Number(form.departmentId),
        experienceYears: Number(form.experienceYears),
        consultationFee: Number(form.consultationFee),
      };
      if (editing) {
        await apiFetch(`/api/doctors/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', `Updated profile for ${form.fullName}.`);
      } else {
        await apiFetch('/api/doctors', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', `Added ${form.fullName} to the medical roster.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to save doctor.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/doctors/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Removed ${deleting.fullName}.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to delete doctor.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search physician or specialty..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by availability"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All statuses</option>
            {AVAILABILITIES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Add Doctor
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No physicians found"
          description="Adjust your filters or add a new doctor profile."
          actionLabel={isAdmin ? 'Add Doctor' : undefined}
          onAction={isAdmin ? openCreate : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((doc) => (
            <article
              key={doc.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-200"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar src={doc.avatarUrl} name={doc.fullName} size="lg" />
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold text-slate-900">
                      {doc.fullName}
                    </h3>
                    <p className="truncate text-xs font-medium text-blue-700">
                      {doc.specialization}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {doc.departmentName} · <span className="tabular-nums">{doc.experienceYears} yrs</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <p className="font-medium text-slate-800">{doc.qualification}</p>
                <p>{doc.scheduleSummary}</p>
                <p className="flex items-center gap-1.5 tabular-nums">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {doc.phone}
                </p>
                <p className="flex items-center gap-1.5 truncate">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {doc.email}
                </p>
              </div>

              <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 mt-4">
                <div className="flex items-center gap-3">
                  <StatusText status={doc.availabilityStatus} />
                  <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
                    {formatCurrency(doc.consultationFee)}
                  </span>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(doc)}
                      title="Edit doctor"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(doc)}
                      title="Delete doctor"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? `Edit Profile · ${editing.fullName}` : 'Add Physician'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <input
                className={inputClass}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Dr. Full Name"
                required
              />
            </Field>
            <Field label="Department" required>
              <select
                className={inputClass}
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: Number(e.target.value) })}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Specialization" required>
              <input
                className={inputClass}
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                required
              />
            </Field>
            <Field label="Qualification" required>
              <input
                className={inputClass}
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                placeholder="MD, MS, Fellowship"
                required
              />
            </Field>
            <Field label="Experience (Years)" required>
              <input
                type="number"
                min={0}
                max={70}
                className={inputClass}
                value={form.experienceYears}
                onChange={(e) => setForm({ ...form, experienceYears: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Consultation Fee ($)" required>
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                value={form.consultationFee}
                onChange={(e) => setForm({ ...form, consultationFee: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Phone Number" required>
              <input
                className={inputClass}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </Field>
            <Field label="Email Address" required>
              <input
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </Field>
            <Field label="Availability Status" required>
              <select
                className={inputClass}
                value={form.availabilityStatus}
                onChange={(e) =>
                  setForm({ ...form, availabilityStatus: e.target.value as DoctorAvailability })
                }
              >
                {AVAILABILITIES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Clinic Schedule">
              <input
                className={inputClass}
                value={form.scheduleSummary}
                onChange={(e) => setForm({ ...form, scheduleSummary: e.target.value })}
              />
            </Field>
          </div>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Doctor'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Doctor Profile"
        message={`Remove ${deleting?.fullName ?? 'this doctor'} from the hospital directory? Doctors with existing appointments cannot be deleted.`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
