import { Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiFetch, downloadAuthenticatedFile, formatCurrency, formatDate } from '../lib/api';
import type {
  Department,
  Doctor,
  LabReport,
  LabReportStatus,
  LabTest,
  Patient,
  UserRole,
} from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

export function LaboratoryView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [tab, setTab] = useState<'reports' | 'catalog'>('reports');
  const [tests, setTests] = useState<LabTest[]>([]);
  const [reports, setReports] = useState<LabReport[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [orderOpen, setOrderOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    patientId: 0,
    labTestId: 0,
    doctorId: '' as string,
    testDate: new Date().toISOString().slice(0, 10),
    testCharges: 0,
    status: 'Pending' as LabReportStatus,
    resultSummary: '',
  });

  const [testOpen, setTestOpen] = useState(false);
  const [testForm, setTestForm] = useState({
    testCode: '',
    name: '',
    departmentId: '' as string,
    category: 'Biochemistry',
    price: 50,
    turnaroundTime: 'Same Day',
  });

  const [editReport, setEditReport] = useState<LabReport | null>(null);
  const [reportStatus, setReportStatus] = useState<LabReportStatus>('Completed');
  const [reportSummary, setReportSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [deletingReport, setDeletingReport] = useState<LabReport | null>(null);
  const [deletingTest, setDeletingTest] = useState<LabTest | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isAdmin = role === 'admin';
  const canEditReports = role === 'admin' || role === 'doctor';

  const loadData = async () => {
    setLoading(true);
    try {
      const [labRes, patRes, docRes, depRes] = await Promise.all([
        apiFetch<{ tests: LabTest[]; reports: LabReport[] }>('/api/lab'),
        apiFetch<{ patients: Patient[] }>('/api/patients'),
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        apiFetch<{ departments: Department[] }>('/api/departments'),
      ]);
      setTests(labRes.tests);
      setReports(labRes.reports);
      setPatients(patRes.patients);
      setDoctors(docRes.doctors);
      setDepartments(depRes.departments);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load laboratory records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openOrder = () => {
    const defaultTest = tests[0];
    setOrderForm({
      patientId: patients[0]?.id ?? 0,
      labTestId: defaultTest?.id ?? 0,
      doctorId: doctors[0] ? String(doctors[0].id) : '',
      testDate: new Date().toISOString().slice(0, 10),
      testCharges: defaultTest?.price ?? 0,
      status: 'Pending',
      resultSummary: '',
    });
    setOrderOpen(true);
  };

  const handleOrderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/lab/reports', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(orderForm.patientId),
          labTestId: Number(orderForm.labTestId),
          doctorId: orderForm.doctorId ? Number(orderForm.doctorId) : null,
          testDate: orderForm.testDate,
          testCharges: Number(orderForm.testCharges),
          status: orderForm.status,
          resultSummary: orderForm.resultSummary,
        }),
      });
      notify('success', 'Lab test record created.');
      setOrderOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to order lab test.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTest = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/lab/tests', {
        method: 'POST',
        body: JSON.stringify({
          testCode: testForm.testCode,
          name: testForm.name,
          departmentId: testForm.departmentId ? Number(testForm.departmentId) : null,
          category: testForm.category,
          price: Number(testForm.price),
          turnaroundTime: testForm.turnaroundTime,
        }),
      });
      notify('success', `Added lab test ${testForm.name}.`);
      setTestOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to add lab test.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!editReport) return;
    setSaving(true);
    try {
      await apiFetch(`/api/lab/reports/${editReport.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: reportStatus,
          resultSummary: reportSummary,
        }),
      });
      notify('success', `Updated ${editReport.reportCode}.`);
      setEditReport(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update report.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (report: LabReport, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      notify('error', 'Report file must be smaller than 4 MB.');
      return;
    }
    setUploadingId(report.id);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      await apiFetch(`/api/lab/reports/${report.id}/upload`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        }),
      });
      notify('success', `Uploaded ${file.name} to ${report.reportCode}.`);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Report upload failed.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleDownload = async (report: LabReport) => {
    try {
      await downloadAuthenticatedFile(
        `/api/lab/reports/${report.id}/file`,
        report.fileName ?? `${report.reportCode}.pdf`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const handleConfirmDelete = async () => {
    setDeleteBusy(true);
    try {
      if (deletingReport) {
        await apiFetch(`/api/lab/reports/${deletingReport.id}`, { method: 'DELETE' });
        notify('success', `Deleted report ${deletingReport.reportCode}.`);
        setDeletingReport(null);
      } else if (deletingTest) {
        await apiFetch(`/api/lab/tests/${deletingTest.id}`, { method: 'DELETE' });
        notify('success', `Deleted test ${deletingTest.name}.`);
        setDeletingTest(null);
      }
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Patient Test Records ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'catalog' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Lab Test Catalog ({tests.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {canEditReports && (
            <button
              type="button"
              onClick={() => {
                setTestForm({
                  testCode: '',
                  name: '',
                  departmentId: departments[0] ? String(departments[0].id) : '',
                  category: 'Biochemistry',
                  price: 50,
                  turnaroundTime: 'Same Day',
                });
                setTestOpen(true);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
            >
              Add Lab Test
            </button>
          )}
          <button
            type="button"
            onClick={openOrder}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Order Patient Test
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No laboratory reports"
                description="Order a diagnostic lab test for a patient to begin tracking results."
                actionLabel="Order Patient Test"
                onAction={openOrder}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Report</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Test &amp; Doctor</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Charges</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Attachment</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-blue-700 whitespace-nowrap">
                        {r.reportCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{r.patientName}</p>
                        <p className="font-mono text-xs text-slate-500">{r.patientCode}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{r.testName}</p>
                        <p className="text-xs text-slate-500">Ordered by {r.doctorName}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(r.testDate)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-slate-900">
                        {formatCurrency(r.testCharges)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={r.status} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {r.hasFile ? (
                          <button
                            type="button"
                            onClick={() => handleDownload(r)}
                            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span className="max-w-[140px] truncate">{r.fileName}</span>
                          </button>
                        ) : (
                          <span className="text-slate-400">No file</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canEditReports && (
                            <>
                              <label
                                title="Upload PDF, PNG, JPG, or TXT report"
                                className={`cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 ${
                                  uploadingId === r.id ? 'opacity-50 pointer-events-none' : ''
                                }`}
                              >
                                <FileUp className="h-4 w-4" />
                                <input
                                  type="file"
                                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                                  className="hidden"
                                  onChange={(e) => handleFileUpload(r, e)}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditReport(r);
                                  setReportStatus(r.status);
                                  setReportSummary(r.resultSummary);
                                }}
                                title="Update result summary"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeletingReport(r)}
                              title="Delete report"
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
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Code</th>
                  <th className="px-4 py-3">Test Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Turnaround</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  {isAdmin && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tests.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-blue-700">{t.testCode}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{t.name}</td>
                    <td className="px-4 py-3 text-slate-600">{t.category}</td>
                    <td className="px-4 py-3 text-slate-500">{t.departmentName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{t.turnaroundTime}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(t.price)}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeletingTest(t)}
                          title="Delete lab test"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Patient Test Modal */}
      <Modal
        open={orderOpen}
        title="Order Laboratory Test"
        onClose={() => setOrderOpen(false)}
      >
        <form onSubmit={handleOrderSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Patient" required>
              <select
                className={inputClass}
                value={orderForm.patientId}
                onChange={(e) => setOrderForm({ ...orderForm, patientId: Number(e.target.value) })}
                required
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.patientCode})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Lab Test" required>
              <select
                className={inputClass}
                value={orderForm.labTestId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const found = tests.find((t) => t.id === id);
                  setOrderForm({
                    ...orderForm,
                    labTestId: id,
                    testCharges: found ? found.price : orderForm.testCharges,
                  });
                }}
                required
              >
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({formatCurrency(t.price)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Referring Doctor">
              <select
                className={inputClass}
                value={orderForm.doctorId}
                onChange={(e) => setOrderForm({ ...orderForm, doctorId: e.target.value })}
              >
                <option value="">Walk-in / Unassigned</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Test Date" required>
              <input
                type="date"
                className={inputClass}
                value={orderForm.testDate}
                onChange={(e) => setOrderForm({ ...orderForm, testDate: e.target.value })}
                required
              />
            </Field>
            <Field label="Test Charges ($)" required>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={orderForm.testCharges}
                onChange={(e) =>
                  setOrderForm({ ...orderForm, testCharges: Number(e.target.value) })
                }
                required
              />
            </Field>
            <Field label="Initial Status" required>
              <select
                className={inputClass}
                value={orderForm.status}
                onChange={(e) =>
                  setOrderForm({ ...orderForm, status: e.target.value as LabReportStatus })
                }
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </Field>
          </div>
          <Field label="Notes / Preliminary Findings">
            <textarea
              rows={3}
              className={inputClass}
              value={orderForm.resultSummary}
              onChange={(e) => setOrderForm({ ...orderForm, resultSummary: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setOrderOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Lab Test Modal */}
      <Modal
        open={testOpen}
        title="Add Lab Test to Catalog"
        onClose={() => setTestOpen(false)}
      >
        <form onSubmit={handleAddTest} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Test Code" required>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={testForm.testCode}
                onChange={(e) => setTestForm({ ...testForm, testCode: e.target.value.toUpperCase() })}
                placeholder="LAB-TSH"
                required
              />
            </Field>
            <Field label="Test Name" required>
              <input
                className={inputClass}
                value={testForm.name}
                onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                required
              />
            </Field>
            <Field label="Category" required>
              <input
                className={inputClass}
                value={testForm.category}
                onChange={(e) => setTestForm({ ...testForm, category: e.target.value })}
                required
              />
            </Field>
            <Field label="Department">
              <select
                className={inputClass}
                value={testForm.departmentId}
                onChange={(e) => setTestForm({ ...testForm, departmentId: e.target.value })}
              >
                <option value="">General Lab</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Standard Charge ($)" required>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={testForm.price}
                onChange={(e) => setTestForm({ ...testForm, price: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Turnaround Time">
              <input
                className={inputClass}
                value={testForm.turnaroundTime}
                onChange={(e) => setTestForm({ ...testForm, turnaroundTime: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTestOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Add Test'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Report Result Modal */}
      <Modal
        open={Boolean(editReport)}
        title={`Update Result · ${editReport?.reportCode ?? ''}`}
        subtitle={editReport ? `${editReport.patientName} — ${editReport.testName}` : ''}
        onClose={() => setEditReport(null)}
      >
        <form onSubmit={handleUpdateReport} className="space-y-4">
          <Field label="Test Status" required>
            <select
              className={inputClass}
              value={reportStatus}
              onChange={(e) => setReportStatus(e.target.value as LabReportStatus)}
            >
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </Field>
          <Field label="Diagnostic Result Summary" required>
            <textarea
              rows={5}
              className={inputClass}
              value={reportSummary}
              onChange={(e) => setReportSummary(e.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditReport(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Report'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingReport || deletingTest)}
        title={deletingReport ? 'Delete Lab Report' : 'Delete Lab Test'}
        message={
          deletingReport
            ? `Remove report ${deletingReport.reportCode} and any attached file?`
            : `Delete ${deletingTest?.name ?? 'this test'} from the catalog? Tests linked to patient reports cannot be removed.`
        }
        busy={deleteBusy}
        onCancel={() => {
          setDeletingReport(null);
          setDeletingTest(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
