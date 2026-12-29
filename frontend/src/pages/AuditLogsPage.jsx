import { useEffect, useState, useCallback } from 'react';
import { History, Search } from 'lucide-react';
import api from '../services/api';
import { formatMinutes } from '../utils/attendanceUtils';

export default function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [employeeId, setEmployeeId] = useState('');
  const [date, setDate] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/audit-logs', {
        params: {
          employeeId: employeeId || undefined,
          date: date || undefined,
        },
      });
      setLogs(res.data.logs || []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [employeeId, date]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Audit History</h1>
        <p className="text-sm text-slate-500">
          Complete modification trail for all attendance corrections
        </p>
      </div>

      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            placeholder="Filter by Employee ID (e.g., PG001)..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
        />
        {(employeeId || date) && (
          <button
            onClick={() => {
              setEmployeeId('');
              setDate('');
            }}
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading audit history...</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-sm flex flex-col items-center">
            <History className="w-8 h-8 mb-2 opacity-50" />
            No attendance modifications have been recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Modified At</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Att. Date</th>
                  <th className="px-4 py-3">Previous (In/Out/OT)</th>
                  <th className="px-4 py-3">New (In/Out/OT)</th>
                  <th className="px-4 py-3">Changed By</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {new Date(log.changedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-navy-900">
                      {log.employeeId} {log.employeeName ? `— ${log.employeeName}` : ''}
                    </td>
                    <td className="px-4 py-3 font-medium">{log.attendanceDate}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.actionType === 'MONTH_ALLOCATION'
                        ? `Month: ${log.previousValues?.attendanceMonth || '-'}`
                        : `${log.previousValues?.getIn || '-'} / ${
                            log.previousValues?.getOut || '-'
                          } (${formatMinutes(log.previousValues?.overtimeMinutes)}) [${
                            log.previousValues?.status
                          }]`}
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700">
                      {log.actionType === 'MONTH_ALLOCATION'
                        ? `Month: ${log.newValues?.attendanceMonth || '-'}`
                        : `${log.newValues?.getIn || '-'} / ${
                            log.newValues?.getOut || '-'
                          } (${formatMinutes(log.newValues?.overtimeMinutes)}) [${
                            log.newValues?.status
                          }]`}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{log.changedByName}</td>
                    <td className="px-4 py-3 text-slate-700">{log.reason}</td>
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
