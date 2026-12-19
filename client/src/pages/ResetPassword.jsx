import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { KeyRound, Lock, CheckCircle2, ArrowRight } from 'lucide-react';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const portal = searchParams.get('portal') === 'admin' ? 'admin' : 'candidate';
  const loginPath = portal === 'admin' ? '/admin/login' : '/candidate/login';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const { updatePassword } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (password.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await updatePassword(password);
    setLoading(false);

    if (res.success) {
      setSuccessMsg(res.message);
    } else {
      setError(res.error || 'Unable to reset password. Open the latest recovery link from your email.');
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12 relative z-10">
      <div className="max-w-md w-full glass-card p-8 rounded-2xl space-y-6 border border-powder-blue/25 shadow-2xl">
        <div className="text-center space-y-2">
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${
            portal === 'admin'
              ? 'bg-warm-peach/15 border-warm-peach/30 text-warm-peach'
              : 'bg-powder-blue/15 border-powder-blue/30 text-powder-blue'
          }`}>
            {portal === 'admin' ? 'Admin Recovery' : 'Candidate Recovery'}
          </div>
          <div className="w-12 h-12 rounded-xl bg-powder-blue/15 border border-powder-blue/30 text-powder-blue flex items-center justify-center mx-auto">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Set New Password
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Choose a strong new password for your {portal} account
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 font-medium">
            {error}
          </div>
        )}

        {successMsg ? (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 space-y-3 text-center">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
            <p className="font-semibold">{successMsg}</p>
            <Link to={loginPath} className="glow-brand-button w-full py-2.5 px-4 rounded-xl font-bold inline-flex items-center justify-center gap-2">
              Return to Sign In <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                New Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="Minimum 6 characters"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Confirm New Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="Re-enter password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2"
            >
              {loading ? 'Updating Password...' : 'Update Password'}
            </button>

            <div className="text-center pt-1">
              <Link to={loginPath} className="text-xs font-bold text-powder-blue hover:underline">
                &larr; Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
