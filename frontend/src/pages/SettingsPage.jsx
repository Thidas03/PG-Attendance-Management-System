import { useEffect, useState, useCallback } from 'react';
import { Save, UserPlus, Shield, KeyRound, X } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/StatusBadge';

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

export default function SettingsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('work'); // 'work' | 'users'
  const [settings, setSettings] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [users, setUsers] = useState([]);
  const [userModal, setUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    username: '',
    password: '',
    role: 'ATTENDANCE_STAFF',
  });
  const [passwordModal, setPasswordModal] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [sRes, uRes] = await Promise.all([api.get('/settings'), api.get('/users')]);
      setSettings(sRes.data.settings);
      setUsers(uRes.data.users || []);
    } catch {
      toast.error('Failed to load settings.');
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleWorkingDay = (dayId) => {
    setSettings((prev) => {
      const exists = prev.workingDays.includes(dayId);
      const next = exists
        ? prev.workingDays.filter((d) => d !== dayId)
        : [...prev.workingDays, dayId];
      return { ...prev, workingDays: next };
    });
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await api.put('/settings', {
        companyName: settings.companyName,
        country: settings.country,
        timezone: settings.timezone,
        normalWorkingMinutes: Number(settings.normalWorkingMinutes),
        defaultBreakMinutes: Number(settings.defaultBreakMinutes),
        workingDays: settings.workingDays,
        normalStartTime: settings.normalStartTime,
        normalEndTime: settings.normalEndTime,
        otCalculationMethod: settings.otCalculationMethod,
        otRoundingRule: settings.otRoundingRule,
        autoBackupEnabled: settings.autoBackupEnabled,
        autoBackupTime: settings.autoBackupTime,
        backupRetentionCount: Number(settings.backupRetentionCount),
      });
      toast.success('Work & company settings saved successfully.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      toast.success(`User "${newUser.username}" created.`);
      setUserModal(false);
      setNewUser({ name: '', username: '', password: '', role: 'ATTENDANCE_STAFF' });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create user.');
    }
  };

  const handleUpdateUser = async (userId, patch) => {
    try {
      await api.put(`/users/${userId}`, patch);
      toast.success('User updated.');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters.');
      return;
    }
    try {
      await api.put(`/users/${passwordModal._id || passwordModal.id}`, { password: newPassword });
      toast.success(`Password updated for ${passwordModal.username}.`);
      setPasswordModal(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password.');
    }
  };

  if (!settings) {
    return <div className="p-12 text-center text-slate-500 text-sm">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Settings</h1>
        <p className="text-sm text-slate-500">
          Configure working hours, overtime rules, backups, and user accounts
        </p>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setTab('work')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === 'work'
              ? 'bg-navy-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Working Hours & Company
        </button>
        <button
          onClick={() => setTab('users')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold ${
            tab === 'users'
              ? 'bg-navy-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          User Accounts ({users.length})
        </button>
      </div>

      {tab === 'work' ? (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
              <input
                type="text"
                value={settings.companyName}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
              <input
                type="text"
                value={settings.country}
                onChange={(e) => setSettings({ ...settings, country: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Timezone</label>
              <input
                type="text"
                value={settings.timezone}
                onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <hr className="border-slate-200" />

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Normal Working (Minutes)
              </label>
              <input
                type="number"
                min="60"
                max="1440"
                value={settings.normalWorkingMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, normalWorkingMinutes: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <span className="text-[11px] text-slate-500">
                {(settings.normalWorkingMinutes / 60).toFixed(1)} hours/day
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Break (Minutes)
              </label>
              <input
                type="number"
                min="0"
                max="240"
                value={settings.defaultBreakMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, defaultBreakMinutes: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Normal Start Time
              </label>
              <input
                type="time"
                value={settings.normalStartTime}
                onChange={(e) => setSettings({ ...settings, normalStartTime: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Normal End Time
              </label>
              <input
                type="time"
                value={settings.normalEndTime}
                onChange={(e) => setSettings({ ...settings, normalEndTime: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Working Days</label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => {
                const active = settings.workingDays.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleWorkingDay(d.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? 'bg-navy-800 text-white border-navy-800'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                OT Calculation Method
              </label>
              <select
                value={settings.otCalculationMethod}
                onChange={(e) => setSettings({ ...settings, otCalculationMethod: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="AFTER_NORMAL_HOURS">After Completing Normal Working Hours</option>
                <option value="AFTER_END_TIME">After Normal End Time & Normal Hours</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                OT Rounding Rule
              </label>
              <select
                value={settings.otRoundingRule}
                onChange={(e) => setSettings({ ...settings, otRoundingRule: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="NONE">No Rounding (Exact Minutes — Default)</option>
                <option value="FLOOR_15">Floor to 15 Minutes</option>
                <option value="NEAREST_15">Nearest 15 Minutes</option>
                <option value="FLOOR_30">Floor to 30 Minutes</option>
              </select>
            </div>
          </div>

          <hr className="border-slate-200" />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={settings.autoBackupEnabled}
                onChange={(e) => setSettings({ ...settings, autoBackupEnabled: e.target.checked })}
                className="rounded border-slate-300"
              />
              Enable Automatic Daily Backup
            </label>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Daily Backup Time
              </label>
              <input
                type="time"
                value={settings.autoBackupTime}
                onChange={(e) => setSettings({ ...settings, autoBackupTime: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Backup Retention Count
              </label>
              <input
                type="number"
                min="1"
                max="365"
                value={settings.backupRetentionCount}
                onChange={(e) =>
                  setSettings({ ...settings, backupRetentionCount: Number(e.target.value) })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">System Users</h3>
            <button
              onClick={() => setUserModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              Add User
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                    <td className="px-4 py-3 text-slate-600">{u.username}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleUpdateUser(u._id, { role: e.target.value })}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="ATTENDANCE_STAFF">ATTENDANCE_STAFF</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        onClick={() => setPasswordModal(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Password
                      </button>
                      <button
                        onClick={() => handleUpdateUser(u._id, { isActive: !u.isActive })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                          u.isActive
                            ? 'bg-red-50 hover:bg-red-100 text-red-700'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        <Shield className="w-3.5 h-3.5" />
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Create User Account</h3>
              <button onClick={() => setUserModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                <input
                  type="text"
                  required
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="ATTENDANCE_STAFF">Attendance Staff</option>
                  <option value="ADMIN">Administrator</option>
                </select>
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setUserModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Change Password ({passwordModal.username})
              </h3>
              <button onClick={() => setPasswordModal(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPasswordModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-navy-800 text-white text-sm font-semibold"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
