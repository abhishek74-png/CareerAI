import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Mail, Lock, ArrowRight, UserCheck, KeyRound, CheckCircle2, Ticket } from 'lucide-react';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showInviteActivation, setShowInviteActivation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetStatus, setResetStatus] = useState(null);

  const { login, requestPasswordReset } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const res = await login(email, password, {
      requiredRole: 'admin',
      inviteCode: showInviteActivation ? inviteCode : undefined
    });
    setLoading(false);

    if (res?.success) {
      navigate('/admin');
    } else {
      setError(res?.error || 'Administrator authentication failed.');
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setResetSending(true);
    setResetStatus(null);
    const res = await requestPasswordReset(resetEmail || email, 'admin');
    setResetSending(false);
    if (res.success) {
      setResetStatus({ type: 'success', text: res.message });
    } else {
      setResetStatus({ type: 'error', text: res.error });
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12 relative z-10">
      <div className="max-w-md w-full glass-card p-8 rounded-2xl space-y-6 border border-warm-peach/30 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warm-peach/15 border border-warm-peach/30 text-[10px] font-black uppercase tracking-wider text-warm-peach">
            Restricted Admin Portal
          </div>
          <div className="w-12 h-12 rounded-xl bg-warm-peach/15 border border-warm-peach/30 text-warm-peach flex items-center justify-center shadow-lg shadow-warm-peach/10">
            {forgotMode ? <KeyRound className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            {forgotMode ? 'Reset Admin Password' : 'Administrator Sign In'}
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
            {forgotMode
              ? 'Enter your administrator account email to receive a password reset link'
              : 'Restricted platform management console for authorized administrators'}
          </p>
        </div>

        {error && !forgotMode && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 font-medium">
            {error}
          </div>
        )}

        {forgotMode ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {resetStatus && (
              <div
                className={`p-3 rounded-lg text-xs font-medium border flex items-start gap-2 ${
                  resetStatus.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-300'
                }`}
              >
                {resetStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                <span>{resetStatus.text}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Administrator Email
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="email"
                  required
                  value={resetEmail || email}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="admin@careerai.com"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={resetSending}
              className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2"
            >
              {resetSending ? 'Sending Recovery Link...' : 'Send Admin Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setResetStatus(null);
              }}
              className="w-full text-center text-xs font-bold text-warm-peach hover:underline pt-1"
            >
              &larr; Back to Administrator Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Admin Email
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="admin@careerai.com"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setForgotMode(true);
                  }}
                  className="text-[11px] font-bold text-warm-peach hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowInviteActivation((v) => !v)}
                className="text-[11px] font-semibold text-slate-400 hover:text-warm-peach transition"
              >
                {showInviteActivation ? 'Hide invite code activation' : 'Activating an invited admin account? Enter invite code'}
              </button>
              {showInviteActivation && (
                <div className="relative flex items-center mt-2.5 text-left">
                  <Ticket className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    className="input-field input-field-with-icon pl-11 font-mono text-xs"
                    placeholder="CAI-XXXX-XXXX-XXXX-XXXX"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2 mt-4"
            >
              {loading ? 'Verifying Admin Role...' : (
                <>Sign In to Admin Console <ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>
        )}

        <div className="text-center text-xs text-slate-400 pt-2 space-y-2.5">
          <div>
            Have an Administrator Invitation Code?{' '}
            <Link to="/admin/register" className="font-bold text-warm-peach hover:underline transition-colors">
              Register Admin Account
            </Link>
          </div>
          <div className="pt-2.5 border-t border-white/10">
            <Link
              to="/candidate/login"
              className="inline-flex items-center gap-1.5 font-semibold text-powder-blue hover:text-warm-peach transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" /> Candidate? Sign in to Candidate Workspace &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
