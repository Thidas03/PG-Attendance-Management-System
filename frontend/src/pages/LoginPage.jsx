import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function LoginPage() {
  const { needsSetup, login, setupAdmin, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('ADMIN');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const showSignUpFields = needsSetup || isSignUp;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (showSignUpFields) {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupAdmin(name, username, password);
        toast.success('Administrator account created. Welcome to Pathumi Garment!');
      } else if (isSignUp) {
        await register(name, username, password, role);
        toast.success('Account created and signed in!');
      } else {
        await login(username, password);
        toast.success('Signed in successfully.');
      }
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Authentication failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-navy-900 px-8 py-6 text-white text-center">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-white p-1 shadow-md overflow-hidden mb-3 flex items-center justify-center">
            <img src="/logo.jpg" alt="Pathumi Garment Logo" className="w-full h-full object-contain rounded-xl" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Pathumi Garment</h1>
          <p className="text-xs text-navy-200 mt-1">Employee Attendance Management System</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {needsSetup ? (
            <div className="p-3.5 rounded-xl bg-navy-50 border border-navy-200 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-navy-700 shrink-0 mt-0.5" />
              <div className="text-xs text-navy-900">
                <p className="font-semibold">Initial System Setup</p>
                <p className="mt-0.5 text-navy-700">
                  Create the first Administrator account to start using the system.
                </p>
              </div>
            </div>
          ) : isSignUp ? (
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Create Account</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sign up for a staff account to access attendance records.
              </p>
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Staff Sign In</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter your authorized credentials to access attendance records.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {showSignUpFields && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {needsSetup ? 'Administrator Full Name' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Kamal Perera"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Username</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
              />
            </div>
          </div>

          {showSignUpFields && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500"
                />
              </div>
            </div>
          )}

          {isSignUp && !needsSetup && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="ADMIN">Administrator (Full Access — Add Employees & Settings)</option>
                <option value="ATTENDANCE_STAFF">Attendance Staff (Daily Attendance & Reports)</option>
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-navy-800 hover:bg-navy-900 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : needsSetup
                ? 'Create Administrator Account'
                : isSignUp
                  ? 'Sign Up'
                  : 'Sign In'}
          </button>

          {!needsSetup && (
            <div className="text-center text-xs text-slate-600 pt-1">
              {isSignUp ? (
                <>
                  Already have an account?{' '}
                  {isSignUp && !needsSetup && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="ADMIN">Administrator (Full Access — Add Employees & Settings)</option>
                <option value="ATTENDANCE_STAFF">Attendance Staff (Daily Attendance & Reports)</option>
              </select>
            </div>
          )}

          <button
                    type="button"
                    onClick={() => {
                      setIsSignUp(false);
                      setError('');
                    }}
                    className="font-semibold text-navy-800 hover:underline"
                  >
                    Sign In
                  </button>
                </>
              ) : (
                <>
                  Don&apos;t have an account?{' '}
                  {isSignUp && !needsSetup && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Account Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-navy-500"
              >
                <option value="ADMIN">Administrator (Full Access — Add Employees & Settings)</option>
                <option value="ATTENDANCE_STAFF">Attendance Staff (Daily Attendance & Reports)</option>
              </select>
            </div>
          )}

          <button
                    type="button"
                    onClick={() => {
                      setIsSignUp(true);
                      setError('');
                    }}
                    className="font-semibold text-navy-800 hover:underline"
                  >
                    Sign Up
                  </button>
                </>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
