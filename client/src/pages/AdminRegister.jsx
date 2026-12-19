import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, User, Mail, Lock, Ticket, ArrowRight, UserCheck, ShieldCheck } from 'lucide-react';

export default function AdminRegister() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmationMsg, setConfirmationMsg] = useState('');

  const { registerAdmin } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setConfirmationMsg('');

    if (!inviteCode.trim()) {
      setError('An authorized Administrator Invitation Code is required.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await registerAdmin({
      email,
      password,
      fullName,
      inviteCode
    });
    setLoading(false);

    if (res?.success) {
      if (res.requiresEmailConfirmation) {
        setConfirmationMsg(res.message);
      } else {
        navigate('/admin');
      }
    } else {
      setError(res?.error || 'Administrator registration failed.');
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12 relative z-10">
      <div className="max-w-md w-full glass-card p-8 rounded-2xl space-y-6 border border-warm-peach/30 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warm-peach/15 border border-warm-peach/30 text-[10px] font-black uppercase tracking-wider text-warm-peach">
            Invitation-Gated Admin Registration
          </div>
          <div className="w-12 h-12 rounded-xl bg-warm-peach/15 border border-warm-peach/30 text-warm-peach flex items-center justify-center mx-auto shadow-lg shadow-warm-peach/10">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Administrator Sign Up
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Register an authorized administrator account using a single-use invitation code
          </p>
        </div>

        <div className="p-3 rounded-xl bg-soft-lavender/10 border border-warm-peach/25 flex items-start gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-warm-peach shrink-0 mt-0.5" />
          <span>
            Public admin registration is restricted. Obtain an active single-use invitation code from an existing CareerAI Administrator.
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 font-medium">
            {error}
          </div>
        )}

        {confirmationMsg && (
          <div className="p-3.5 rounded-xl bg-warm-peach/15 border border-warm-peach/30 text-xs text-slate-800 dark:text-slate-200 font-medium space-y-2">
            <p>{confirmationMsg}</p>
            <Link to="/admin/login" className="inline-block font-bold text-warm-peach hover:underline">
              Proceed to Admin Sign In &rarr;
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Administrator Full Name
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field input-field-with-icon pl-11"
                placeholder="Platform Administrator"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Administrator Email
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
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Invitation Code
            </label>
            <div className="relative flex items-center">
              <Ticket className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className="input-field input-field-with-icon pl-11 font-mono"
                placeholder="CAI-XXXX-XXXX-XXXX-XXXX"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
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
              Confirm Password
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-warm-peach/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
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
            className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2 mt-4"
          >
            {loading ? 'Verifying Invitation & Registering...' : (
              <>Create Admin Account <ArrowRight className="w-4 h-4" /></>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400 pt-2 space-y-2.5">
          <div>
            Already have an admin account?{' '}
            <Link to="/admin/login" className="font-bold text-warm-peach hover:underline transition-colors">
              Administrator Sign In
            </Link>
          </div>
          <div className="pt-2.5 border-t border-white/10">
            <Link
              to="/candidate/login"
              className="inline-flex items-center gap-1.5 font-semibold text-powder-blue hover:text-warm-peach transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5" /> Candidate? Go to Candidate Portal &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
