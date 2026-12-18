import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
  ShieldAlert,
  Users,
  Briefcase,
  FileText,
  TrendingUp,
  Plus,
  Trash2,
  X,
  BarChart2,
  Pencil,
  Power,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';

const EMPTY_JOB_FORM = {
  title: '',
  company: '',
  location: '',
  work_mode: 'Remote',
  employment_type: 'Full-time',
  experience_required: '0-2 years',
  salary_range: '',
  required_skills: '',
  preferred_skills: '',
  application_url: '',
  posted_at: '',
  expires_at: '',
  description: '',
  is_active: true
};

function toDateInputValue(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export default function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('analytics');

  const [showJobModal, setShowJobModal] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);
  const [savingJob, setSavingJob] = useState(false);
  const [syncingExternal, setSyncingExternal] = useState(false);
  const [formError, setFormError] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  const handleSyncExternalJobs = async () => {
    if (syncingExternal) return;
    setSyncingExternal(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      const res = await api.post('/admin/jobs/sync');
      if (res.data?.success) {
        setBannerSuccess(
          res.data.message ||
            `Synced external jobs: ${res.data.inserted || 0} inserted, ${res.data.updated || 0} refreshed.`
        );
        await fetchAdminData();
      } else {
        setBannerError(res.data?.message || 'Failed to sync external job listings.');
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to sync external job listings.');
    } finally {
      setSyncingExternal(false);
    }
  };

  const COLORS = ['#8DB9F0', '#F5B69E', '#72a5e8', '#ee9b7c', '#b4afe3'];

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAdminData = async () => {
    setLoading(true);
    setBannerError('');
    try {
      const [analyticsRes, usersRes, jobsRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/users'),
        api.get('/admin/jobs')
      ]);

      if (analyticsRes.data.success) setAnalytics(analyticsRes.data.analytics);
      if (usersRes.data.success) setUsers(usersRes.data.users || []);
      if (jobsRes.data.success) setJobs(jobsRes.data.jobs || []);
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to load admin platform data.');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingJobId(null);
    setFormError('');
    setJobForm({
      ...EMPTY_JOB_FORM,
      posted_at: new Date().toISOString().slice(0, 10)
    });
    setShowJobModal(true);
  };

  const openEditModal = (job) => {
    setEditingJobId(job.id);
    setFormError('');
    setJobForm({
      title: job.title || '',
      company: job.company || job.company_name || '',
      location: job.location || '',
      work_mode: job.work_mode || job.remote || 'Remote',
      employment_type: job.employment_type || job.job_type || 'Full-time',
      experience_required: job.experience_required || job.experience_level || '0-2 years',
      salary_range: job.salary_range || '',
      required_skills: Array.isArray(job.required_skills) ? job.required_skills.join(', ') : '',
      preferred_skills: Array.isArray(job.preferred_skills) ? job.preferred_skills.join(', ') : '',
      application_url: job.application_url || '',
      posted_at: toDateInputValue(job.posted_at || job.created_at),
      expires_at: toDateInputValue(job.expires_at),
      description: job.description || '',
      is_active: job.is_active !== false
    });
    setShowJobModal(true);
  };

  const handleSaveJob = async (e) => {
    e.preventDefault();
    setFormError('');
    setBannerError('');
    setBannerSuccess('');
    setSavingJob(true);

    try {
      const payload = {
        ...jobForm,
        required_skills: jobForm.required_skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        preferred_skills: jobForm.preferred_skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        posted_at: jobForm.posted_at ? new Date(jobForm.posted_at).toISOString() : undefined,
        expires_at: jobForm.expires_at ? new Date(`${jobForm.expires_at}T23:59:59.999Z`).toISOString() : null
      };

      let res;
      if (editingJobId) {
        res = await api.put(`/admin/jobs/${editingJobId}`, payload);
        if (res.data.success && res.data.job) {
          setJobs((prev) => prev.map((j) => (j.id === editingJobId ? res.data.job : j)));
          setBannerSuccess('Job posting updated successfully.');
        }
      } else {
        res = await api.post('/admin/jobs', payload);
        if (res.data.success && res.data.job) {
          setJobs((prev) => [res.data.job, ...prev]);
          setBannerSuccess('Job posting published successfully.');
        }
      }

      setShowJobModal(false);
      setTimeout(() => setBannerSuccess(''), 4000);
      // Refresh analytics so top skills and active job count update
      try {
        const analyticsRes = await api.get('/admin/analytics');
        if (analyticsRes.data.success) setAnalytics(analyticsRes.data.analytics);
      } catch (e) {}
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save job posting.');
    } finally {
      setSavingJob(false);
    }
  };

  const handleToggleJobStatus = async (job) => {
    const nextActive = job.is_active === false;
    setBannerError('');
    setBannerSuccess('');

    try {
      const res = await api.patch(`/admin/jobs/${job.id}/status`, { is_active: nextActive });
      if (res.data.success && res.data.job) {
        setJobs((prev) => prev.map((j) => (j.id === job.id ? res.data.job : j)));
        setBannerSuccess(res.data.message || (nextActive ? 'Job activated.' : 'Job deactivated.'));
        setTimeout(() => setBannerSuccess(''), 3000);
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to update job status.');
    }
  };

  const handleDeleteJob = async (job) => {
    if (!window.confirm(`Delete "${job.title}" at ${job.company || job.company_name}?`)) return;
    setBannerError('');
    setBannerSuccess('');

    const prevJobs = jobs;
    setJobs((prev) => prev.filter((j) => j.id !== job.id));
    try {
      const res = await api.delete(`/admin/jobs/${job.id}`);
      if (res.data.success) {
        setBannerSuccess('Job posting deleted.');
        setTimeout(() => setBannerSuccess(''), 3000);
      }
    } catch (err) {
      setJobs(prevJobs);
      setBannerError(err.response?.data?.message || 'Failed to delete job posting.');
    }
  };

  const nowMs = Date.now();
  const activeJobsCount = jobs.filter(
    (j) => j.is_active !== false && (!j.expires_at || new Date(j.expires_at).getTime() > nowMs)
  ).length;

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-amber-500" /> PLATFORM ADMIN DASHBOARD
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Monitor platform performance metrics, user growth, and manage real job listings.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1.5 glass-card p-1 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold uppercase tracking-wider">
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-3 py-1.5 rounded-lg transition-all ${activeTab === 'analytics' ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            ANALYTICS
          </button>
          <button
            onClick={() => setActiveTab('jobs')}
            className={`px-3 py-1.5 rounded-lg transition-all ${activeTab === 'jobs' ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            JOB POSTINGS ({jobs.length})
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 py-1.5 rounded-lg transition-all ${activeTab === 'users' ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            USERS ({users.length})
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {bannerSuccess && (
        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center gap-2 rounded-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {bannerSuccess}
        </div>
      )}
      {bannerError && (
        <div className="p-3.5 bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-300 flex items-center justify-between gap-2 rounded-xl">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400" /> {bannerError}
          </span>
          <button onClick={fetchAdminData} className="text-[11px] underline">Retry</button>
        </div>
      )}

      {/* METRIC CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>TOTAL CANDIDATES</span>
            <Users className="w-4 h-4 text-brand-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{analytics?.totalUsers ?? users.length}</div>
        </div>

        <div className="glass-card p-5 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>RESUMES ANALYZED</span>
            <FileText className="w-4 h-4 text-powder-blue" />
          </div>
          <div className="text-2xl font-black text-powder-blue">{analytics?.resumesAnalyzed ?? 0}</div>
        </div>

        <div className="glass-card p-5 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>ACTIVE JOBS</span>
            <Briefcase className="w-4 h-4 text-warm-peach" />
          </div>
          <div className="text-2xl font-black text-warm-peach">{activeJobsCount}</div>
        </div>

        <div className="glass-card p-5 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>APPLICATIONS</span>
            <TrendingUp className="w-4 h-4 text-warm-peach" />
          </div>
          <div className="text-2xl font-black text-warm-peach">{analytics?.applicationsSubmitted ?? 0}</div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-powder-blue animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-400">Loading admin dashboard data...</p>
        </div>
      ) : (
        <>
          {/* ANALYTICS TAB */}
          {activeTab === 'analytics' && (
            <div className="grid md:grid-cols-2 gap-6">

              <div className="glass-card p-6 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                  <BarChart2 className="w-4 h-4 text-brand-500" /> TOP DEMANDED SKILLS IN ACTIVE JOBS
                </h3>
                {analytics?.topDemandedSkills?.length > 0 ? (
                  <div className="h-64 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.topDemandedSkills}>
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                        <YAxis stroke="#94a3b8" fontSize={11} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#8DB9F0" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-12 text-center">No job listings available yet to compute demanded skills.</p>
                )}
              </div>

              <div className="glass-card p-6 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                  <TrendingUp className="w-4 h-4 text-powder-blue" /> MOST RECOMMENDED CAREER ROLES
                </h3>
                {analytics?.mostRecommendedRoles?.length > 0 ? (
                  <div className="h-64 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.mostRecommendedRoles}
                          dataKey="percentage"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={({ name, percentage }) => `${name}: ${percentage}%`}
                        >
                          {analytics.mostRecommendedRoles.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-12 text-center">No analyzed resumes yet to aggregate recommended roles.</p>
                )}
              </div>

            </div>
          )}

          {/* JOBS TAB */}
          {activeTab === 'jobs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white">JOB LISTINGS MANAGEMENT</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncExternalJobs}
                    disabled={syncingExternal}
                    className="pill-border-button text-xs py-2 px-3 rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingExternal ? 'animate-spin' : ''}`} />
                    {syncingExternal ? 'SYNCING EXTERNAL JOBS...' : 'SYNC EXTERNAL JOBS'}
                  </button>
                  <button onClick={openCreateModal} className="btn-primary text-xs flex items-center gap-1">
                    <Plus className="w-4 h-4" /> CREATE JOB POSTING
                  </button>
                </div>
              </div>

              <div className="glass-card rounded-2xl overflow-x-auto border border-slate-200 dark:border-white/10">
                {jobs.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Briefcase className="w-8 h-8 text-powder-blue/70 mx-auto" />
                    <p className="text-xs font-bold uppercase text-white">No job postings in database yet</p>
                    <p className="text-xs text-slate-400">Click "Create Job Posting" to publish a real job listing.</p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-900/40">
                        <th className="py-3.5 px-4">JOB TITLE</th>
                        <th className="py-3.5 px-4">COMPANY</th>
                        <th className="py-3.5 px-4">MODE & EXP</th>
                        <th className="py-3.5 px-4">SALARY</th>
                        <th className="py-3.5 px-4">STATUS</th>
                        <th className="py-3.5 px-4 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {jobs.map((job) => {
                        const isExpired = Boolean(job.expires_at && new Date(job.expires_at).getTime() <= nowMs);
                        const statusLabel = job.is_active === false ? 'Inactive' : isExpired ? 'Expired' : 'Active';
                        const statusStyle =
                          statusLabel === 'Active'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : statusLabel === 'Expired'
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : 'bg-slate-700/40 text-slate-400 border-slate-600/40';

                        return (
                          <tr key={job.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-900 dark:text-white uppercase flex items-center gap-1.5">
                                {job.title}
                                {job.application_url && (
                                  <a
                                    href={job.application_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-powder-blue hover:opacity-80"
                                    title="Open application link"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span>{job.location} • {job.employment_type || job.job_type || 'Full-time'}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                    job.external_id || (job.source && job.source !== 'CareerAI Direct' && job.source !== 'Manual')
                                      ? 'bg-slate-800 border-slate-700 text-slate-300'
                                      : 'bg-powder-blue/15 border-powder-blue/30 text-powder-blue'
                                  }`}
                                >
                                  {job.external_id || (job.source && job.source !== 'CareerAI Direct' && job.source !== 'Manual')
                                    ? `Imported: ${job.source || 'External'}`
                                    : 'Admin Created'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-medium">
                              {job.company || job.company_name}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-slate-300">
                              <div>{job.work_mode || job.remote}</div>
                              <div className="text-[11px] text-slate-400">{job.experience_required || job.experience_level}</div>
                            </td>
                            <td className="py-3.5 px-4 font-bold text-powder-blue">{job.salary_range || '—'}</td>
                            <td className="py-3.5 px-4">
                              <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-full border ${statusStyle}`}>
                                {statusLabel}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => handleToggleJobStatus(job)}
                                  className={`p-1.5 rounded-lg border transition-colors ${
                                    job.is_active === false
                                      ? 'text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                                      : 'text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                                  }`}
                                  title={job.is_active === false ? 'Activate Job' : 'Deactivate Job'}
                                >
                                  <Power className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => openEditModal(job)}
                                  className="p-1.5 text-powder-blue hover:bg-powder-blue/10 border border-powder-blue/25 rounded-lg transition-colors"
                                  title="Edit Job"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteJob(job)}
                                  className="p-1.5 text-red-500 hover:bg-red-500/10 border border-red-500/20 rounded-lg transition-colors"
                                  title="Delete Job"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* USERS TAB */}
          {activeTab === 'users' && (
            <div className="glass-card rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-900/40">
                    <th className="py-3.5 px-4">CANDIDATE NAME</th>
                    <th className="py-3.5 px-4">EMAIL ADDRESS</th>
                    <th className="py-3.5 px-4">ROLE</th>
                    <th className="py-3.5 px-4">RESUME SCORE</th>
                    <th className="py-3.5 px-4">EXPERIENCE LEVEL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4 font-bold uppercase text-slate-900 dark:text-white">{u.full_name}</td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-medium">{u.email}</td>
                      <td className="py-3.5 px-4 font-bold uppercase">{u.role}</td>
                      <td className="py-3.5 px-4 font-bold text-brand-500">{u.resume_score ?? 0}/100</td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-medium">{u.experience_level}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* CREATE / EDIT JOB MODAL */}
      {showJobModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-2xl w-full p-6 sm:p-8 space-y-4 border border-slate-200 dark:border-white/10 shadow-2xl relative rounded-2xl max-h-[90vh] overflow-y-auto">
            <button onClick={() => setShowJobModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 dark:hover:text-white">
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white">
              {editingJobId ? 'EDIT JOB POSTING' : 'CREATE NEW JOB POSTING'}
            </h3>

            {formError && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-300 flex items-center gap-2 rounded-xl">
                <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" /> {formError}
              </div>
            )}

            <form onSubmit={handleSaveJob} className="space-y-3 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">JOB TITLE *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Full Stack Engineer"
                    value={jobForm.title}
                    onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                    className="input-field text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">COMPANY NAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Corp"
                    value={jobForm.company}
                    onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                    className="input-field text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">LOCATION *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bangalore, India"
                    value={jobForm.location}
                    onChange={(e) => setJobForm({ ...jobForm, location: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">WORK MODE</label>
                  <select
                    value={jobForm.work_mode}
                    onChange={(e) => setJobForm({ ...jobForm, work_mode: e.target.value })}
                    className="input-field text-xs font-medium"
                  >
                    <option value="Remote">Remote</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Onsite">Onsite</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">EMPLOYMENT TYPE</label>
                  <select
                    value={jobForm.employment_type}
                    onChange={(e) => setJobForm({ ...jobForm, employment_type: e.target.value })}
                    className="input-field text-xs font-medium"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Internship">Internship</option>
                    <option value="Contract">Contract</option>
                    <option value="Freelance">Freelance</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">EXPERIENCE REQUIRED</label>
                  <input
                    type="text"
                    placeholder="e.g. 0-2 years"
                    value={jobForm.experience_required}
                    onChange={(e) => setJobForm({ ...jobForm, experience_required: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">SALARY (OPTIONAL)</label>
                  <input
                    type="text"
                    placeholder="e.g. $70,000 - $90,000 / yr"
                    value={jobForm.salary_range}
                    onChange={(e) => setJobForm({ ...jobForm, salary_range: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">REQUIRED SKILLS (COMMA SEPARATED) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. React, Node.js, PostgreSQL"
                  value={jobForm.required_skills}
                  onChange={(e) => setJobForm({ ...jobForm, required_skills: e.target.value })}
                  className="input-field text-xs font-medium"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">PREFERRED SKILLS (OPTIONAL, COMMA SEPARATED)</label>
                <input
                  type="text"
                  placeholder="e.g. TypeScript, Docker"
                  value={jobForm.preferred_skills}
                  onChange={(e) => setJobForm({ ...jobForm, preferred_skills: e.target.value })}
                  className="input-field text-xs font-medium"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block font-bold uppercase text-slate-400 mb-1">APPLICATION URL</label>
                  <input
                    type="url"
                    placeholder="https://company.com/careers/..."
                    value={jobForm.application_url}
                    onChange={(e) => setJobForm({ ...jobForm, application_url: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">POSTED DATE</label>
                  <input
                    type="date"
                    value={jobForm.posted_at}
                    onChange={(e) => setJobForm({ ...jobForm, posted_at: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">EXPIRY DATE (OPTIONAL)</label>
                  <input
                    type="date"
                    value={jobForm.expires_at}
                    onChange={(e) => setJobForm({ ...jobForm, expires_at: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">DESCRIPTION *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe the role responsibilities, qualifications, and team..."
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                  className="input-field text-xs font-medium resize-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={jobForm.is_active}
                  onChange={(e) => setJobForm({ ...jobForm, is_active: e.target.checked })}
                  className="rounded border-powder-blue/40"
                />
                Active Listing (visible to candidates)
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setShowJobModal(false)} className="btn-secondary text-xs">CANCEL</button>
                <button type="submit" disabled={savingJob} className="btn-primary text-xs disabled:opacity-50">
                  {savingJob ? 'SAVING...' : editingJobId ? 'SAVE CHANGES' : 'PUBLISH JOB'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
