import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api';
import type { Appointment, Bill, BloodGroup, Gender, LabReport, Patient, UserRole } from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDERS: Gender[] = ['Male', 'Female', 'Other'];

const EMPTY_FORM = {
  fullName: '',
  gender: 'Female' as Gender,
  dateOfBirth: '1990-01-01',
  phone: '',
  email: '',
  address: '',
  bloodGroup: 'O+' as BloodGroup,
  medicalHistory: '',
};

export function PatientsView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [bloodFilter, setBloodFilter] = useState('');
  const [genderFilter, setGenderFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<{
    patient: Patient;
    appointments: Appointment[];
    bills: Bill[];
    labReports: LabReport[];
  } | null>(null);
  const [doctorNote, setDoctorNote] = useState('');

  const [deleting, setDeleting] = useState<Patient | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const canManage = role === 'admin' || role === 'receptionist';

  const loadPatients = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (bloodFilter) qs.set('bloodGroup', bloodFilter);
      if (genderFilter) qs.set('gender', genderFilter);
      const res = await apiFetch<{ patients: Patient[] }>(`/api/patients?${qs.toString()}`);
      setPatients(res.patients);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not load patients.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = window.setTimeout(loadPatients, 160);
    return () => window.clearTimeout(t);
  }, [search, bloodFilter, genderFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({
      fullName: p.fullName,
      gender: p.gender,
      dateOfBirth: p.dateOfBirth,
      phone: p.phone,
      email: p.email,
      address: p.address,
      bloodGroup: p.bloodGroup,
      medicalHistory: p.medicalHistory,
    });
    setFormOpen(true);
  };

  const openDetails = async (p: Patient) => {
    try {
      const res = await apiFetch<{
        patient: Patient;
        appointments: Appointment[];
        bills: Bill[];
        labReports: LabReport[];
      }>(`/api/patients/${p.id}`);
      setViewing(res);
      setDoctorNote(res.patient.medicalHistory);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load patient details.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/patients/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('success', `Updated record for ${form.fullName}.`);
      } else {
        await apiFetch('/api/patients', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('success', `Registered new patient ${form.fullName}.`);
      }
      setFormOpen(false);
      await loadPatients();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save patient.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateMedicalHistory = async () => {
    if (!viewing) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ patient: Patient }>(`/api/patients/${viewing.patient.id}`, {
        method: 'PUT',
        body: JSON.stringify(
          role === 'doctor'
            ? { medicalHistory: doctorNote }
            : {
                fullName: viewing.patient.fullName,
                gender: viewing.patient.gender,
                dateOfBirth: viewing.patient.dateOfBirth,
                phone: viewing.patient.phone,
                email: viewing.patient.email,
                address: viewing.patient.address,
                bloodGroup: viewing.patient.bloodGroup,
                medicalHistory: doctorNote,
              }
        ),
      });
      setViewing({ ...viewing, patient: res.patient });
      notify('success', 'Medical history saved.');
      await loadPatients();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update medical history.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/patients/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Removed patient ${deleting.fullName}.`);
      setDeleting(null);
      await loadPatients();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete patient.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, ID, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by blood group"
            value={bloodFilter}
            onChange={(e) => setBloodFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All blood groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by gender"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All genders</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Add Patient
          </button>
        )}
      </div>

      {/* Data table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : patients.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching patients"
              description="Try adjusting your search query or register a new patient record."
              actionLabel={canManage ? 'Register Patient' : undefined}
              onAction={canManage ? openCreate : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Patient ID</th>
                  <th className="px-4 py-3">Full Name</th>
                  <th className="px-4 py-3">Demographics</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Blood Group</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs font-medium text-blue-700 tabular-nums whitespace-nowrap">
                      {p.patientCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {p.fullName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {p.gender} · <span className="tabular-nums">{p.age} yrs</span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-700 tabular-nums whitespace-nowrap">{p.phone}</p>
                      <p className="text-xs text-slate-500">{p.email || 'No email'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {p.bloodGroup}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(p.registeredAt)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openDetails(p)}
                          title="View patient details"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              title="Edit patient"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleting(p)}
                              title="Delete patient"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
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

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit Patient · ${editing.patientCode}` : 'Register New Patient'}
        subtitle={editing ? 'Update contact and medical profile details.' : 'A unique Patient ID is generated automatically upon saving.'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full Name" required>
              <input
                className={inputClass}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                required
              />
            </Field>
            <Field label="Gender" required>
              <select
                className={inputClass}
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
              >
                {GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date of Birth" required>
              <input
                type="date"
                className={inputClass}
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                required
              />
            </Field>
            <Field label="Blood Group" required>
              <select
                className={inputClass}
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value as BloodGroup })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Phone Number" required>
              <input
                className={inputClass}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                required
              />
            </Field>
            <Field label="Email Address">
              <input
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Home Address" required>
            <input
              className={inputClass}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              required
            />
          </Field>
          <Field label="Medical History / Allergies">
            <textarea
              rows={3}
              className={inputClass}
              value={form.medicalHistory}
              onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
              placeholder="Document chronic conditions, surgeries, allergies, or current medications..."
            />
          </Field>
          <div className="flex items-center justify-end gap-3 pt-2">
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Patient'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Details Modal */}
      <Modal
        open={Boolean(viewing)}
        title={viewing ? viewing.patient.fullName : ''}
        subtitle={
          viewing
            ? `${viewing.patient.patientCode} · ${viewing.patient.gender} · ${viewing.patient.age} yrs · Blood Group ${viewing.patient.bloodGroup}`
            : ''
        }
        onClose={() => setViewing(null)}
        maxWidth="max-w-3xl"
      >
        {viewing && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 border-b border-slate-200 pb-5 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {viewing.patient.phone}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {viewing.patient.email || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Date of Birth</p>
                <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {formatDate(viewing.patient.dateOfBirth)}
                </p>
              </div>
              <div className="sm:col-span-3">
                <p className="text-xs text-slate-500">Address</p>
                <p className="mt-0.5 text-slate-800">{viewing.patient.address}</p>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">Medical History</h3>
              <textarea
                rows={3}
                className={`${inputClass} mt-2`}
                value={doctorNote}
                onChange={(e) => setDoctorNote(e.target.value)}
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleUpdateMedicalHistory}
                  className="rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Save Medical History'}
                </button>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Appointments ({viewing.appointments.length})
              </h3>
              {viewing.appointments.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">No appointments recorded yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {viewing.appointments.map((apt) => (
                    <li key={apt.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">
                          {apt.doctorName} · {apt.departmentName}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDate(apt.appointmentDate)} at {apt.appointmentTime} · {apt.reason}
                        </p>
                      </div>
                      <StatusText status={apt.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Invoices ({viewing.bills.length})
                </h3>
                {viewing.bills.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No invoices issued.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {viewing.bills.map((b) => (
                      <li key={b.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                        <div>
                          <p className="font-mono font-medium text-slate-900">{b.invoiceNumber}</p>
                          <p className="text-slate-500 tabular-nums">{formatCurrency(b.totalAmount)}</p>
                        </div>
                        <StatusText status={b.paymentStatus} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Lab Reports ({viewing.labReports.length})
                </h3>
                {viewing.labReports.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No lab tests ordered.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {viewing.labReports.map((r) => (
                      <li key={r.id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                        <div>
                          <p className="font-medium text-slate-900">{r.testName}</p>
                          <p className="text-slate-500">{formatDate(r.testDate)}</p>
                        </div>
                        <StatusText status={r.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Patient Record"
        message={`Are you sure you want to permanently remove ${deleting?.fullName ?? 'this patient'}? Their linked appointments, invoices, and lab reports will also be deleted.`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
