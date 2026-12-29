import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, User, Calendar, Clock } from 'lucide-react';
import api from '../services/api';
import { formatMinutes } from '../utils/attendanceUtils';
import StatusBadge from '../components/StatusBadge';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [filterType, setFilterType] = useState('allocated'); // 'allocated' | 'actual' | 'range'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = { year, month, filterType };
    if (filterType === 'range' && startDate && endDate) {
      params.startDate = startDate;
      params.endDate = endDate;
    }
    api
      .get(`/employees/${id}`, { params })
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [id, year, month, filterType, startDate, endDate]);

  if (loading) {
    return <div className="p-12 text-center text-slate-500 text-sm">Loading profile...</div>;
  }

  if (!data?.employee) {
    return (
      <div className="p-12 text-center">
        <p className="text-slate-600 mb-4">Employee not found.</p>
        <Link to="/employees" className="text-navy-700 font-semibold hover:underline">
          ← Back to Employees
        </Link>
      </div>
    );
  }

  const { employee, summary, attendanceRecords } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <Link
          to="/employees"
          className="inline-flex items-center gap-2 text-sm font-semibold text-navy-700 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Employees
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white font-medium"
          >
            <option value="allocated">Allocated Month</option>
            <option value="actual">Actual Work Month</option>
            <option value="range">Date Range</option>
          </select>
          {filterType === 'range' ? (
            <>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
            </>
          ) : (
            <>
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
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
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
            </>
          )}
        </div>
      </div>

      {/* Employee Card */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-navy-900 text-white flex items-center justify-center">
            <User className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-slate-900">{employee.fullName}</h1>
              <StatusBadge status={employee.status} />
            </div>
            <p className="text-sm text-slate-600 mt-0.5">
              <span className="font-semibold text-navy-800">{employee.employeeId}</span> •{' '}
              {employee.designation} • {employee.department}
            </p>
          </div>
        </div>
        <div className="text-left md:text-right">
          <p className="text-xs text-slate-500 uppercase font-semibold">Daily Normal Hours</p>
          <p className="text-lg font-bold text-navy-900">
            {employee.dailyWorkingHours ? `${employee.dailyWorkingHours} hrs (Custom)` : 'Company Default'}
          </p>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500">Working Days</p>
          <p className="text-2xl font-bold text-navy-900 mt-1">{summary.totalWorkingDays ?? summary.presentDays}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500">Present</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{summary.presentDays}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500">Absent</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{summary.absentDays}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500">Half Days</p>
          <p className="text-2xl font-bold text-teal-700 mt-1">{summary.halfDays}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500">Leave</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{summary.leaveDays}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Working Hrs
          </p>
          <p className="text-xl font-bold text-navy-900 mt-1">
            {formatMinutes(summary.totalWorkingMinutes)}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> OT Hrs
          </p>
          <p className="text-xl font-bold text-orange-600 mt-1">
            {formatMinutes(summary.totalOvertimeMinutes)}
          </p>
        </div>
      </div>

      {/* Attendance History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            Attendance History — {MONTHS[month - 1]} {year}
          </h3>
        </div>
        {attendanceRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No attendance records found for this month.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Allocated Month</th>
                  <th className="px-4 py-3">Get-In</th>
                  <th className="px-4 py-3">Get-Out</th>
                  <th className="px-4 py-3">Break</th>
                  <th className="px-4 py-3">Working Hrs</th>
                  <th className="px-4 py-3">OT Hrs</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendanceRecords.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">{r.date}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          (r.attendanceMonth || r.date.slice(0, 7)) !== r.date.slice(0, 7)
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.attendanceMonth || r.date.slice(0, 7)}
                      </span>
                    </td>
                    <td className="px-4 py-3">{r.getIn || '-'}</td>
                    <td className="px-4 py-3">{r.getOut || '-'}</td>
                    <td className="px-4 py-3">{r.breakMinutes}m</td>
                    <td className="px-4 py-3 font-medium">{formatMinutes(r.workingMinutes)}</td>
                    <td className="px-4 py-3 font-semibold text-orange-600">
                      {formatMinutes(r.overtimeMinutes)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-500">{r.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
