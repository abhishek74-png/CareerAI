import React, { useState, useEffect } from 'react';
import api from '../services/api';
import RecruitmentNotificationsPanel from '../components/RecruitmentNotificationsPanel';
import {
  BookmarkCheck,
  Plus,
  X,
  Building,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles
} from 'lucide-react';

const RECRUITMENT_TIMELINE_STEPS = [
  'Applied',
  'Under Review',
  'AI Evaluated',
  'Shortlisted',
  'Interview Scheduled',
  'Interview Completed',
  'Selected'
];

function getStepIndex(status) {
  if (status === 'Rejected') return -1;
  if (status === 'Screening') return 1;
  if (status === 'Interview') return 4;
  if (status === 'Offer') return 6;
  return RECRUITMENT_TIMELINE_STEPS.indexOf(status);
}

export default function Applications() {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('pipeline'); // 'pipeline' | 'kanban'
  const [showAddModal, setShowAddModal] = useState(false);

  const [newApp, setNewApp] = useState({
    job_title: '',
    company: '',
    status: 'Applied',
    applied_date: new Date().toISOString().split('T')[0],
    notes: '',
    job_url: ''
  });

  const statuses = ['Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Rejected'];

  useEffect(() => {
    fetchApplications();
  }, []);

  const fetchApplications = async () => {
    setLoading(true);
    try {
      const res = await api.get('/applications');
      if (res.data.success) {
        setApplications(res.data.applications || []);
        setStats(res.data.stats || {});
      }
    } catch (err) {
      console.warn('Failed to fetch applications');
    } finally {
      setLoading(false);
    }
  };

  const [errorMsg, setErrorMsg] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const res = await api.post('/applications', newApp);
      if (res.data.success) {
        setApplications([res.data.application, ...applications]);
        setShowAddModal(false);
        fetchApplications();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to record application.');
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    setApplications((prev) => prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a)));
    try {
      await api.put(`/applications/${id}`, { status: newStatus });
    } catch (err) {
      fetchApplications();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookmarkCheck className="w-6 h-6 text-powder-blue" /> MY APPLICATIONS &amp; INTERVIEWS
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Track live hiring status timelines, upcoming interviews, and external job tracker cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/60 border border-white/10 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'pipeline' ? 'bg-powder-blue text-slate-950' : 'text-slate-400'}`}
            >
              Timeline &amp; Interviews
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 rounded-lg transition ${viewMode === 'kanban' ? 'bg-powder-blue text-slate-950' : 'text-slate-400'}`}
            >
              Kanban Board
            </button>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="btn-primary text-xs flex items-center gap-1.5 font-bold uppercase tracking-wider"
          >
            <Plus className="w-4 h-4" /> TRACK EXTERNAL JOB
          </button>
        </div>
      </div>

      {/* PIPELINE METRICS BANNER */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">TOTAL APPLICATIONS</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{stats.total ?? applications.length}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">SHORTLISTED</span>
          <div className="text-2xl font-black text-emerald-400">{stats.shortlisted ?? 0}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">INTERVIEWS</span>
          <div className="text-2xl font-black text-warm-peach">{stats.interview ?? 0}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">RESPONSE RATE</span>
          <div className="text-2xl font-black text-powder-blue">{stats.responseRate || '0%'}</div>
        </div>
      </div>

      {viewMode === 'pipeline' ? (
        <div className="space-y-6">
          {/* APPLICATION TIMELINES */}
          <div className="space-y-4">
            <h2 className="text-sm font-black uppercase text-slate-900 dark:text-white">
              APPLICATION STATUS TIMELINE ({applications.length})
            </h2>

            {loading ? (
              <div className="glass-card p-8 rounded-2xl text-center text-xs text-slate-400">
                Loading your applications...
              </div>
            ) : applications.length === 0 ? (
              <div className="glass-card p-10 rounded-2xl text-center text-xs text-slate-400">
                You haven&apos;t applied to any jobs yet. Browse Job Discovery to apply and track live progress here.
              </div>
            ) : (
              applications.map((app) => {
                const isRejected = app.status === 'Rejected';
                const currentStep = getStepIndex(app.status);
                const aiEval = app.aiEvaluation;

                return (
                  <div key={app.id} className="glass-card p-6 rounded-2xl border border-powder-blue/20 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-black text-slate-900 dark:text-white uppercase">{app.job_title}</h3>
                        <p className="text-xs font-bold text-powder-blue flex items-center gap-1.5 mt-0.5">
                          <Building className="w-3.5 h-3.5" /> {app.company}
                          <span className="text-slate-500 font-medium">
                            • Applied {new Date(app.applied_at || app.applied_date || app.created_at).toLocaleDateString()}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {aiEval && (
                          <span className="px-2.5 py-1 rounded-lg bg-powder-blue/15 border border-powder-blue/30 text-[11px] font-bold text-powder-blue inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> {aiEval.overall_score}% Match
                          </span>
                        )}
                        <span className={`px-3 py-1 rounded-full text-xs font-black uppercase border ${
                          isRejected
                            ? 'bg-red-500/15 border-red-500/30 text-red-400'
                            : app.status === 'Selected' || app.status === 'Shortlisted'
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                              : 'bg-powder-blue/15 border-powder-blue/30 text-powder-blue'
                        }`}>
                          {app.status}
                        </span>
                      </div>
                    </div>

                    {/* Visual Timeline */}
                    <div className="pt-2">
                      {isRejected ? (
                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center gap-2 text-xs text-red-300 font-semibold">
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>Status: Rejected — This application is closed.</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                          {RECRUITMENT_TIMELINE_STEPS.map((step, idx) => {
                            const reached = currentStep >= idx;
                            const isCurrent = currentStep === idx;
                            return (
                              <div
                                key={step}
                                className={`p-2.5 rounded-xl border text-center transition-all ${
                                  isCurrent
                                    ? 'bg-powder-blue/25 border-powder-blue text-slate-900 dark:text-white font-black shadow-sm'
                                    : reached
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold'
                                      : 'bg-slate-900/30 border-white/10 text-slate-500 font-medium'
                                }`}
                              >
                                <div className="flex justify-center mb-1">
                                  {reached ? (
                                    <CheckCircle2 className={`w-3.5 h-3.5 ${isCurrent ? 'text-powder-blue' : 'text-emerald-400'}`} />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5 opacity-40" />
                                  )}
                                </div>
                                <div className="text-[10px] leading-tight">{step}</div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* INTERVIEWS & NOTIFICATIONS PANEL */}
          <RecruitmentNotificationsPanel compact={false} />
        </div>
      ) : (
        /* KANBAN BOARD VIEW (Preserved for External Tracking) */
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 overflow-x-auto pb-4">
          {statuses.map((statusName) => {
            const colApps = applications.filter((a) => a.status === statusName);
            return (
              <div key={statusName} className="glass-card p-3.5 flex flex-col min-w-[200px] min-h-[450px] rounded-2xl border border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-200 dark:border-white/10">
                  <span className="text-xs font-bold uppercase text-slate-900 dark:text-white">{statusName}</span>
                  <span className="w-5 h-5 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center rounded-md border border-slate-200 dark:border-white/10">
                    {colApps.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1">
                  {colApps.map((app) => (
                    <div key={app.id} className="p-3.5 glass-panel rounded-xl border border-slate-200 dark:border-white/10 space-y-2 text-xs hover:border-brand-500/40 transition-colors">
                      <h4 className="font-bold uppercase text-slate-900 dark:text-white leading-snug">{app.job_title}</h4>
                      <p className="text-slate-500 dark:text-slate-400 font-semibold text-[11px] flex items-center gap-1">
                        <Building className="w-3 h-3 text-slate-400" /> {app.company}
                      </p>

                      {app.notes && (
                        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 italic bg-white/50 dark:bg-slate-900/50 p-2 rounded-lg border border-slate-200 dark:border-white/10">
                          &ldquo;{app.notes}&rdquo;
                        </p>
                      )}

                      {!app.job_id && (
                        <div className="pt-1">
                          <select
                            value={app.status}
                            onChange={(e) => handleStatusChange(app.id, e.target.value)}
                            className="input-field text-[10px] font-bold uppercase py-1 px-2"
                          >
                            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD EXTERNAL APPLICATION MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-md w-full p-6 sm:p-8 space-y-4 border border-slate-200 dark:border-white/10 shadow-2xl relative rounded-2xl">
            <button onClick={() => setShowAddModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white">TRACK NEW EXTERNAL APPLICATION</h3>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs font-semibold text-red-400">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">JOB TITLE</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. React Developer"
                  value={newApp.job_title}
                  onChange={(e) => setNewApp({ ...newApp, job_title: e.target.value })}
                  className="input-field text-xs font-bold uppercase"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">COMPANY NAME</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. TechNova"
                  value={newApp.company}
                  onChange={(e) => setNewApp({ ...newApp, company: e.target.value })}
                  className="input-field text-xs font-bold uppercase"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-500 mb-1">STATUS</label>
                <select
                  value={newApp.status}
                  onChange={(e) => setNewApp({ ...newApp, status: e.target.value })}
                  className="input-field text-xs font-bold uppercase"
                >
                  {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="btn-secondary text-xs">CANCEL</button>
                <button type="submit" className="btn-primary text-xs">SAVE APPLICATION</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
