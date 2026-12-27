import { CreditCard, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api';
import type { Appointment, Bill, Patient, Payment, PaymentMethod, UserRole } from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

const METHODS: PaymentMethod[] = ['Card', 'Cash', 'Bank Transfer', 'Insurance', 'UPI'];

export function BillingView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patientId: 0,
    appointmentId: '' as string,
    consultationFee: 150,
    medicineCharges: 0,
    testCharges: 0,
    otherCharges: 0,
    initialPayment: 0,
    paymentMethod: 'Card' as PaymentMethod,
    notes: '',
  });

  const [payBill, setPayBill] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Card');
  const [payRef, setPayRef] = useState('');

  const [printBill, setPrintBill] = useState<Bill | null>(null);
  const [deleting, setDeleting] = useState<Bill | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isAdmin = role === 'admin';

  const loadData = async () => {
    setLoading(true);
    try {
      const [billRes, patRes, aptRes] = await Promise.all([
        apiFetch<{ bills: Bill[]; payments: Payment[] }>('/api/bills'),
        apiFetch<{ patients: Patient[] }>('/api/patients'),
        apiFetch<{ appointments: Appointment[] }>('/api/appointments'),
      ]);
      setBills(billRes.bills);
      setPayments(billRes.payments);
      setPatients(patRes.patients);
      setAppointments(aptRes.appointments);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load billing data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredBills = bills.filter((b) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !b.invoiceNumber.toLowerCase().includes(q) &&
      !(b.patientName ?? '').toLowerCase().includes(q)
    ) {
      return false;
    }
    if (statusFilter && b.paymentStatus !== statusFilter) return false;
    return true;
  });

  const totalBilled = bills.reduce((a, b) => a + b.totalAmount, 0);
  const totalCollected = bills.reduce((a, b) => a + b.paidAmount, 0);
  const totalOutstanding = Math.max(0, totalBilled - totalCollected);

  const openCreate = () => {
    setForm({
      patientId: patients[0]?.id ?? 0,
      appointmentId: '',
      consultationFee: 150,
      medicineCharges: 0,
      testCharges: 0,
      otherCharges: 0,
      initialPayment: 0,
      paymentMethod: 'Card',
      notes: '',
    });
    setCreateOpen(true);
  };

  const billTotalPreview =
    Number(form.consultationFee || 0) +
    Number(form.medicineCharges || 0) +
    Number(form.testCharges || 0) +
    Number(form.otherCharges || 0);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/bills', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(form.patientId),
          appointmentId: form.appointmentId ? Number(form.appointmentId) : null,
          consultationFee: Number(form.consultationFee || 0),
          medicineCharges: Number(form.medicineCharges || 0),
          testCharges: Number(form.testCharges || 0),
          otherCharges: Number(form.otherCharges || 0),
          initialPayment: Number(form.initialPayment || 0),
          paymentMethod: form.paymentMethod,
          notes: form.notes,
        }),
      });
      notify('success', 'Invoice generated successfully.');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to generate invoice.');
    } finally {
      setSaving(false);
    }
  };

  const openPayment = (bill: Bill) => {
    const remaining = Number(Math.max(0, bill.totalAmount - bill.paidAmount).toFixed(2));
    setPayBill(bill);
    setPayAmount(remaining);
    setPayMethod('Card');
    setPayRef('');
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!payBill) return;
    setSaving(true);
    try {
      await apiFetch(`/api/bills/${payBill.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          paymentMethod: payMethod,
          referenceNumber: payRef,
        }),
      });
      notify('success', `Recorded payment for ${payBill.invoiceNumber}.`);
      setPayBill(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/bills/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Deleted invoice ${deleting.invoiceNumber}.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to delete invoice.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Financial summary strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Billed</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalBilled)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Collected Payments</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatCurrency(totalCollected)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {formatCurrency(totalOutstanding)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('invoices')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === 'invoices' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Invoices ({bills.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('payments')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === 'payments' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Payment History ({payments.length})
            </button>
          </div>
          {tab === 'invoices' && (
            <>
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search invoice or patient..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select
                aria-label="Filter by payment status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partial">Partial</option>
                <option value="Unpaid">Unpaid</option>
              </select>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          Generate Bill
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : tab === 'invoices' ? (
          filteredBills.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No invoices found"
                description="Generate a patient bill to track charges and collect payments."
                actionLabel="Generate Bill"
                onAction={openCreate}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Invoice</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Issued</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBills.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs font-medium text-blue-700 whitespace-nowrap">
                        {b.invoiceNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{b.patientName}</p>
                        <p className="font-mono text-xs text-slate-500">{b.patientCode}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDate(b.issuedDate)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(b.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm text-slate-600 tabular-nums whitespace-nowrap">
                        {formatCurrency(b.paidAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={b.paymentStatus} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {b.paymentStatus !== 'Paid' && (
                            <button
                              type="button"
                              onClick={() => openPayment(b)}
                              title="Record payment"
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Pay
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPrintBill(b)}
                            title="Print invoice"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleting(b)}
                              title="Delete invoice"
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
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDate(p.paymentDate)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-blue-700 whitespace-nowrap">
                      {p.invoiceNumber}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.patientName}</td>
                    <td className="px-4 py-3 text-slate-600">{p.paymentMethod}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {p.referenceNumber || '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-sm font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generate Bill Modal */}
      <Modal
        open={createOpen}
        title="Generate Patient Invoice"
        subtitle="Combine consultation, medication, lab test, and miscellaneous fees."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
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
            <Field label="Linked Appointment (Optional)">
              <select
                className={inputClass}
                value={form.appointmentId}
                onChange={(e) => setForm({ ...form, appointmentId: e.target.value })}
              >
                <option value="">None</option>
                {appointments
                  .filter((a) => a.patientId === Number(form.patientId))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.appointmentCode} · {formatDate(a.appointmentDate)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Consultation Fee ($)" required>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.consultationFee}
                onChange={(e) => setForm({ ...form, consultationFee: Number(e.target.value) })}
              />
            </Field>
            <Field label="Medicine Charges ($)">
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.medicineCharges}
                onChange={(e) => setForm({ ...form, medicineCharges: Number(e.target.value) })}
              />
            </Field>
            <Field label="Lab Test Charges ($)">
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.testCharges}
                onChange={(e) => setForm({ ...form, testCharges: Number(e.target.value) })}
              />
            </Field>
            <Field label="Other Charges ($)">
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.otherCharges}
                onChange={(e) => setForm({ ...form, otherCharges: Number(e.target.value) })}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-3">
            <span className="text-sm font-medium text-blue-900">Invoice Total</span>
            <span className="font-mono text-xl font-semibold text-blue-800 tabular-nums">
              {formatCurrency(billTotalPreview)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Initial Payment Received ($)">
              <input
                type="number"
                min={0}
                step="0.01"
                max={billTotalPreview}
                className={`${inputClass} font-mono tabular-nums`}
                value={form.initialPayment}
                onChange={(e) => setForm({ ...form, initialPayment: Number(e.target.value) })}
              />
            </Field>
            <Field label="Payment Method">
              <select
                className={inputClass}
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
                }
              >
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Billing Notes">
            <input
              className={inputClass}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Package notes or insurance remarks"
            />
          </Field>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || billTotalPreview <= 0}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Generating...' : 'Create Invoice'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payBill)}
        title={`Record Payment · ${payBill?.invoiceNumber ?? ''}`}
        subtitle={
          payBill
            ? `Balance due: ${formatCurrency(Math.max(0, payBill.totalAmount - payBill.paidAmount))}`
            : ''
        }
        onClose={() => setPayBill(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <Field label="Amount ($)" required>
            <input
              type="number"
              min={0.01}
              step="0.01"
              max={payBill ? Math.max(0, payBill.totalAmount - payBill.paidAmount) : undefined}
              className={`${inputClass} font-mono tabular-nums`}
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value))}
              required
            />
          </Field>
          <Field label="Payment Method" required>
            <select
              className={inputClass}
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reference Number">
            <input
              className={inputClass}
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="Transaction or receipt ID"
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPayBill(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(printBill)}
        title={`Invoice Preview · ${printBill?.invoiceNumber ?? ''}`}
        onClose={() => setPrintBill(null)}
        maxWidth="max-w-2xl"
      >
        {printBill && (
          <div className="space-y-6">
            <div className="print-invoice-area rounded-lg border border-slate-200 bg-white p-6">
              <div className="flex items-start justify-between border-b border-slate-200 pb-5">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#0F2557]">
                    MediCare Hospital
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Billing &amp; Accounts Department · Official Patient Invoice
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-semibold text-slate-900">
                    {printBill.invoiceNumber}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Issued {formatDate(printBill.issuedDate)}
                  </p>
                  <div className="mt-1.5">
                    <StatusText status={printBill.paymentStatus} />
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Billed To</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{printBill.patientName}</p>
                  <p className="font-mono text-xs text-slate-500">{printBill.patientCode}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Balance Due</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(Math.max(0, printBill.totalAmount - printBill.paidAmount))}
                  </p>
                </div>
              </div>

              <table className="mt-6 w-full text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5">Description</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {printBill.items && printBill.items.length > 0 ? (
                    printBill.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 text-slate-900">{item.description}</td>
                        <td className="px-3 py-2.5 text-slate-500">{item.category}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900">
                          {formatCurrency(item.lineTotal)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <>
                      <tr>
                        <td className="px-3 py-2.5">Consultation Fee</td>
                        <td className="px-3 py-2.5 text-slate-500">Consultation</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(printBill.consultationFee)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5">Medicine Charges</td>
                        <td className="px-3 py-2.5 text-slate-500">Medicine</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(printBill.medicineCharges)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2.5">Lab Test Charges</td>
                        <td className="px-3 py-2.5 text-slate-500">Laboratory</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(printBill.testCharges)}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
                <div className="w-60 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Amount</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {formatCurrency(printBill.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount Paid</span>
                    <span className="font-mono tabular-nums text-emerald-700">
                      {formatCurrency(printBill.paidAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {printBill.notes && (
                <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
                  Notes: {printBill.notes}
                </p>
              )}
            </div>

            <div className="no-print flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPrintBill(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF]"
              >
                <Printer className="h-4 w-4" />
                Print Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Invoice"
        message={`Permanently delete invoice ${deleting?.invoiceNumber ?? ''} and its payment history?`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
