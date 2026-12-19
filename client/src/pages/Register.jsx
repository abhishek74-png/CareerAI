import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sparkles, User, Mail, Lock, ArrowRight, ShieldAlert } from 'lucide-react';

export default function Register() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmationMsg, setConfirmationMsg] = useState('');

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setConfirmationMsg('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    const res = await register(email, password, fullName);
    setLoading(false);

    if (res?.success) {
      if (res.requiresEmailConfirmation) {
        setConfirmationMsg(
          res.message || 'Account created! Please verify your email address, then sign in.'
        );
      } else {
        navigate('/onboarding');
      }
    } else {
      setError(res?.error || 'Registration failed. Please check your details.');
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12 relative z-10">
      <div className="max-w-md w-full glass-card p-8 rounded-2xl space-y-6 border border-powder-blue/25 shadow-2xl relative overflow-hidden">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-powder-blue/15 border border-powder-blue/30 text-[10px] font-black uppercase tracking-wider text-powder-blue">
            Candidate Registration
          </div>
          <div className="w-12 h-12 rounded-xl bg-powder-blue/15 border border-powder-blue/30 text-powder-blue flex items-center justify-center mx-auto shadow-lg shadow-powder-blue/15">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Create Candidate Account
          </h2>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Register to analyze your resume, discover jobs &amp; prepare for interviews
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-300 font-medium">
            {error}
          </div>
        )}

        {confirmationMsg && (
          <div className="p-3.5 rounded-xl bg-powder-blue/10 border border-powder-blue/30 text-xs text-slate-800 dark:text-slate-200 font-medium space-y-2">
            <p>{confirmationMsg}</p>
            <Link to="/candidate/login" className="inline-block font-bold text-powder-blue hover:underline">
              Proceed to Candidate Sign In &rarr;
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-powder-blue/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field input-field-with-icon pl-11"
                placeholder="Abhishek Singh"
              />
            </div>
          </div>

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
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Password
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
              Confirm Password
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
            className="glow-brand-button w-full py-3 text-xs uppercase tracking-wider font-semibold rounded-xl flex items-center justify-center gap-2 mt-4"
          >
            {loading ? 'Creating Candidate Account...' : (
              <>Create Account &amp; Start Onboarding <ArrowRight className="w-4 h-4" /></>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400 pt-2 space-y-2.5">
          <div>
            Already have a candidate account?{' '}
            <Link to="/candidate/login" className="font-bold text-powder-blue hover:text-warm-peach hover:underline transition-colors">
              Candidate Sign In
            </Link>
          </div>
          <div className="pt-2.5 border-t border-white/10">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 font-semibold text-warm-peach/90 hover:text-warm-peach transition-colors"
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Administrator Portal &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
