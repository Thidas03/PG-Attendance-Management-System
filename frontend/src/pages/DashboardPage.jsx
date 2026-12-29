import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  ClipboardPlus,
  UserPlus,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatMinutes } from '../utils/attendanceUtils';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard/summary')
      .then((res) => setData(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-navy-800" />
      </div>
    );
  }

  const stats = data?.stats || {
    totalActiveEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    totalOvertimeMinutesThisMonth: 0,
  };
  const todayOverview = data?.todayOverview || {};
  const monthOverview = data?.monthOverview || {};
  const chartData = data?.chartData || [];
  const recentEntries = data?.recentEntries || [];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Overview for {todayOverview.date || 'Today'} — Pathumi Garment
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/attendance"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold shadow-sm transition"
          >
            <ClipboardPlus className="w-4 h-4" />
            Quick Add Attendance
          </Link>
          {user?.role === 'ADMIN' && (
            <Link
              to="/employees?add=true"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-navy-900 border border-slate-300 text-sm font-semibold shadow-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              Add Employee
            </Link>
          )}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Employees
            </span>
            <div className="p-2.5 rounded-xl bg-navy-50 text-navy-700">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{stats.totalActiveEmployees}</p>
          <p className="mt-1 text-xs text-slate-500">Currently active workforce</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Present Today
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-700">{stats.presentToday}</p>
          <p className="mt-1 text-xs text-slate-500">
            Includes full & half days ({todayOverview.totalRecorded || 0} recorded)
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Absent Today
            </span>
            <div className="p-2.5 rounded-xl bg-red-50 text-red-600">
              <UserX className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-red-600">{stats.absentToday}</p>
          <p className="mt-1 text-xs text-slate-500">
            Leave: {todayOverview.leave || 0} | Missing: {todayOverview.missing || 0}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              OT Hours This Month
            </span>
            <div className="p-2.5 rounded-xl bg-orange-50 text-orange-600">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-orange-600">
            {formatMinutes(stats.totalOvertimeMinutesThisMonth)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total working: {formatMinutes(monthOverview.totalWorkingMinutes || 0)}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Attendance Trend (Recent Days)</h3>
          <p className="text-xs text-slate-500 mb-4">Present vs Absent vs Leave</p>
          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-sm">
              <Calendar className="w-8 h-8 mb-2 opacity-50" />
              No attendance data recorded this month yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="present" name="Present" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="absent" name="Absent" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="leave" name="Leave" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Overtime Summary (Hours)</h3>
          <p className="text-xs text-slate-500 mb-4">Daily total overtime hours this month</p>
          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-400 text-sm">
              <Clock className="w-8 h-8 mb-2 opacity-50" />
              No overtime data recorded this month yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="otHours"
                    name="OT Hours"
                    stroke="#ea580c"
                    fill="#ffedd5"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Month Summary + Recent Entries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900 mb-4">Current Month Overview</h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Present Days</span>
              <span className="font-semibold text-emerald-700">{monthOverview.presentDays || 0}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Half Days</span>
              <span className="font-semibold text-teal-700">{monthOverview.halfDays || 0}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Absent Days</span>
              <span className="font-semibold text-red-600">{monthOverview.absentDays || 0}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Total Leave Days</span>
              <span className="font-semibold text-blue-600">{monthOverview.leaveDays || 0}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-600">Missing Time Entries</span>
              <span className="font-semibold text-amber-600">{monthOverview.missingDays || 0}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Attendance Entries</h3>
            <Link to="/attendance" className="text-xs font-semibold text-navy-700 hover:underline">
              Go to Daily Entry →
            </Link>
          </div>
          {recentEntries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No attendance records entered yet. Click "Quick Add Attendance" to get started.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Employee</th>
                    <th className="py-2.5 pr-3">In / Out</th>
                    <th className="py-2.5 pr-3">Working</th>
                    <th className="py-2.5 pr-3">OT</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentEntries.map((r) => (
                    <tr key={r._id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-700">{r.date}</td>
                      <td className="py-2.5 pr-3">
                        <span className="font-semibold text-navy-900">{r.employeeId}</span>
                        <span className="text-slate-600 ml-1.5">{r.employee?.fullName}</span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {r.getIn || '-'} / {r.getOut || '-'}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {formatMinutes(r.workingMinutes)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-orange-600">
                        {formatMinutes(r.overtimeMinutes)}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
