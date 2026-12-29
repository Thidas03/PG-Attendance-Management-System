import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CalendarRange,
  RotateCcw,
  CheckSquare,
  Square,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatMinutes } from '../utils/attendanceUtils';
import ConfirmModal from '../components/ConfirmModal';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatYearMonthLabel(ym) {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

function formatShortYearMonth(ym) {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  return `${SHORT_MONTHS[m - 1]} ${y}`;
}

export default function CalendarPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const isAdmin = Boolean(user);

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [calendarData, setCalendarData] = useState({
    days: [],
    allocatedInDays: [],
    totalActiveEmployees: 0,
  });
  const [loading, setLoading] = useState(true);

  // Month Allocation & Date Schedule State (Admin)
  const [selectMode, setSelectMode] = useState(false);
  const [selectedDates, setSelectedDates] = useState([]);
  const [targetMonth, setTargetMonth] = useState(month === 12 ? 1 : month + 1);
  const [targetYear, setTargetYear] = useState(month === 12 ? year + 1 : year);
  const [allocationReason, setAllocationReason] = useState('');
  const [schedules, setSchedules] = useState([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [savingAlloc, setSavingAlloc] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState('');
  const [pendingReset, setPendingReset] = useState(false);

  const loadCalendar = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get('/attendance/monthly', { params: { year, month } }),
      api.get('/schedules', { params: { activeOnly: true } }).catch(() => ({ data: { schedules: [] } })),
    ])
      .then(([calRes, schedRes]) => {
        setCalendarData(calRes.data);
        setSchedules(schedRes.data.schedules || []);
      })
      .catch(() => {
        toast.error('Failed to load calendar data. Please ensure the backend server is running.');
      })
      .finally(() => setLoading(false));
  }, [year, month, toast]);

  useEffect(() => {
    loadCalendar();
    setSelectedDates([]);
    const nextM = month === 12 ? 1 : month + 1;
    const nextY = month === 12 ? year + 1 : year;
    setTargetMonth(nextM);
    setTargetYear(nextY);
  }, [year, month, loadCalendar]);

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const toggleDateSelection = (dateStr) => {
    setSelectedDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr].sort()
    );
  };

  const applyAllocation = async (resetToActual = false) => {
    if (selectedDates.length === 0) return;
    setSavingAlloc(true);
    try {
      const allocatedMonth = resetToActual
        ? null
        : `${targetYear}-${String(targetMonth).padStart(2, '0')}`;

      const res = await api.post('/attendance/allocate-month', {
        dates: selectedDates,
        allocatedMonth,
        reason: allocationReason.trim(),
      });
      toast.success(res.data.message);
      setConfirmOpen(false);
      setSelectedDates([]);
      setAllocationReason('');
      loadCalendar();
    } catch (err) {
      const msg =
        err.response?.status === 404
          ? 'Server route not found. Please restart the backend server (stop-pathumi.bat then start-pathumi.bat).'
          : err.response?.data?.message || 'Failed to update month allocation.';
      toast.error(msg);
    } finally {
      setSavingAlloc(false);
    }
  };

  const handleRequestAllocation = (resetToActual = false) => {
    if (selectedDates.length === 0) {
      toast.error('Please select at least one date on the calendar.');
      return;
    }

    const selectedDayObjs = calendarData.days.filter((d) => selectedDates.includes(d.date));
    const hasExistingAttendance = selectedDayObjs.some((d) => d.totalRecorded > 0);

    if (hasExistingAttendance) {
      setPendingReset(resetToActual);
      const actionLabel = resetToActual
        ? 'reset the attendance month allocation to the actual calendar month'
        : `allocate attendance to ${MONTHS[targetMonth - 1]} ${targetYear}`;
      setConfirmMessage(
        `One or more selected dates already have saved attendance records. Are you sure you want to ${actionLabel} for ${selectedDates.length} date(s)?`
      );
      setConfirmOpen(true);
    } else {
      applyAllocation(resetToActual);
    }
  };

  const handleAssignScheduleToDates = async (clear = false) => {
    if (selectedDates.length === 0) {
      toast.error('Please select at least one date on the calendar.');
      return;
    }
    setSavingAlloc(true);
    try {
      const res = await api.post('/attendance/assign-schedule', {
        dates: selectedDates,
        scheduleId: clear ? null : selectedScheduleId || null,
      });
      toast.success(res.data.message);
      loadCalendar();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to assign schedule.');
    } finally {
      setSavingAlloc(false);
    }
  };

  const firstDayOffset = new Date(year, month - 1, 1).getDay();
  const blanks = Array.from({ length: firstDayOffset });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance Calendar</h1>
          <p className="text-sm text-slate-500">
            {selectMode
              ? 'Select one or more dates to allocate them to another attendance month'
              : 'Click any date to view or enter attendance records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setSelectMode((v) => !v);
                setSelectedDates([]);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                selectMode
                  ? 'bg-navy-900 text-white border-navy-900'
                  : 'bg-white text-navy-900 border-navy-200 hover:bg-navy-50'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              {selectMode ? 'Exit Allocation Mode' : 'Allocate Month'}
            </button>
          )}

          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm">
            <button
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="min-w-[150px] text-center font-bold text-navy-900">
              {MONTHS[month - 1]} {year}
            </span>
            <button
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
              aria-label="Next month"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Month Allocation Panel (Admin Select Mode) */}
      {isAdmin && selectMode && (
        <div className="bg-white rounded-2xl p-5 border-2 border-navy-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-navy-900">
                Attendance Month Allocation ({selectedDates.length} date(s) selected)
              </h3>
              <p className="text-xs text-slate-500">
                Selected:{' '}
                {selectedDates.length > 0
                  ? selectedDates.join(', ')
                  : 'Click dates on the calendar below'}
              </p>
            </div>
            {selectedDates.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedDates([])}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear Selection
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-navy-900">Allocate To Month:</span>
              <select
                value={targetMonth}
                onChange={(e) => setTargetMonth(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="2020"
                max="2099"
                value={targetYear}
                onChange={(e) => setTargetYear(Number(e.target.value))}
                className="w-24 px-3 py-1.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
              />
            </div>

            <input
              type="text"
              value={allocationReason}
              onChange={(e) => setAllocationReason(e.target.value)}
              placeholder="Optional reason (e.g., Counted in Dec payroll)"
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
            />

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={selectedDates.length === 0 || savingAlloc}
                onClick={() => handleRequestAllocation(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Actual Month
              </button>
              <button
                type="button"
                disabled={selectedDates.length === 0 || savingAlloc}
                onClick={() => handleRequestAllocation(false)}
                className="px-4 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingAlloc ? 'Applying...' : 'Apply Allocation'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
            <span className="text-xs font-semibold text-slate-700">
              Assign Schedule to Selected Date(s):
            </span>
            <select
              value={selectedScheduleId}
              onChange={(e) => setSelectedScheduleId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white font-medium"
            >
              <option value="">-- Select Schedule --</option>
              {schedules.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.startTime}–{s.endTime})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={selectedDates.length === 0 || !selectedScheduleId || savingAlloc}
              onClick={() => handleAssignScheduleToDates(false)}
              className="px-3.5 py-1.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              Assign Schedule
            </button>
            <button
              type="button"
              disabled={selectedDates.length === 0 || savingAlloc}
              onClick={() => handleAssignScheduleToDates(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              Clear Schedule
            </button>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-600 bg-white px-4 py-3 rounded-2xl border border-slate-200">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Present
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Absent
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Holiday
        </span>
        <span className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
            → Month
          </span>{' '}
          Allocated to Another Month
        </span>
      </div>

      {/* Allocated Dates From Other Months (Counted in This Month) */}
      {calendarData.allocatedInDays?.length > 0 && (
        <div className="bg-indigo-50/70 rounded-2xl border border-indigo-200 p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-indigo-950">
                Allocated Dates Counted in {MONTHS[month - 1]} {year} ({calendarData.allocatedInDays.length})
              </h3>
              <p className="text-xs text-indigo-700">
                These dates were worked in another month and allocated here. Click a date to view or edit its attendance.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {calendarData.allocatedInDays.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => navigate(`/attendance?date=${d.date}`)}
                className="bg-white p-3.5 rounded-xl border border-indigo-200 hover:border-indigo-500 shadow-sm text-left flex flex-col gap-2 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{d.date}</span>
                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                    From {formatShortYearMonth(d.date.slice(0, 7))}
                  </span>
                </div>
                {d.scheduleName && (
                  <span className="inline-block w-fit px-1.5 py-0.5 rounded bg-navy-100 text-navy-800 text-[10px] font-semibold">
                    {d.scheduleName}
                  </span>
                )}
                {d.totalRecorded > 0 ? (
                  <div className="flex flex-wrap gap-2.5 text-[11px] font-semibold">
                    {d.present > 0 && <span className="text-emerald-700">P: {d.present}</span>}
                    {d.absent > 0 && <span className="text-red-600">A: {d.absent}</span>}
                    {d.holiday > 0 && <span className="text-purple-600">H: {d.holiday}</span>}
                    {d.totalOvertimeMinutes > 0 && (
                      <span className="text-orange-600">OT: {formatMinutes(d.totalOvertimeMinutes)}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">No entries yet — click to mark</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-bold uppercase text-slate-500">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-2">
              {w}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-500 text-sm">Loading calendar...</div>
        ) : (
          <div className="grid grid-cols-7 gap-2">
            {blanks.map((_, i) => (
              <div key={`blank-${i}`} className="h-28 rounded-xl bg-slate-50/60" />
            ))}
            {calendarData.days.map((d) => {
              const dayNum = Number(d.date.split('-')[2]);
              const isSelected = selectedDates.includes(d.date);
              const isComplete =
                calendarData.totalActiveEmployees > 0 &&
                d.totalRecorded >= calendarData.totalActiveEmployees;

              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() =>
                    selectMode
                      ? toggleDateSelection(d.date)
                      : navigate(`/attendance?date=${d.date}`)
                  }
                  className={`h-28 p-2 rounded-xl border text-left flex flex-col justify-between transition ${
                    isSelected
                      ? 'border-navy-800 bg-navy-50 ring-2 ring-navy-500/40'
                      : d.isAllocatedToOtherMonth
                      ? 'border-indigo-300 bg-indigo-50/30 hover:border-indigo-500'
                      : 'border-slate-200 hover:border-navy-500 hover:bg-navy-50/30'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-bold text-slate-800">{dayNum}</span>
                    {selectMode ? (
                      isSelected ? (
                        <CheckSquare className="w-4 h-4 text-navy-800" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-300" />
                      )
                    ) : (
                      isComplete && (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600"
                          title="All active employees recorded"
                        />
                      )
                    )}
                  </div>

                  {d.isAllocatedToOtherMonth && (
                    <span
                      className="inline-block px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold truncate max-w-full"
                      title={`Allocated to ${formatYearMonthLabel(d.allocatedMonth)}${
                        d.allocationReason ? ` (${d.allocationReason})` : ''
                      }`}
                    >
                      → {formatShortYearMonth(d.allocatedMonth)}
                    </span>
                  )}

                  {d.scheduleName && (
                    <span className="inline-block px-1.5 py-0.5 rounded bg-navy-100 text-navy-800 text-[10px] font-semibold truncate max-w-full">
                      {d.scheduleName}
                    </span>
                  )}

                  {d.totalRecorded > 0 ? (
                    <div className="space-y-0.5 text-[11px] font-semibold leading-tight">
                      {d.present > 0 && <div className="text-emerald-700">P: {d.present}</div>}
                      {d.absent > 0 && <div className="text-red-600">A: {d.absent}</div>}
                      {d.holiday > 0 && <div className="text-purple-600">H: {d.holiday}</div>}
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-400">No entries</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Confirm Month Allocation Change"
        message={confirmMessage}
        confirmText="Confirm Change"
        loading={savingAlloc}
        onConfirm={() => applyAllocation(pendingReset)}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
