import { AlertTriangle, PackagePlus, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch, formatCurrency, formatDate } from '../lib/api';
import type { Medicine, UserRole } from '../types';
import { ConfirmDialog, EmptyState, Field, inputClass, Modal, StatusText } from './ui';

export function PharmacyView({
  role,
  notify,
}: {
  role: UserRole;
  notify: (type: 'success' | 'error', message: string) => void;
}) {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Antibiotics',
    sku: '',
    manufacturer: '',
    stockQuantity: 100,
    reorderLevel: 25,
    unitPrice: 15,
    expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
  });

  const [stockItem, setStockItem] = useState<Medicine | null>(null);
  const [stockValue, setStockValue] = useState(0);
  const [deleting, setDeleting] = useState<Medicine | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const isAdmin = role === 'admin';
  const canAdjustStock = role === 'admin' || role === 'receptionist';

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ medicines: Medicine[] }>('/api/medicines');
      setMedicines(res.medicines);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load medicines.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const categories = [...new Set(medicines.map((m) => m.category))].sort();
  const lowStockItems = medicines.filter((m) => m.stockQuantity <= m.reorderLevel);

  const filtered = medicines.filter((m) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !m.name.toLowerCase().includes(q) &&
      !m.sku.toLowerCase().includes(q) &&
      !m.category.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (categoryFilter && m.category !== categoryFilter) return false;
    if (onlyAlerts && m.stockQuantity > m.reorderLevel) return false;
    return true;
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Antibiotics',
      sku: '',
      manufacturer: '',
      stockQuantity: 100,
      reorderLevel: 25,
      unitPrice: 15,
      expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    });
    setFormOpen(true);
  };

  const openEdit = (m: Medicine) => {
    setEditing(m);
    setForm({
      name: m.name,
      category: m.category,
      sku: m.sku,
      manufacturer: m.manufacturer,
      stockQuantity: m.stockQuantity,
      reorderLevel: m.reorderLevel,
      unitPrice: m.unitPrice,
      expiryDate: m.expiryDate,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        stockQuantity: Number(form.stockQuantity),
        reorderLevel: Number(form.reorderLevel),
        unitPrice: Number(form.unitPrice),
      };
      if (editing) {
        await apiFetch(`/api/medicines/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', `Updated ${form.name}.`);
      } else {
        await apiFetch('/api/medicines', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', `Added ${form.name} to pharmacy inventory.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to save medicine.');
    } finally {
      setSaving(false);
    }
  };

  const handleStockUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!stockItem) return;
    setSaving(true);
    try {
      await apiFetch(`/api/medicines/${stockItem.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stockQuantity: Number(stockValue) }),
      });
      notify('success', `Stock updated for ${stockItem.name}.`);
      setStockItem(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to update stock.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await apiFetch(`/api/medicines/${deleting.id}`, { method: 'DELETE' });
      notify('success', `Removed ${deleting.name}.`);
      setDeleting(null);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to delete medicine.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {lowStockItems.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-amber-900">
                Low Stock Alert · {lowStockItems.length} medicine
                {lowStockItems.length === 1 ? '' : 's'} below reorder level
              </p>
              <p className="text-xs text-amber-800">
                {lowStockItems.map((m) => `${m.name} (${m.stockQuantity} left)`).join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyAlerts((v) => !v)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 whitespace-nowrap hover:bg-amber-100"
          >
            {onlyAlerts ? 'Show All Inventory' : 'Filter Alerts'}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search medicine or SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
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
            Add Medicine
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No medicines found"
              description="Try clearing filters or add a new medicine to pharmacy stock."
              actionLabel={isAdmin ? 'Add Medicine' : undefined}
              onAction={isAdmin ? openCreate : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const isExpired = new Date(m.expiryDate) < new Date();
                  const isLow = m.stockQuantity <= m.reorderLevel;
                  const statusLabel = isExpired ? 'Expired' : isLow ? 'Low Stock' : 'Available';
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-mono text-xs text-blue-700 whitespace-nowrap">
                        {m.sku}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{m.name}</p>
                        <p className="text-xs text-slate-500">{m.manufacturer || '—'}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{m.category}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {m.stockQuantity}
                        <span className="ml-1 text-xs text-slate-400">/ {m.reorderLevel}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(m.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(m.expiryDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={statusLabel} />
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {canAdjustStock && (
                            <button
                              type="button"
                              onClick={() => {
                                setStockItem(m);
                                setStockValue(m.stockQuantity);
                              }}
                              title="Update stock quantity"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <PackagePlus className="h-4 w-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(m)}
                                title="Edit medicine"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleting(m)}
                                title="Delete medicine"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit Medicine · ${editing.sku}` : 'Add Medicine'}
        onClose={() => setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Medicine Name" required>
              <input
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </Field>
            <Field label="SKU Code" required>
              <input
                className={`${inputClass} font-mono uppercase`}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                placeholder="MED-ABC-100"
                required
              />
            </Field>
            <Field label="Category" required>
              <input
                className={inputClass}
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                required
              />
            </Field>
            <Field label="Manufacturer">
              <input
                className={inputClass}
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
              />
            </Field>
            <Field label="Stock Quantity" required>
              <input
                type="number"
                min={0}
                className={`${inputClass} font-mono tabular-nums`}
                value={form.stockQuantity}
                onChange={(e) => setForm({ ...form, stockQuantity: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Low Stock Reorder Level" required>
              <input
                type="number"
                min={0}
                className={`${inputClass} font-mono tabular-nums`}
                value={form.reorderLevel}
                onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Unit Price ($)" required>
              <input
                type="number"
                min={0}
                step="0.01"
                className={`${inputClass} font-mono tabular-nums`}
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                required
              />
            </Field>
            <Field label="Expiry Date" required>
              <input
                type="date"
                className={inputClass}
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                required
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Medicine'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick stock modal */}
      <Modal
        open={Boolean(stockItem)}
        title={`Update Stock · ${stockItem?.name ?? ''}`}
        subtitle={`Current stock: ${stockItem?.stockQuantity ?? 0} units (reorder at ${stockItem?.reorderLevel ?? 0})`}
        onClose={() => setStockItem(null)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleStockUpdate} className="space-y-4">
          <Field label="New Stock Quantity" required>
            <input
              type="number"
              min={0}
              className={`${inputClass} font-mono tabular-nums`}
              value={stockValue}
              onChange={(e) => setStockValue(Number(e.target.value))}
              required
            />
          </Field>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setStockItem(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {saving ? 'Updating...' : 'Update Stock'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Medicine"
        message={`Remove ${deleting?.name ?? 'this medicine'} from the pharmacy catalog?`}
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
