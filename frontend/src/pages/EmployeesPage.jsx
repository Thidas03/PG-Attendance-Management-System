import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Plus, Edit2, UserCheck, UserX, Eye, Trash2, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getTodayColomboString } from '../utils/attendanceUtils';
import StatusBadge from '../components/StatusBadge';
import ConfirmModal from '../components/ConfirmModal';

const PRESET_DESIGNATIONS = [
  'Sewing Machine Operator',
  'Helper',
  'Printing Section',
  'Supervisor',
  'Pattern Cutter',
  'Sewing Machine Helper',
  'Printing Worker',
  'Other',
];

const INITIAL_FORM = {
  employeeId: '',
  fullName: '',
  designation: 'Sewing Machine Operator',
  customDesignation: '',
  department: 'Sewing',
  contactNumber: '',
  joinedDate: getTodayColomboString(),
  dailyWorkingHours: '',
  defaultSchedule: '',
  notes: '',
};

export default function EmployeesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = user?.role === 'ADMIN';

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const [quickSchedOpen, setQuickSchedOpen] = useState(false);
  const [quickSched, setQuickSched] = useState({
    name: '',
    startTime: '08:00',
    endTime: '17:00',
    breakMinutes: 60,
  });

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [confirmToggle, setConfirmToggle] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, deptRes, schedRes] = await Promise.all([
        api.get('/employees', {
          params: {
            search: search || undefined,
            department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
            status: statusFilter !== 'ALL' ? statusFilter : undefined,
          },
        }),
        api.get('/employees/departments'),
        api.get('/schedules', { params: { activeOnly: true } }).catch(() => ({ data: { schedules: [] } })),
      ]);
      setEmployees(empRes.data.employees);
      setDepartments(deptRes.data.departments);
      setSchedules(schedRes.data.schedules || []);
    } catch {
      toast.error('Failed to load employees.');
    } finally {
      setLoading(false);
    }
  }, [search, departmentFilter, statusFilter, toast]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    if (searchParams.get('add') === 'true' && isAdmin) {
      openAddModal();
      setSearchParams({});
    }
  }, [searchParams, isAdmin, setSearchParams]);

  const openAddModal = () => {
    setEditingEmployee(null);
    setQuickSchedOpen(false);
    setForm({ ...INITIAL_FORM, joinedDate: getTodayColomboString() });
    setModalOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmployee(emp);
    setQuickSchedOpen(false);
    const isPreset = PRESET_DESIGNATIONS.includes(emp.designation);
    setForm({
      employeeId: emp.employeeId || '',
      fullName: emp.fullName,
      designation: isPreset ? emp.designation : 'Other',
      customDesignation: isPreset ? '' : emp.designation,
      department: emp.department || 'Sewing',
      contactNumber: emp.contactNumber || '',
      joinedDate: emp.joinedDate || getTodayColomboString(),
      dailyWorkingHours: emp.dailyWorkingHours ?? '',
      defaultSchedule: emp.defaultSchedule?._id || emp.defaultSchedule || '',
      notes: emp.notes || '',
    });
    setModalOpen(true);
  };

  const handleQuickCreateSchedule = async () => {
    if (!quickSched.name.trim()) {
      toast.error('Enter a schedule name.');
      return;
    }
    try {
      const res = await api.post('/schedules', {
        name: quickSched.name.trim(),
        startTime: quickSched.startTime,
        endTime: quickSched.endTime,
        breakMinutes: Number(quickSched.breakMinutes || 0),
        otRule: 'AFTER_EXPECTED_HOURS',
        isActive: true,
      });
      const created = res.data.schedule;
      setSchedules((prev) => [...prev, created]);
      setForm((prev) => ({ ...prev, defaultSchedule: created._id }));
      setQuickSchedOpen(false);
      setQuickSched({ name: '', startTime: '08:00', endTime: '17:00', breakMinutes: 60 });
      toast.success(`Schedule "${created.name}" created and selected.`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create schedule.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const finalDesignation =
      form.designation === 'Other' ? form.customDesignation.trim() : form.designation;

    if (!finalDesignation) {
      toast.error('Please enter a designation.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        employeeId: form.employeeId ? form.employeeId.trim().toUpperCase() : '',
        fullName: form.fullName,
        designation: finalDesignation,
        department: form.department,
        contactNumber: form.contactNumber,
        joinedDate: form.joinedDate,
        dailyWorkingHours: form.dailyWorkingHours ? Number(form.dailyWorkingHours) : null,
        defaultSchedule: form.defaultSchedule || null,
        notes: form.notes,
      };

      if (editingEmployee) {
        await api.put(`/employees/${editingEmployee._id}`, payload);
        toast.success(`Updated ${editingEmployee.employeeId} successfully.`);
      } else {
        const res = await api.post('/employees', payload);
        toast.success(`Added employee ${res.data.employee.employeeId} successfully.`);
      }
      setModalOpen(false);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save employee.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmToggle) return;
    const nextStatus = confirmToggle.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await api.patch(`/employees/${confirmToggle._id}/status`, { status: nextStatus });
      toast.success(`Employee ${confirmToggle.employeeId} is now ${nextStatus}.`);
      setConfirmToggle(null);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status.');
    }
  };

  const handleDeleteEmployee = async () => {
    if (!confirmDelete) return;
    try {
      const res = await api.delete(`/employees/${confirmDelete._id}`);
      toast.success(res.data.message);
      setConfirmDelete(null);
      fetchEmployees();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot delete employee.');
      setConfirmDelete(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees</h1>
          <p className="text-sm text-slate-500">Manage factory workforce and employee profiles</p>
        </div>
        {isAdmin ? (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Employee
          </button>
        ) : (
          <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
            Signed in as Attendance Staff (Admin account required to add/edit employees)
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Employee ID (PG001) or Name..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-navy-500"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <div className="flex rounded-xl border border-slate-300 overflow-hidden bg-white">
          {[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
            { value: 'ALL', label: 'All' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={`px-3.5 py-2 text-xs font-semibold transition ${
                statusFilter === opt.value
                  ? 'bg-navy-800 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No employees found matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Emp ID</th>
                  <th className="px-4 py-3.5">Full Name</th>
                  <th className="px-4 py-3.5">Designation</th>
                  <th className="px-4 py-3.5">Department</th>
                  <th className="px-4 py-3.5">Default Schedule</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employees.map((emp) => (
                  <tr key={emp._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-navy-900">{emp.employeeId}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{emp.fullName}</td>
                    <td className="px-4 py-3 text-slate-600">{emp.designation}</td>
                    <td className="px-4 py-3 text-slate-600">{emp.department}</td>
                    <td className="px-4 py-3 text-xs text-navy-800 font-semibold">
                      {emp.defaultSchedule?.name
                        ? `${emp.defaultSchedule.name} (${emp.defaultSchedule.startTime}–${emp.defaultSchedule.endTime})`
                        : 'Company Default'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={emp.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        to={`/employees/${emp.employeeId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Profile
                      </Link>
                      {isAdmin && (
                        <>
                          <button
                            onClick={() => openEditModal(emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-medium"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => setConfirmToggle(emp)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                              emp.status === 'ACTIVE'
                                ? 'bg-red-50 hover:bg-red-100 text-red-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {emp.status === 'ACTIVE' ? (
                              <>
                                <UserX className="w-3.5 h-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => setConfirmDelete(emp)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium"
                            title="Delete employee (only if no attendance records exist)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingEmployee ? `Edit Employee (${editingEmployee.employeeId})` : 'Add New Employee'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    value={form.employeeId}
                    onChange={(e) => setForm({ ...form, employeeId: e.target.value.toUpperCase() })}
                    placeholder="Auto (e.g. PG-036)"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Designation *</label>
                  <select
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {PRESET_DESIGNATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department *</label>
                  <input
                    type="text"
                    required
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="e.g., Sewing, Printing, Packing"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {form.designation === 'Other' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Custom Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.customDesignation}
                    onChange={(e) => setForm({ ...form, customDesignation: e.target.value })}
                    placeholder="Enter custom job position"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Default Working Schedule
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickSchedOpen((v) => !v)}
                    className="text-xs font-semibold text-navy-700 hover:underline"
                  >
                    {quickSchedOpen ? 'Close' : '+ Create New Schedule'}
                  </button>
                </div>
                <select
                  value={form.defaultSchedule}
                  onChange={(e) => setForm({ ...form, defaultSchedule: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Company Default (8 hrs)</option>
                  {schedules.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.startTime} – {s.endTime})
                    </option>
                  ))}
                </select>

                {quickSchedOpen && (
                  <div className="mt-2 p-3 rounded-xl bg-navy-50 border border-navy-200 space-y-2.5">
                    <p className="text-xs font-bold text-navy-900">Quick Create Schedule</p>
                    <input
                      type="text"
                      placeholder="Schedule Name (e.g., Custom Shift 1)"
                      value={quickSched.name}
                      onChange={(e) => setQuickSched({ ...quickSched, name: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="time"
                        value={quickSched.startTime}
                        onChange={(e) =>
                          setQuickSched({ ...quickSched, startTime: e.target.value })
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                      <input
                        type="time"
                        value={quickSched.endTime}
                        onChange={(e) => setQuickSched({ ...quickSched, endTime: e.target.value })}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Break (m)"
                        value={quickSched.breakMinutes}
                        onChange={(e) =>
                          setQuickSched({ ...quickSched, breakMinutes: Number(e.target.value) })
                        }
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleQuickCreateSchedule}
                      className="px-3 py-1.5 rounded-lg bg-navy-800 text-white text-xs font-semibold"
                    >
                      Save & Select Schedule
                    </button>
                  </div>
                )}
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
                  {saving ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmToggle)}
        title={confirmToggle?.status === 'ACTIVE' ? 'Deactivate Employee' : 'Activate Employee'}
        message={
          confirmToggle?.status === 'ACTIVE'
            ? `Are you sure you want to deactivate ${confirmToggle?.fullName} (${confirmToggle?.employeeId})? All historical attendance records will be preserved.`
            : `Re-activate ${confirmToggle?.fullName} (${confirmToggle?.employeeId})?`
        }
        danger={confirmToggle?.status === 'ACTIVE'}
        confirmText={confirmToggle?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmToggle(null)}
      />

      <ConfirmModal
        open={Boolean(confirmDelete)}
        title="Delete Employee Permanently"
        message={`Permanently delete ${confirmDelete?.fullName} (${confirmDelete?.employeeId})? This is only allowed if the employee has no attendance records.`}
        danger
        confirmText="Delete Permanently"
        onConfirm={handleDeleteEmployee}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
