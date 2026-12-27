import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api';
import type { Department, Doctor, UserRole } from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal } from './ui';

export function DepartmentsView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    code: '',
    floorLocation: '',
    headDoctorName: '',
    description: '',
    isActive: true,
  });

  const [deleting, setDeleting] = useState<Department | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isAdmin = role === 'admin';

  const loadData = async () => {
    setLoading(true);
    try {
      const [depRes, docRes] = await Promise.all([
        apiFetch<{ departments: Department[] }>('/api/departments'),
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
      ]);
      setDepartments(depRes.departments);
      setDoctors(docRes.doctors);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      code: '',
      floorLocation: '',
      headDoctorName: '',
      description: '',
      isActive: true,
    });
    setFormOpen(true);
  };

  const openEdit = (d: Department) => {
    setEditing(d);
    setForm({
      name: d.name,
      code: d.code,
      floorLocation: d.floorLocation,
      headDoctorName: d.headDoctorName,
      description: d.description,
      isActive: d.isActive,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/departments/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('success', `Updated ${form.name} department.`);
      } else {
        await apiFetch('/api/departments', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('success', `Created ${form.name} department.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save department.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/departments/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Deleted ${deleting.name} department.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to delete department.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Hospital Departments
          </h2>
          <p className="text-xs text-slate-500">
            {departments.length} specialty unit{departments.length === 1 ? '' : 's'} configured
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Add Department
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : departments.length === 0 ? (
        <EmptyState
          title="No departments yet"
          description="Create your first clinical department to assign physicians and schedule visits."
          actionLabel={isAdmin ? 'Add Department' : undefined}
          onAction={isAdmin ? openCreate : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((dept) => {
            const count = doctors.filter((doc) => doc.departmentId === dept.id).length;
            return (
              <div
                key={dept.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-200"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-medium text-blue-700">{dept.code}</p>
                    <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
                      {dept.name}
                    </h3>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(dept)}
                        title="Edit department"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(dept)}
                        title="Delete department"
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {dept.description || 'Clinical specialty services.'}
                </p>

                <div className="mt-auto border-t border-slate-100 pt-4 mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{dept.floorLocation || 'Main Building'}</span>
                  <span className="font-medium text-slate-800 tabular-nums">
                    {count} doctor{count === 1 ? '' : 's'}
                  </span>
                </div>
                {dept.headDoctorName && (
                  <p className="mt-1 text-xs text-slate-500">Head: {dept.headDoctorName}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? `Edit Department · ${editing.name}` : 'Add Department'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Department Name" required>
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Oncology"
                required
              />
            </Field>
            <Field label="Short Code" required>
              <input
                className={`${inputClass} uppercase font-mono`}
                maxLength={16}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="e.g. ONCO"
                required
              />
            </Field>
            <Field label="Location / Wing">
              <input
                className={inputClass}
                value={form.floorLocation}
                onChange={(e) => setForm({ ...form, floorLocation: e.target.value })}
                placeholder="Floor 3 · North Wing"
              />
            </Field>
            <Field label="Head Physician">
              <input
                className={inputClass}
                value={form.headDoctorName}
                onChange={(e) => setForm({ ...form, headDoctorName: e.target.value })}
                placeholder="Dr. Name"
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              rows={3}
              className={inputClass}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Department"
        message={`Delete ${deleting?.name ?? 'this department'}? Departments that still have assigned doctors cannot be removed.`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
