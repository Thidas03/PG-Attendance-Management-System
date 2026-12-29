import { useEffect, useState, useCallback } from 'react';
import { DatabaseBackup, RotateCcw, PlusCircle, HardDrive, FolderOpen, Download, Upload } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import ConfirmModal from '../components/ConfirmModal';

export default function BackupsPage() {
  const toast = useToast();
  const [backups, setBackups] = useState([]);
  const [backupDir, setBackupDir] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/backups');
      setBackups(res.data.backups || []);
      setBackupDir(res.data.backupDirectory || '');
    } catch {
      toast.error('Failed to load backups.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const res = await api.post('/backups');
      toast.success(res.data.message);
      loadBackups();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Backup failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadJson = (b) => {
    const blob = new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.name}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const snapshot = parsed.snapshot || parsed;
      if (!snapshot || (!Array.isArray(snapshot.employees) && !Array.isArray(snapshot.attendance))) {
        toast.error('Invalid backup JSON file. Select a file downloaded from Backup & Restore.');
        return;
      }

      // Restore directly to localStorage first to avoid quota issues
      localStorage.setItem('pg_ls_employees', JSON.stringify(snapshot.employees || []));
      localStorage.setItem('pg_ls_attendance', JSON.stringify(snapshot.attendance || []));
      if (snapshot.worksettings) {
        localStorage.setItem('pg_ls_settings', JSON.stringify(snapshot.worksettings));
      }
      if (Array.isArray(snapshot.users) && snapshot.users.length > 0) {
        localStorage.setItem('pg_ls_users', JSON.stringify(snapshot.users));
        const currentToken = localStorage.getItem('pg_token');
        if (!snapshot.users.some((u) => u._id === currentToken && u.isActive)) {
          const nextUser =
            snapshot.users.find((u) => u.role === 'ADMIN' && u.isActive) ||
            snapshot.users.find((u) => u.isActive) ||
            snapshot.users[0];
          if (nextUser?._id) {
            localStorage.setItem('pg_token', nextUser._id);
          }
        }
      }
      localStorage.setItem('pg_ls_audit_logs', JSON.stringify(snapshot.auditlogs || []));
      localStorage.setItem('pg_ls_allocations', JSON.stringify(snapshot.dateallocations || []));
      if (Array.isArray(snapshot.schedules) && snapshot.schedules.length > 0) {
        localStorage.setItem('pg_ls_schedules', JSON.stringify(snapshot.schedules));
      }

      // Best-effort: save imported record into backup list (skip if storage is tight)
      try {
        const backups = JSON.parse(localStorage.getItem('pg_ls_backups') || '[]');
        const name = parsed.name || `imported_backup_${Date.now()}`;
        const filtered = backups.filter((x) => x.name !== name);
        filtered.unshift({
          name,
          createdAt: parsed.createdAt || new Date().toISOString(),
          triggerType: 'IMPORTED',
          counts: parsed.counts || {
            employees: (snapshot.employees || []).length,
            attendance: (snapshot.attendance || []).length,
            users: (snapshot.users || []).length,
            auditlogs: (snapshot.auditlogs || []).length,
          },
          snapshot,
        });
        localStorage.setItem('pg_ls_backups', JSON.stringify(filtered.slice(0, 5)));
      } catch {
        // Ignore quota limit when caching backup history entry
      }

      toast.success(`Restored successfully from "${file.name}".`);
      loadBackups();
    } catch (err) {
      toast.error(err?.message ? `Failed to import backup: ${err.message}` : 'Failed to import backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await api.post('/backups/restore', { backupName: restoreTarget.name });
      toast.success(res.data.message);
      setRestoreTarget(null);
      loadBackups();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Restore failed.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Local Backup & Restore</h1>
          <p className="text-sm text-slate-500">
            Protect Pathumi Garment attendance data with local backups
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-semibold shadow-sm cursor-pointer">
            <Upload className="w-4 h-4" />
            Import Backup (.json)
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
          </label>
          <button
            onClick={handleCreateBackup}
            disabled={creating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold shadow-sm disabled:opacity-50"
          >
            <PlusCircle className="w-4 h-4" />
            {creating ? 'Creating Backup...' : 'Create Manual Backup Now'}
          </button>
        </div>
      </div>

      {/* Location & USB Instructions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2.5 text-navy-900 font-semibold text-sm mb-2">
            <FolderOpen className="w-5 h-5" />
            Local Backup Folder
          </div>
          <p className="text-xs text-slate-600 mb-2">
            Backups are stored separately from the active MongoDB database directory:
          </p>
          <code className="block p-2.5 rounded-xl bg-slate-100 text-xs text-slate-800 break-all">
            {backupDir || 'backups/'}
          </code>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2.5 text-navy-900 font-semibold text-sm mb-2">
            <HardDrive className="w-5 h-5" />
            How to Copy Backups to an External USB Drive
          </div>
          <ol className="text-xs text-slate-600 space-y-1 list-decimal list-inside">
            <li>Insert your USB flash drive into the Windows computer.</li>
            <li>Open File Explorer and navigate to the backup folder shown on the left.</li>
            <li>Copy the latest <code className="font-semibold">pathumi_backup_...</code> folder.</li>
            <li>Paste it onto your USB drive and safely eject the drive.</li>
          </ol>
        </div>
      </div>

      {/* Backups List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">Available Local Backups</h3>
        </div>
        {loading ? (
          <div className="p-12 text-center text-slate-500 text-sm">Loading backups...</div>
        ) : backups.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-sm flex flex-col items-center">
            <DatabaseBackup className="w-8 h-8 mb-2 opacity-50" />
            No backups created yet. Click "Create Manual Backup Now" to create your first backup.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Backup Name</th>
                  <th className="px-4 py-3">Created At</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Records Included</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {backups.map((b) => (
                  <tr key={b.name} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-navy-900">{b.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(b.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {b.triggerType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      Employees: {b.counts?.employees ?? 0} | Attendance: {b.counts?.attendance ?? 0}{' '}
                      | Users: {b.counts?.users ?? 0} | Audit: {b.counts?.auditlogs ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {b.snapshot && (
                        <button
                          onClick={() => handleDownloadJson(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      )}
                      <button
                        onClick={() => setRestoreTarget(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Confirm Database Restore"
        message={`Are you sure you want to restore the database from "${restoreTarget?.name}"? A safety backup of the current data will be created automatically before restoring.`}
        confirmText="Restore Database"
        danger
        loading={restoring}
        onConfirm={handleConfirmRestore}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
}
