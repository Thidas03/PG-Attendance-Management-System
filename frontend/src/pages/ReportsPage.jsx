import { useEffect, useState, useCallback } from 'react';
import { FileDown, FileSpreadsheet, Printer, Building2, User } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatMinutes } from '../utils/attendanceUtils';
import {
  exportCompanyReportPDF,
  exportCompanyReportExcel,
  exportEmployeeReportPDF,
  exportEmployeeReportExcel,
} from '../utils/exportUtils';
import StatusBadge from '../components/StatusBadge';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function ReportsPage() {
  const toast = useToast();
  const now = new Date();

  const [tab, setTab] = useState('company'); // 'company' | 'employee'
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [department, setDepartment] = useState('ALL');
  const [includeInactive, setIncludeInactive] = useState(false);

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');

  const [companyReport, setCompanyReport] = useState(null);
  const [employeeReport, setEmployeeReport] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/employees/departments'), api.get('/employees')])
      .then(([deptRes, empRes]) => {
        setDepartments(deptRes.data.departments || []);
        const list = empRes.data.employees || [];
        setEmployees(list);
        if (list.length > 0 && !selectedEmployeeId) {
          setSelectedEmployeeId(list[0].employeeId);
        }
      })
      .catch(() => {});
  }, [selectedEmployeeId]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'company') {
        const res = await api.get('/reports/monthly', {
          params: { year, month, department, includeInactive },
        });
        setCompanyReport(res.data);
      } else if (selectedEmployeeId) {
        const res = await api.get(`/reports/employee/${selectedEmployeeId}`, {
          params: { year, month },
        });
        setEmployeeReport(res.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate report.');
    } finally {
      setLoading(false);
    }
  }, [tab, year, month, department, includeInactive, selectedEmployeeId, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExportPDF = () => {
    if (tab === 'company' && companyReport) {
      exportCompanyReportPDF(companyReport);
    } else if (tab === 'employee' && employeeReport) {
      exportEmployeeReportPDF(employeeReport);
    }
  };

  const handleExportExcel = async () => {
    if (tab === 'company' && companyReport) {
      await exportCompanyReportExcel(companyReport);
    } else if (tab === 'employee' && employeeReport) {
      await exportEmployeeReportExcel(employeeReport);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Monthly Attendance Reports</h1>
          <p className="text-sm text-slate-500">
            Generate, print, and export monthly attendance & overtime summaries
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportPDF}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold shadow-sm"
          >
            <FileDown className="w-4 h-4 text-red-600" />
            Export PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export Excel
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold shadow-sm"
          >
            <Printer className="w-4 h-4" />
            Print Report
          </button>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-4 no-print">
        <div className="flex gap-2 border-b border-slate-200 pb-3">
          <button
            onClick={() => setTab('company')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === 'company'
                ? 'bg-navy-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Company Monthly Report
          </button>
          <button
            onClick={() => setTab('employee')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === 'employee'
                ? 'bg-navy-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <User className="w-4 h-4" />
            Individual Employee Report
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>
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
            className="w-24 px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          />

          {tab === 'company' ? (
            <>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 ml-2">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Include Inactive Employees
              </label>
            </>
          ) : (
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white min-w-[240px]"
            >
              {employees.map((e) => (
                <option key={e.employeeId} value={e.employeeId}>
                  {e.employeeId} — {e.fullName} ({e.status})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Report Content */}
      {loading ? (
        <div className="bg-white rounded-2xl p-12 text-center text-slate-500 text-sm border border-slate-200">
          Generating report...
        </div>
      ) : tab === 'company' && companyReport ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 space-y-4">
            <h2 className="text-lg font-bold text-navy-900">
              Pathumi Garment — Monthly Attendance Report ({MONTHS[month - 1]} {year})
            </h2>
            {companyReport.allocatedOtherMonthDates?.length > 0 && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
                <strong>Includes Allocated Dates from Other Months:</strong>{' '}
                {companyReport.allocatedOtherMonthDates.join(', ')} (physically worked in another
                month and allocated to {MONTHS[month - 1]} {year}).
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-navy-50 border border-navy-100">
                <p className="text-[11px] font-semibold text-navy-700 uppercase">Employees</p>
                <p className="text-xl font-bold text-navy-900">{companyReport.totals.totalEmployees}</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <p className="text-[11px] font-semibold text-emerald-700 uppercase">Total Working Days</p>
                <p className="text-xl font-bold text-emerald-800">{companyReport.totals.totalWorkingDays}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] font-semibold text-slate-600 uppercase">Total Working Hrs</p>
                <p className="text-xl font-bold text-slate-900">
                  {formatMinutes(companyReport.totals.totalWorkingMinutes)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-100">
                <p className="text-[11px] font-semibold text-orange-700 uppercase">Total OT Hrs</p>
                <p className="text-xl font-bold text-orange-700">
                  {formatMinutes(companyReport.totals.totalOvertimeMinutes)}
                </p>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Working Days</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">Half Day</th>
                  <th className="px-4 py-3">Leave</th>
                  <th className="px-4 py-3">Missing</th>
                  <th className="px-4 py-3">Working Hrs</th>
                  <th className="px-4 py-3">OT Hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companyReport.rows.map((r) => (
                  <tr key={r.employeeId} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-navy-900">{r.employeeId}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.fullName}</td>
                    <td className="px-4 py-3 font-bold text-navy-800">{r.totalWorkingDays}</td>
                    <td className="px-4 py-3 text-emerald-700 font-semibold">{r.presentDays}</td>
                    <td className="px-4 py-3 text-red-600 font-semibold">{r.absentDays}</td>
                    <td className="px-4 py-3 text-teal-700">{r.halfDays}</td>
                    <td className="px-4 py-3 text-blue-600">{r.leaveDays}</td>
                    <td className="px-4 py-3 text-amber-600">{r.missingDays}</td>
                    <td className="px-4 py-3 font-medium">{formatMinutes(r.totalWorkingMinutes)}</td>
                    <td className="px-4 py-3 font-bold text-orange-600">
                      {formatMinutes(r.totalOvertimeMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'employee' && employeeReport ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-lg font-bold text-navy-900">
              {employeeReport.employee.employeeId} — {employeeReport.employee.fullName} (
              {MONTHS[month - 1]} {year})
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {employeeReport.employee.designation} • {employeeReport.employee.department}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Get-In</th>
                  <th className="px-4 py-3">Get-Out</th>
                  <th className="px-4 py-3">Working Hrs</th>
                  <th className="px-4 py-3">OT Hrs</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {employeeReport.dailyBreakdown.map((d) => (
                  <tr
                    key={d.date}
                    className={
                      d.isAllocatedFromOtherMonth
                        ? 'bg-indigo-50/40 hover:bg-indigo-50/70'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-4 py-2.5 font-medium text-slate-800">
                      <div>{d.date}</div>
                      {d.isAllocatedFromOtherMonth && (
                        <span className="text-[10px] font-bold text-indigo-700">
                          Worked {d.date.slice(0, 7)} → Allocated {MONTHS[month - 1]} {year}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-navy-800 font-semibold">
                      {d.scheduleName || '-'}
                    </td>
                    <td className="px-4 py-2.5">{d.getIn || '-'}</td>
                    <td className="px-4 py-2.5">{d.getOut || '-'}</td>
                    <td className="px-4 py-2.5">{formatMinutes(d.workingMinutes)}</td>
                    <td className="px-4 py-2.5 font-semibold text-orange-600">
                      {formatMinutes(d.overtimeMinutes)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{d.remarks || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap gap-6 text-xs font-semibold text-slate-700">
            <span className="text-navy-900">Working Days: {employeeReport.summary.totalWorkingDays}</span>
            <span>Present: {employeeReport.summary.presentDays}</span>
            <span>Absent: {employeeReport.summary.absentDays}</span>
            <span>Half Days: {employeeReport.summary.halfDays}</span>
            <span>Leave: {employeeReport.summary.leaveDays}</span>
            <span>Total Working: {formatMinutes(employeeReport.summary.totalWorkingMinutes)}</span>
            <span className="text-orange-600">
              Total OT: {formatMinutes(employeeReport.summary.totalOvertimeMinutes)}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
