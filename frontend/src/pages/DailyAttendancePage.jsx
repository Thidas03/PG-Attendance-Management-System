import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Save,
  Search,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  ATTENDANCE_STATUS_OPTIONS,
  NON_TIME_STATUSES,
  formatMinutes,
  getTodayColomboString,
  previewAttendanceCalculation,
} from '../utils/attendanceUtils';
import StatusBadge from '../components/StatusBadge';

export default function DailyAttendancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const initialDate = searchParams.get('date') || getTodayColomboString();
  const [date, setDate] = useState(initialDate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [settings, setSettings] = useState({});
  const [schedules, setSchedules] = useState([]);
  const [dateAllocation, setDateAllocation] = useState(null);
  const [allocatedMonth, setAllocatedMonth] = useState(initialDate.slice(0, 7));
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [designationFilter, setDesignationFilter] = useState('ALL');
  const [entryFilter, setEntryFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'SAVED'

  const [reviewOpen, setReviewOpen] = useState(false);

  // Edit existing record modal
  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({
    getIn: '',
    getOut: '',
    breakMinutes: 60,
    status: 'PRESENT',
    remarks: '',
    manualOtAdjustmentMinutes: 0,
    manualOtReason: '',
    reason: '',
  });
  const [updatingEdit, setUpdatingEdit] = useState(false);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/attendance/daily', { params: { date } });
      const { settings: s, employees, records, allocation, schedules: activeScheds } = res.data;
      setSettings(s);
      setDateAllocation(allocation || null);
      setAllocatedMonth(allocation?.allocatedMonth || date.slice(0, 7));
      setSchedules(activeScheds || []);

      const recMap = new Map(records.map((r) => [r.employeeId, r]));
      const merged = employees.map((emp) => {
        const existing = recMap.get(emp.employeeId);
        const defaultSched =
          allocation?.schedule ||
          (emp.defaultSchedule && typeof emp.defaultSchedule === 'object' ? emp.defaultSchedule : null);
        if (existing) {
          return {
            employee: emp,
            employeeId: emp.employeeId,
            fullName: emp.fullName,
            designation: emp.designation,
            department: emp.department,
            savedRecord: existing,
            scheduleId: existing.scheduleId || '',
            getIn: existing.getIn || '',
            getOut: existing.getOut || '',
            breakMinutes: existing.breakMinutes ?? s.defaultBreakMinutes ?? 60,
            status: existing.status,
            remarks: existing.remarks || '',
            isDirty: false,
          };
        }
        return {
          employee: emp,
          employeeId: emp.employeeId,
          fullName: emp.fullName,
          designation: emp.designation,
          department: emp.department,
          savedRecord: null,
          scheduleId: defaultSched?._id || '',
          getIn: '',
          getOut: '',
          breakMinutes: defaultSched?.breakMinutes ?? s.defaultBreakMinutes ?? 60,
          status: 'PRESENT',
          remarks: '',
          isDirty: false,
        };
      });
      setRows(merged);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load daily attendance.');
    } finally {
      setLoading(false);
    }
  }, [date, toast]);

  useEffect(() => {
    loadDaily();
  }, [loadDaily]);

  const handleDateChange = (newDate) => {
    setDate(newDate);
    setAllocatedMonth(newDate.slice(0, 7));
    setSearchParams({ date: newDate });
  };

  const handleAllocatedMonthChange = async (newMonth) => {
    setAllocatedMonth(newMonth);
    if (!newMonth || !/^\d{4}-\d{2}$/.test(newMonth)) return;
    try {
      const target = newMonth === date.slice(0, 7) ? null : newMonth;
      const res = await api.post('/attendance/allocate-month', {
        dates: [date],
        allocatedMonth: target,
        reason: target ? `Allocated from Daily Attendance (${date} → ${target})` : '',
      });
      toast.success(res.data.message);
      loadDaily();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update allocated month.');
    }
  };

  const designations = useMemo(() => {
    const set = new Set(rows.map((r) => r.designation).filter(Boolean));
    return Array.from(set).sort();
  }, [rows]);

  const updateRow = (employeeId, patch) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const updated = { ...r, ...patch, isDirty: true };
        if (patch.status && NON_TIME_STATUSES.includes(patch.status)) {
          updated.getIn = '';
          updated.getOut = '';
          updated.breakMinutes = 0;
        }
        if (patch.scheduleId !== undefined) {
          const sched = schedules.find((s) => s._id === patch.scheduleId);
          if (sched) {
            updated.breakMinutes = sched.breakMinutes;
          }
        }
        return updated;
      })
    );
  };

  const fillDefaultTimesForUnsaved = () => {
    const start = settings.normalStartTime || '08:00';
    const end = settings.normalEndTime || '17:00';
    const brk = settings.defaultBreakMinutes ?? 60;
    setRows((prev) =>
      prev.map((r) => {
        if (r.savedRecord || r.isDirty) return r;
        return {
          ...r,
          getIn: start,
          getOut: end,
          breakMinutes: brk,
          status: 'PRESENT',
          isDirty: true,
        };
      })
    );
    toast.info(`Filled default times (${start} – ${end}) for unrecorded employees.`);
  };

  const markPendingAsStatus = (status) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.savedRecord) return r;
        return {
          ...r,
          getIn: '',
          getOut: '',
          breakMinutes: 0,
          status,
          isDirty: true,
        };
      })
    );
    toast.info(`Marked all pending employees as ${status.replace(/_/g, ' ')}. Click "Save All Attendance" to save.`);
  };

  const unsavedEntries = useMemo(() => {
    return rows.filter((r) => !r.savedRecord && r.isDirty);
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (entryFilter === 'PENDING' && r.savedRecord) return false;
      if (entryFilter === 'SAVED' && !r.savedRecord) return false;
      if (designationFilter !== 'ALL' && r.designation !== designationFilter) return false;
      if (q) {
        return (
          r.employeeId.toLowerCase().includes(q) ||
          r.fullName.toLowerCase().includes(q) ||
          r.designation.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rows, search, designationFilter, entryFilter]);

  const handleBulkSave = async () => {
    if (unsavedEntries.length === 0) {
      toast.info('No new unsaved attendance entries to save.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        date,
        entries: unsavedEntries.map((r) => ({
          employeeId: r.employeeId,
          scheduleId: r.scheduleId || null,
          getIn: NON_TIME_STATUSES.includes(r.status) ? null : r.getIn || null,
          getOut: NON_TIME_STATUSES.includes(r.status) ? null : r.getOut || null,
          breakMinutes: NON_TIME_STATUSES.includes(r.status) ? 0 : Number(r.breakMinutes || 0),
          status: r.status,
          remarks: r.remarks || '',
        })),
      };

      const res = await api.post('/attendance/bulk', payload);
      const { savedCount, skippedCount, errorCount } = res.data;

      if (savedCount > 0) {
        toast.success(
          `Saved ${savedCount} attendance record(s) for ${date}.${
            skippedCount > 0 ? ` (${skippedCount} duplicate skipped)` : ''
          }`
        );
      } else if (skippedCount > 0) {
        toast.info(`${skippedCount} duplicate record(s) were skipped.`);
      }
      if (errorCount > 0) {
        toast.error(`${errorCount} entry(ies) failed validation.`);
      }

      setReviewOpen(false);
      loadDaily();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (row) => {
    const rec = row.savedRecord;
    setEditModal(row);
    setEditForm({
      getIn: rec.getIn || '',
      getOut: rec.getOut || '',
      breakMinutes: rec.breakMinutes ?? settings.defaultBreakMinutes ?? 60,
      status: rec.status,
      remarks: rec.remarks || '',
      manualOtAdjustmentMinutes: rec.manualOtAdjustmentMinutes || 0,
      manualOtReason: rec.manualOtReason || '',
      reason: '',
    });
  };

  const handleUpdateExisting = async (e) => {
    e.preventDefault();
    if (!editForm.reason.trim()) {
      toast.error('Please enter a reason for modifying this attendance record.');
      return;
    }
    if (Number(editForm.manualOtAdjustmentMinutes) !== 0 && !editForm.manualOtReason.trim()) {
      toast.error('Please enter a reason for the manual OT adjustment.');
      return;
    }

    setUpdatingEdit(true);
    try {
      await api.put(`/attendance/${editModal.savedRecord._id}`, {
        getIn: NON_TIME_STATUSES.includes(editForm.status) ? null : editForm.getIn || null,
        getOut: NON_TIME_STATUSES.includes(editForm.status) ? null : editForm.getOut || null,
        breakMinutes: NON_TIME_STATUSES.includes(editForm.status) ? 0 : Number(editForm.breakMinutes || 0),
        status: editForm.status,
        remarks: editForm.remarks,
        manualOtAdjustmentMinutes: Number(editForm.manualOtAdjustmentMinutes || 0),
        manualOtReason: editForm.manualOtReason,
        reason: editForm.reason.trim(),
      });
      toast.success(`Updated ${editModal.employeeId} and recorded in Audit History.`);
      setEditModal(null);
      loadDaily();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update attendance.');
    } finally {
      setUpdatingEdit(false);
    }
  };

  const savedCount = rows.filter((r) => Boolean(r.savedRecord)).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily Attendance Entry</h1>
          <p className="text-sm text-slate-500">
            Transfer Get-In and Get-Out times from the physical sign-in book
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-slate-300 shadow-sm">
            <span className="text-xs font-semibold text-slate-500 uppercase">Date:</span>
            <input
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="text-sm font-semibold text-navy-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 bg-indigo-50/70 px-3.5 py-2 rounded-xl border border-indigo-200 shadow-sm">
            <span className="text-xs font-semibold text-indigo-700 uppercase">Count In:</span>
            <input
              type="month"
              value={allocatedMonth}
              onChange={(e) => handleAllocatedMonthChange(e.target.value)}
              className="text-sm font-semibold text-indigo-900 bg-transparent focus:outline-none"
              title="Choose which month this date's attendance and OT should be counted in"
            />
          </div>

          <button
            type="button"
            onClick={fillDefaultTimesForUnsaved}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-navy-50 border border-navy-200 text-navy-900 text-xs font-semibold shadow-sm"
            title="Fill 08:00 - 17:00 for all pending employees"
          >
            <Clock className="w-4 h-4 text-navy-700" />
            Mark Pending 8:00–5:00
          </button>

          <button
            type="button"
            onClick={() => markPendingAsStatus('HOLIDAY')}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-xs font-semibold shadow-sm"
            title="Mark all pending employees as Holiday for this date"
          >
            Mark All Holiday
          </button>

          <button
            type="button"
            onClick={() => setReviewOpen(true)}
            disabled={unsavedEntries.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            Save All Attendance ({unsavedEntries.length})
          </button>
        </div>
      </div>

      {/* Allocation Banner */}
      {dateAllocation && dateAllocation.allocatedMonth !== date.slice(0, 7) && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-900 px-4 py-3 rounded-2xl text-xs font-medium flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Month Allocation Active:</strong> Attendance entered for{' '}
            <strong>{date}</strong> will be counted under{' '}
            <strong>{dateAllocation.allocatedMonth}</strong> reports and calculations.
            {dateAllocation.reason ? ` (${dateAllocation.reason})` : ''}
          </span>
          <button
            type="button"
            onClick={() => handleAllocatedMonthChange(date.slice(0, 7))}
            className="px-2.5 py-1 rounded-lg bg-white border border-indigo-300 text-indigo-800 hover:bg-indigo-100 font-semibold text-[11px]"
          >
            Reset to {date.slice(0, 7)}
          </button>
        </div>
      )}

      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-sm text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-semibold text-slate-700">
            Selected Date: <span className="text-navy-900">{date}</span>
          </span>
          <span className="text-emerald-700 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4" /> Saved: {savedCount} / {rows.length}
          </span>
          {unsavedEntries.length > 0 && (
            <span className="text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> {unsavedEntries.length} Unsaved Change(s)
            </span>
          )}
        </div>
        <div className="text-slate-500">
          Default Break: {settings.defaultBreakMinutes ?? 60}m | Normal:{' '}
          {Math.round((settings.normalWorkingMinutes ?? 480) / 60)}h
        </div>
      </div>

      {/* Search & User-Friendly Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee by ID (PG-001) or Name..."
              className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                title="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex rounded-xl border border-slate-300 overflow-hidden bg-white shrink-0">
            {[
              { value: 'ALL', label: `All (${rows.length})` },
              { value: 'PENDING', label: `Pending (${rows.length - savedCount})` },
              { value: 'SAVED', label: `Saved (${savedCount})` },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setEntryFilter(opt.value)}
                className={`px-3 py-2 text-xs font-semibold transition ${
                  entryFilter === opt.value
                    ? 'bg-navy-800 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 mr-1">Section / Role:</span>
          <button
            type="button"
            onClick={() => setDesignationFilter('ALL')}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
              designationFilter === 'ALL'
                ? 'bg-navy-800 text-white border-navy-800'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            All
          </button>
          {designations.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDesignationFilter(d)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                designationFilter === d
                  ? 'bg-navy-800 text-white border-navy-800'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Entry Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading active employees...</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No active employees found. Add employees first in the Employees module.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">Emp ID</th>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Schedule</th>
                  <th className="px-3 py-3">Quick Fill</th>
                  <th className="px-2 py-3">Get-In</th>
                  <th className="px-2 py-3">Get-Out</th>
                  <th className="px-3 py-3">Working</th>
                  <th className="px-3 py-3">Day</th>
                  <th className="px-3 py-3">OT</th>
                  <th className="px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => {
                  const isSaved = Boolean(row.savedRecord);
                  const isNonTime = NON_TIME_STATUSES.includes(row.status);
                  const rowSchedule = schedules.find((s) => s._id === row.scheduleId) || null;
                  const preview = isSaved
                    ? {
                        workingMinutes: row.savedRecord.workingMinutes,
                        overtimeMinutes: row.savedRecord.overtimeMinutes,
                        resolvedStatus: row.savedRecord.status,
                      }
                    : previewAttendanceCalculation(row, settings, row.employee, rowSchedule);

                  return (
                    <tr
                      key={row.employeeId}
                      className={
                        isSaved
                          ? 'bg-emerald-50/30'
                          : row.isDirty
                          ? 'bg-amber-50/40'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2.5 font-bold text-navy-900 whitespace-nowrap">
                        {row.employeeId}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{row.fullName}</div>
                        <div className="text-[11px] text-slate-500">{row.designation}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        {isSaved ? (
                          <span className="text-xs font-semibold text-navy-800 whitespace-nowrap">
                            {row.savedRecord.scheduleName || 'Default'}
                          </span>
                        ) : (
                          <select
                            value={row.scheduleId}
                            onChange={(e) => updateRow(row.employeeId, { scheduleId: e.target.value })}
                            className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white max-w-[130px]"
                          >
                            <option value="">Default</option>
                            {schedules.map((s) => (
                              <option key={s._id} value={s._id}>
                                {s.name} ({s.startTime}–{s.endTime})
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {!isSaved ? (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              if (val === '8-5') {
                                updateRow(row.employeeId, {
                                  getIn: '08:00',
                                  getOut: '17:00',
                                  breakMinutes: 60,
                                  status: 'PRESENT',
                                });
                              } else if (val === '8-1') {
                                updateRow(row.employeeId, {
                                  getIn: '08:00',
                                  getOut: '13:00',
                                  breakMinutes: 0,
                                  status: 'HALF_DAY',
                                });
                              } else if (val === '1-5') {
                                updateRow(row.employeeId, {
                                  getIn: '13:00',
                                  getOut: '17:00',
                                  breakMinutes: 0,
                                  status: 'HALF_DAY',
                                });
                              } else if (val === '8-6') {
                                updateRow(row.employeeId, {
                                  getIn: '08:00',
                                  getOut: '18:00',
                                  breakMinutes: 60,
                                  status: 'PRESENT',
                                });
                              } else if (val === '8-6.30') {
                                updateRow(row.employeeId, {
                                  getIn: '08:00',
                                  getOut: '18:30',
                                  breakMinutes: 60,
                                  status: 'PRESENT',
                                });
                              } else if (val === 'ABSENT' || val === 'HOLIDAY') {
                                updateRow(row.employeeId, { status: val });
                              }
                            }}
                            className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white font-medium text-slate-700"
                          >
                            <option value="">Quick Fill...</option>
                            <option value="8-5">8:00 – 5:00 (1.0)</option>
                            <option value="8-1">8:00 – 1:00 (0.5)</option>
                            <option value="1-5">1:00 – 5:00 (0.5)</option>
                            <option value="8-6">8:00 – 6:00 (OT)</option>
                            <option value="8-6.30">8:00 – 6:30 (OT)</option>
                            <option value="ABSENT">Absent</option>
                            <option value="HOLIDAY">Holiday</option>
                          </select>
                        ) : (
                          <span className="text-[11px] text-slate-400">Saved</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="time"
                          disabled={isSaved || isNonTime}
                          value={row.getIn}
                          onChange={(e) => updateRow(row.employeeId, { getIn: e.target.value })}
                          className="w-[104px] px-1.5 py-1 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="time"
                          disabled={isSaved || isNonTime}
                          value={row.getOut}
                          onChange={(e) => updateRow(row.employeeId, { getOut: e.target.value })}
                          className="w-[104px] px-1.5 py-1 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-100 disabled:text-slate-500"
                        />
                      </td>
                      <td className="px-3 py-2 font-medium text-slate-800 whitespace-nowrap">
                        {row.isDirty || isSaved ? formatMinutes(preview.workingMinutes) : '-'}
                      </td>
                      <td className="px-3 py-2 font-bold whitespace-nowrap">
                        {row.isDirty || isSaved ? (
                          preview.resolvedStatus === 'PRESENT' ? (
                            <span className="text-emerald-700">1.0</span>
                          ) : preview.resolvedStatus === 'HALF_DAY' ? (
                            <span className="text-teal-700">0.5</span>
                          ) : (
                            <StatusBadge status={preview.resolvedStatus} />
                          )
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-3 py-2 font-semibold text-orange-600 whitespace-nowrap">
                        {row.isDirty || isSaved ? formatMinutes(preview.overtimeMinutes) : '-'}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {isSaved ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-semibold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {row.isDirty ? 'Unsaved' : 'Pending'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Before Saving Modal */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[85vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                Review Attendance Before Saving ({date})
              </h3>
              <button onClick={() => setReviewOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <p className="text-sm text-slate-600 mb-4">
                You are about to save <strong>{unsavedEntries.length}</strong> attendance record(s).
                Please verify the calculated hours below:
              </p>
              <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Emp ID</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">In / Out</th>
                    <th className="px-3 py-2">Working</th>
                    <th className="px-3 py-2">OT</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unsavedEntries.map((r) => {
                    const p = previewAttendanceCalculation(r, settings, r.employee);
                    return (
                      <tr key={r.employeeId}>
                        <td className="px-3 py-2 font-bold">{r.employeeId}</td>
                        <td className="px-3 py-2">{r.fullName}</td>
                        <td className="px-3 py-2">
                          {r.getIn || '-'} / {r.getOut || '-'}
                        </td>
                        <td className="px-3 py-2">{formatMinutes(p.workingMinutes)}</td>
                        <td className="px-3 py-2 text-orange-600 font-semibold">
                          {formatMinutes(p.overtimeMinutes)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={p.resolvedStatus} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={handleBulkSave}
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Confirm & Save All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Saved Record Modal (with Audit Reason) */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                Edit Attendance — {editModal.employeeId} ({date})
              </h3>
              <button onClick={() => setEditModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateExisting} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-navy-800 mb-1">
                  Quick Fill Time Slot
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    if (val === '8-5') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '08:00',
                        getOut: '17:00',
                        breakMinutes: 60,
                        status: 'PRESENT',
                      }));
                    } else if (val === '8-1') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '08:00',
                        getOut: '13:00',
                        breakMinutes: 0,
                        status: 'HALF_DAY',
                      }));
                    } else if (val === '1-5') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '13:00',
                        getOut: '17:00',
                        breakMinutes: 0,
                        status: 'HALF_DAY',
                      }));
                    } else if (val === '8-6') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '08:00',
                        getOut: '18:00',
                        breakMinutes: 60,
                        status: 'PRESENT',
                      }));
                    } else if (val === '8-6.30') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '08:00',
                        getOut: '18:30',
                        breakMinutes: 60,
                        status: 'PRESENT',
                      }));
                    } else if (val === 'ABSENT' || val === 'HOLIDAY') {
                      setEditForm((prev) => ({
                        ...prev,
                        getIn: '',
                        getOut: '',
                        breakMinutes: 0,
                        status: val,
                      }));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-navy-200 bg-navy-50/50 text-sm font-medium text-navy-900"
                >
                  <option value="">Select time slot to auto-fill...</option>
                  <option value="8-5">8:00 – 5:00 (1.0 Full Day)</option>
                  <option value="8-1">8:00 – 1:00 (0.5 Morning Half Day)</option>
                  <option value="1-5">1:00 – 5:00 (0.5 Afternoon Half Day)</option>
                  <option value="8-6">8:00 – 6:00 (1.0 + 1h OT)</option>
                  <option value="8-6.30">8:00 – 6:30 (1.0 + 1.5h OT)</option>
                  <option value="ABSENT">Absent</option>
                  <option value="HOLIDAY">Holiday</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Break (mins)</label>
                  <input
                    type="number"
                    min="0"
                    max="480"
                    disabled={NON_TIME_STATUSES.includes(editForm.status)}
                    value={editForm.breakMinutes}
                    onChange={(e) => setEditForm({ ...editForm, breakMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Get-In</label>
                  <input
                    type="time"
                    disabled={NON_TIME_STATUSES.includes(editForm.status)}
                    value={editForm.getIn}
                    onChange={(e) => setEditForm({ ...editForm, getIn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Get-Out</label>
                  <input
                    type="time"
                    disabled={NON_TIME_STATUSES.includes(editForm.status)}
                    value={editForm.getOut}
                    onChange={(e) => setEditForm({ ...editForm, getOut: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Manual OT Adjustment (mins)
                  </label>
                  <input
                    type="number"
                    value={editForm.manualOtAdjustmentMinutes}
                    onChange={(e) =>
                      setEditForm({ ...editForm, manualOtAdjustmentMinutes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    OT Adjustment Reason
                  </label>
                  <input
                    type="text"
                    value={editForm.manualOtReason}
                    onChange={(e) => setEditForm({ ...editForm, manualOtReason: e.target.value })}
                    placeholder="Required if OT adjusted"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={editForm.remarks}
                  onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-red-700 mb-1">
                  Reason for Modification (Required for Audit Log) *
                </label>
                <textarea
                  rows="2"
                  required
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  placeholder="e.g., Corrected Get-Out time from physical register"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingEdit}
                  className="px-5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {updatingEdit ? 'Updating...' : 'Save Correction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
