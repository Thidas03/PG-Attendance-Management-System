import { useEffect, useState, useCallback } from 'react';
import { Plus, Edit2, Power, Trash2, Clock, X } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatMinutes, parseTimeToMinutes } from '../utils/attendanceUtils';
import StatusBadge from '../components/StatusBadge';
import ConfirmModal from '../components/ConfirmModal';

const INITIAL_FORM = {
  name: '',
  startTime: '08:00',
  endTime: '17:00',
  breakMinutes: 60,
  expectedWorkingHours: '8.00',
  otRule: 'AFTER_EXPECTED_HOURS',
  isOvernight: false,
  description: '',
  isActive: true,
};

function calcExpectedHoursStr(startTime, endTime, breakMinutes, isOvernight) {
  const s = parseTimeToMinutes(startTime);
  const e = parseTimeToMinutes(endTime);
  if (s === null || e === null) return '0.00';
  let diff = e - s;
  if (diff < 0 || (isOvernight && diff <= 0)) diff += 1440;
  const net = Math.max(0, diff - (Number(breakMinutes) || 0));
  return (net / 60).toFixed(2);
}

export default function SchedulesPage() {
  const toast = useToast();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [manualExpected, setManualExpected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/schedules');
      setSchedules(res.data.schedules || []);
    } catch {
      toast.error('Failed to load schedules.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const updateFormWithCalc = (patch) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      if (!manualExpected) {
        next.expectedWorkingHours = calcExpectedHoursStr(
          next.startTime,
          next.endTime,
          next.breakMinutes,
          next.isOvernight
        );
      }
      return next;
    });
  };

  const openAdd = () => {
    setEditing(null);
    setManualExpected(false);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setManualExpected(false);
    setForm({
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      breakMinutes: s.breakMinutes,
      expectedWorkingHours: (s.expectedWorkingMinutes / 60).toFixed(2),
      otRule: s.otRule || 'AFTER_EXPECTED_HOURS',
      isOvernight: Boolean(s.isOvernight),
      description: s.description || '',
      isActive: s.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        startTime: form.startTime,
        endTime: form.endTime,
        breakMinutes: Number(form.breakMinutes || 0),
        expectedWorkingMinutes: Math.round(Number(form.expectedWorkingHours || 0) * 60),
        otRule: form.otRule,
        isOvernight: form.isOvernight,
        description: form.description.trim(),
        isActive: form.isActive,
      };

      if (editing) {
        await api.put(`/schedules/${editing._id}`, payload);
        toast.success(`Schedule "${payload.name}" updated.`);
      } else {
        await api.post('/schedules', payload);
        toast.success(`Schedule "${payload.name}" created.`);
      }
      setModalOpen(false);
      loadSchedules();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (s) => {
    try {
      const res = await api.patch(`/schedules/${s._id}/status`, { isActive: !s.isActive });
      toast.success(res.data.message);
      loadSchedules();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update schedule status.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/schedules/${deleteTarget._id}`);
      toast.success(`Schedule "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadSchedules();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot delete schedule.');
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Shift & Time Schedule Management</h1>
          <p className="text-sm text-slate-500">
            Manage predefined shift templates and create custom working schedules
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add New Schedule
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading schedules...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Schedule Name</th>
                  <th className="px-4 py-3.5">Start – End</th>
                  <th className="px-4 py-3.5">Break</th>
                  <th className="px-4 py-3.5">Expected Working</th>
                  <th className="px-4 py-3.5">OT Rule</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schedules.map((s) => (
                  <tr key={s._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-navy-900 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-navy-600" />
                        {s.name}
                        {s.isOvernight && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-indigo-100 text-indigo-800 font-semibold">
                            Overnight
                          </span>
                        )}
                      </div>
                      {s.description && (
                        <p className="text-xs text-slate-500 mt-0.5">{s.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {s.startTime} – {s.endTime}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{s.breakMinutes}m</td>
                    <td className="px-4 py-3 font-semibold text-navy-900">
                      {formatMinutes(s.expectedWorkingMinutes)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.otRule.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => openEdit(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-medium"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        onClick={() => handleToggleStatus(s)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                          s.isActive
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {s.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        onClick={() => setDeleteTarget(s)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium"
                        title="Delete unused schedule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Schedule Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editing ? `Edit Schedule — ${editing.name}` : 'Add New Schedule'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Schedule Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Custom Shift 1, Morning Shift"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => updateFormWithCalc({ startTime: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => updateFormWithCalc({ endTime: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Break Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="480"
                    value={form.breakMinutes}
                    onChange={(e) => updateFormWithCalc({ breakMinutes: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Working Hours
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    step="0.25"
                    value={form.expectedWorkingHours}
                    onChange={(e) => {
                      setManualExpected(true);
                      setForm({ ...form, expectedWorkingHours: e.target.value });
                    }}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    OT Calculation Rule
                  </label>
                  <select
                    value={form.otRule}
                    onChange={(e) => setForm({ ...form, otRule: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="AFTER_EXPECTED_HOURS">After Expected Working Hours</option>
                    <option value="AFTER_END_TIME">After Schedule End Time</option>
                    <option value="NO_OT">No Automatic OT</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-2 pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isOvernight}
                      onChange={(e) => updateFormWithCalc({ isOvernight: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Overnight Shift
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                      className="rounded border-slate-300"
                    />
                    Active Schedule
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Notes
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Optional description"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Schedule"
        message={`Delete "${deleteTarget?.name}"? Schedules used in historical attendance records cannot be deleted (deactivate instead).`}
        confirmText="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
