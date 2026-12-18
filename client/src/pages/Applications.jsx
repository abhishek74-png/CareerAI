import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { BookmarkCheck, Plus, X, Building } from 'lucide-react';

export default function Applications() {
  const [applications, setApplications] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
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
    try {
      const res = await api.get('/applications');
      if (res.data.success) {
        setApplications(res.data.applications);
        setStats(res.data.stats);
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
    setApplications(prev => prev.map(a => a.id === id ? { ...a, status: newStatus } : a));
    try {
      await api.put(`/applications/${id}`, { status: newStatus });
    } catch (err) {}
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <BookmarkCheck className="w-6 h-6 text-brand-500" /> JOB APPLICATION TRACKER
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Track active application pipelines, interviews, and response metrics.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary text-xs flex items-center gap-1.5 font-bold uppercase tracking-wider"
        >
          <Plus className="w-4 h-4" /> TRACK APPLICATION
        </button>
      </div>

      {/* PIPELINE METRICS BANNER */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">TOTAL APPLICATIONS</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{stats.total || applications.length}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">ACTIVE INTERVIEWS</span>
          <div className="text-2xl font-black text-warm-peach">{stats.interview || 1}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">OFFERS RECEIVED</span>
          <div className="text-2xl font-black text-powder-blue">{stats.offer || 1}</div>
        </div>
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">RESPONSE RATE</span>
          <div className="text-2xl font-black text-brand-500">{stats.responseRate || '75%'}</div>
        </div>
      </div>

      {/* KANBAN BOARD VIEW */}
      <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 overflow-x-auto pb-4">
        {statuses.map((statusName) => {
          const colApps = applications.filter(a => a.status === statusName);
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
                        "{app.notes}"
                      </p>
                    )}

                    <div className="pt-1">
                      <select
                        value={app.status}
                        onChange={(e) => handleStatusChange(app.id, e.target.value)}
                        className="input-field text-[10px] font-bold uppercase py-1 px-2"
                      >
                        {statuses.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          );
        })}
      </div>

      {/* ADD MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-md w-full p-6 sm:p-8 space-y-4 border border-slate-200 dark:border-white/10 shadow-2xl relative rounded-2xl">
            <button onClick={() => setShowAddModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white">TRACK NEW APPLICATION</h3>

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
                  {statuses.map(s => <option key={s} value={s}>{s}</option>)}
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
