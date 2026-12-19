import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sparkles, Mail, Lock, ArrowRight, ShieldAlert, KeyRound, CheckCircle2 } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

    const res = await login(email, password, { requiredRole: 'candidate' });
    setLoading(false);
    if (res?.success) {
      navigate('/dashboard');
    } else {
      setError(res?.error || 'Invalid credentials. Please check your email and password.');
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setResetSending(true);
    setResetStatus(null);
    const res = await requestPasswordReset(resetEmail || email, 'candidate');
    setResetSending(false);
    if (res.success) {
      setResetStatus({ type: 'success', text: res.message });
    } else {
      setResetStatus({ type: 'error', text: res.error });
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12 relative z-10">
      <div className="max-w-md w-full glass-card p-8 rounded-2xl space-y-6 border border-powder-blue/25 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-powder-blue/15 border border-powder-blue/30 text-[10px] font-black uppercase tracking-wider text-powder-blue">
            Candidate Workspace
          </div>
          <div className="w-12 h-12 rounded-xl bg-powder-blue/15 border border-powder-blue/30 text-powder-blue flex items-center justify-center mx-auto shadow-lg shadow-powder-blue/15">
            {forgotMode ? <KeyRound className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            {forgotMode ? 'Reset Candidate Password' : 'Candidate Sign In'}
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {forgotMode
              ? 'Enter your candidate account email to receive a recovery link'
              : 'Sign in to access your AI resume analyzer, career coach & job matches'}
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
                Candidate Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="email"
                  required
                  value={resetEmail || email}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="candidate@example.com"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={resetSending}
              className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2"
            >
              {resetSending ? 'Sending Recovery Link...' : 'Send Password Reset Link'}
            </button>

            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setResetStatus(null);
              }}
              className="w-full text-center text-xs font-bold text-powder-blue hover:underline pt-1"
            >
              &larr; Back to Candidate Sign In
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field input-field-with-icon pl-11"
                  placeholder="name@example.com"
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
                  className="text-[11px] font-bold text-powder-blue hover:text-warm-peach hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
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

            <button
              type="submit"
              disabled={loading}
              className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2 mt-4"
            >
              {loading ? 'Signing in...' : (
                <>Sign In to Candidate Dashboard <ArrowRight className="w-4 h-4" /></>
              )}
            </button>
          </form>
        )}

        <div className="text-center text-xs text-slate-400 pt-2 space-y-2.5">
          <div>
            New candidate?{' '}
            <Link to="/candidate/register" className="font-bold text-powder-blue hover:text-warm-peach hover:underline transition-colors">
              Create Candidate Account
            </Link>
          </div>
          <div className="pt-2.5 border-t border-white/10">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 font-semibold text-warm-peach/90 hover:text-warm-peach transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Administrator? Go to Admin Sign In &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
