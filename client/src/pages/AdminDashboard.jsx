import React, { useState, useEffect } from 'react';
import api from '../services/api';
import AdminApplicationsTab from '../components/admin/AdminApplicationsTab';
import AdminInterviewsTab from '../components/admin/AdminInterviewsTab';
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
  ExternalLink,
  Search,
  Tags,
  Layers,
  MapPin,
  Ticket,
  Copy,
  Calendar
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';

const EMPTY_JOB_FORM = {
  title: '',
  company: '',
  location: '',
  category: 'Engineering',
  work_mode: 'Remote',
  employment_type: 'Full-time',
  experience_required: '0-2 years',
  education_required: '',
  salary_range: '',
  required_skills: '',
  preferred_skills: '',
  application_url: '',
  posted_at: '',
  expires_at: '',
  responsibilities: '',
  description: '',
  is_published: true,
  is_active: true
};

const EMPTY_ROLE_FORM = {
  title: '',
  category: 'Full Stack',
  description: '',
  avg_salary: '',
  growth_rate: '+20% YoY',
  required_skills: '',
  recommended_projects: ''
};

function toDateInputValue(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export default function AdminDashboard({ defaultTab = 'analytics' }) {
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [content, setContent] = useState({ careerRoles: [], skills: [], jobCategories: [], jobLocations: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(defaultTab);

  // Candidates filter state
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  // Admin invitations state
  const [invitations, setInvitations] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteHours, setInviteHours] = useState(48);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [generatedInviteCode, setGeneratedInviteCode] = useState('');

  // Job modal state
  const [showJobModal, setShowJobModal] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [jobForm, setJobForm] = useState(EMPTY_JOB_FORM);
  const [savingJob, setSavingJob] = useState(false);
  const [syncingExternal, setSyncingExternal] = useState(false);

  // Taxonomy rename state
  const [taxonomyType, setTaxonomyType] = useState('category');
  const [taxonomyFrom, setTaxonomyFrom] = useState('');
  const [taxonomyTo, setTaxonomyTo] = useState('');
  const [savingTaxonomy, setSavingTaxonomy] = useState(false);

  // Platform Content (career roles + skills) state
  const [roleForm, setRoleForm] = useState(EMPTY_ROLE_FORM);
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Technical');
  const [savingContent, setSavingContent] = useState(false);

  // Scheduling handoff from Applications tab -> Interviews tab
  const [preselectedAppForInterview, setPreselectedAppForInterview] = useState(null);

  const [formError, setFormError] = useState('');
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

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
      const [analyticsRes, usersRes, jobsRes, contentRes, invitesRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/users'),
        api.get('/admin/jobs'),
        api.get('/admin/content'),
        api.get('/admin/invitations').catch(() => ({ data: { invitations: [] } }))
      ]);

      if (analyticsRes.data.success) setAnalytics(analyticsRes.data.analytics);
      if (usersRes.data.success) setUsers(usersRes.data.users || []);
      if (jobsRes.data.success) setJobs(jobsRes.data.jobs || []);
      if (invitesRes?.data?.invitations) setInvitations(invitesRes.data.invitations);
      if (contentRes.data.success) {
        setContent({
          careerRoles: contentRes.data.careerRoles || [],
          skills: contentRes.data.skills || [],
          jobCategories: contentRes.data.jobCategories || [],
          jobLocations: contentRes.data.jobLocations || []
        });
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to load admin platform data.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCandidateStatus = async (candidate) => {
    const nextStatus = candidate.is_active === false;
    setBannerError('');
    setBannerSuccess('');
    try {
      const res = await api.patch(`/admin/candidates/${candidate.id}/status`, { is_active: nextStatus });
      if (res.data?.success) {
        setUsers((prev) => prev.map((u) => (u.id === candidate.id ? { ...u, is_active: nextStatus } : u)));
        setBannerSuccess(res.data.message);
        setTimeout(() => setBannerSuccess(''), 3000);
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to update candidate account status.');
    }
  };

  const handleRenameTaxonomy = async (e) => {
    e.preventDefault();
    if (!taxonomyFrom.trim() || !taxonomyTo.trim()) return;
    setSavingTaxonomy(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      const res = await api.patch('/admin/jobs/taxonomy', {
        type: taxonomyType,
        fromValue: taxonomyFrom.trim(),
        toValue: taxonomyTo.trim()
      });
      if (res.data?.success) {
        setBannerSuccess(res.data.message);
        setTaxonomyFrom('');
        setTaxonomyTo('');
        await fetchAdminData();
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to update job taxonomy.');
    } finally {
      setSavingTaxonomy(false);
    }
  };

  const handleSaveCareerRole = async (e) => {
    e.preventDefault();
    setSavingContent(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      const payload = {
        ...roleForm,
        required_skills: roleForm.required_skills.split(',').map((s) => s.trim()).filter(Boolean),
        recommended_projects: roleForm.recommended_projects.split('\n').map((s) => s.trim()).filter(Boolean)
      };
      if (editingRoleId) {
        const res = await api.put(`/admin/content/roles/${editingRoleId}`, payload);
        if (res.data?.success) setBannerSuccess('Career track updated.');
      } else {
        const res = await api.post('/admin/content/roles', payload);
        if (res.data?.success) setBannerSuccess('Career track added.');
      }
      setRoleForm(EMPTY_ROLE_FORM);
      setEditingRoleId(null);
      await fetchAdminData();
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to save career role track.');
    } finally {
      setSavingContent(false);
    }
  };

  const handleDeleteCareerRole = async (id) => {
    if (!window.confirm('Delete this career role track?')) return;
    try {
      const res = await api.delete(`/admin/content/roles/${id}`);
      if (res.data?.success) {
        setContent((prev) => ({ ...prev, careerRoles: prev.careerRoles.filter((r) => r.id !== id) }));
        setBannerSuccess('Career track removed.');
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to delete career role track.');
    }
  };

  const handleAddSkill = async (e) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;
    setSavingContent(true);
    setBannerError('');
    try {
      const res = await api.post('/admin/content/skills', {
        name: newSkillName.trim(),
        category: newSkillCategory
      });
      if (res.data?.success && res.data.skill) {
        setContent((prev) => ({ ...prev, skills: [res.data.skill, ...prev.skills] }));
        setNewSkillName('');
        setBannerSuccess('Skill added to catalog.');
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to add skill.');
    } finally {
      setSavingContent(false);
    }
  };

  const handleDeleteSkill = async (id) => {
    try {
      const res = await api.delete(`/admin/content/skills/${id}`);
      if (res.data?.success) {
        setContent((prev) => ({ ...prev, skills: prev.skills.filter((s) => s.id !== id) }));
      }
    } catch (err) {
      setBannerError(err.response?.data?.message || 'Failed to delete skill.');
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
      category: job.category || 'Engineering',
      work_mode: job.work_mode || job.remote || 'Remote',
      employment_type: job.employment_type || job.job_type || 'Full-time',
      experience_required: job.experience_required || job.experience_level || '0-2 years',
      education_required: job.education_required || '',
      salary_range: job.salary_range || '',
      required_skills: Array.isArray(job.required_skills) ? job.required_skills.join(', ') : '',
      preferred_skills: Array.isArray(job.preferred_skills) ? job.preferred_skills.join(', ') : '',
      application_url: job.application_url || '',
      posted_at: toDateInputValue(job.posted_at || job.created_at),
      expires_at: toDateInputValue(job.expires_at),
      responsibilities: job.responsibilities || '',
      description: job.description || '',
      is_published: job.is_published !== false,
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

  const handleToggleJobStatus = async (job, mode = 'toggle') => {
    const nextPublished = mode === 'unpublish' ? false : mode === 'publish' ? true : job.is_published === false || job.is_active === false;
    const nextActive = mode === 'close' ? false : nextPublished;
    setBannerError('');
    setBannerSuccess('');

    try {
      const res = await api.patch(`/admin/jobs/${job.id}/status`, {
        is_active: nextActive,
        is_published: nextPublished
      });
      if (res.data.success && res.data.job) {
        setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...res.data.job, applications_count: j.applications_count || 0 } : j)));
        setBannerSuccess(res.data.message || (nextActive ? 'Job published & active.' : 'Job unpublished / closed.'));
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

      {/* Header & Navigation Tabs */}
      <div className="space-y-4 border-b border-powder-blue/15 pb-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-warm-peach shrink-0" />
            <span>PLATFORM ADMIN DASHBOARD</span>
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Monitor platform performance metrics, user growth, and manage real job listings.
          </p>
        </div>

        {/* Aligned Single-Row Tab Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white/80 dark:bg-slate-900/70 p-1.5 rounded-2xl border border-slate-200 dark:border-powder-blue/20 w-full xl:w-fit">
          {[
            { id: 'analytics', label: 'OVERVIEW' },
            { id: 'jobs', label: `JOBS (${jobs.length})` },
            { id: 'applications', label: `APPLICATIONS (${analytics?.applicationsSubmitted ?? 0})` },
            { id: 'interviews', label: `INTERVIEWS (${analytics?.upcomingInterviews ?? 0})` },
            { id: 'users', label: `CANDIDATES (${users.filter((u) => (u.role || 'candidate') !== 'admin').length})` },
            { id: 'taxonomy', label: 'TAXONOMY' },
            { id: 'content', label: 'CONTENT' }
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                  active
                    ? 'bg-powder-blue text-slate-950 font-black shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-soft-lavender/40 dark:hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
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

      {/* OVERVIEW METRIC CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>TOTAL JOBS</span>
            <Briefcase className="w-3.5 h-3.5 text-powder-blue" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">{analytics?.totalJobs ?? jobs.length}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>ACTIVE JOBS</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">{analytics?.activeJobs ?? activeJobsCount}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>APPLICATIONS</span>
            <TrendingUp className="w-3.5 h-3.5 text-powder-blue" />
          </div>
          <div className="text-2xl font-black text-powder-blue">{analytics?.applicationsSubmitted ?? 0}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>PENDING REVIEW</span>
            <AlertCircle className="w-3.5 h-3.5 text-warm-peach" />
          </div>
          <div className="text-2xl font-black text-warm-peach">{analytics?.pendingApplications ?? 0}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>SHORTLISTED</span>
            <Users className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-emerald-400">{analytics?.shortlistedCandidates ?? 0}</div>
        </div>

        <div className="glass-card p-4 rounded-2xl space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>UPCOMING INTERVIEWS</span>
            <Calendar className="w-3.5 h-3.5 text-warm-peach" />
          </div>
          <div className="text-2xl font-black text-warm-peach">{analytics?.upcomingInterviews ?? 0}</div>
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
            <div className="space-y-6">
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

              {/* Application & Taxonomy Statistics */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="glass-card p-6 rounded-2xl space-y-4">
                  <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                    <Briefcase className="w-4 h-4 text-warm-peach" /> APPLICATION PIPELINE STATISTICS
                  </h3>
                  {analytics?.applicationStats?.byStatus?.length > 0 ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {analytics.applicationStats.byStatus.map((item) => (
                          <div key={item.status} className="p-3 rounded-xl bg-slate-900/60 border border-powder-blue/15 text-center">
                            <div className="text-xl font-black text-powder-blue">{item.count}</div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">{item.status}</div>
                          </div>
                        ))}
                      </div>
                      {analytics.applicationStats.topAppliedJobs?.length > 0 && (
                        <div className="space-y-1.5 pt-2">
                          <div className="text-[11px] font-bold uppercase text-slate-400">Most Applied Roles</div>
                          {analytics.applicationStats.topAppliedJobs.map((j) => (
                            <div key={j.label} className="flex items-center justify-between text-xs text-slate-200 py-1 border-b border-white/5">
                              <span className="truncate">{j.label}</span>
                              <span className="font-bold text-warm-peach">{j.count}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 py-6 text-center">No candidate job applications recorded yet.</p>
                  )}
                </div>

                <div className="glass-card p-6 rounded-2xl space-y-4">
                  <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
                    <Tags className="w-4 h-4 text-powder-blue" /> JOB CATEGORIES &amp; TOP LOCATIONS
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Categories</div>
                      {analytics?.jobCategories?.length > 0 ? (
                        analytics.jobCategories.map((c) => (
                          <div key={c.name} className="flex justify-between py-1 border-b border-white/5 text-slate-200">
                            <span>{c.name}</span>
                            <span className="font-bold text-powder-blue">{c.count}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-slate-500">No categories yet.</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Top Locations</div>
                      {analytics?.topLocations?.length > 0 ? (
                        analytics.topLocations.slice(0, 5).map((l) => (
                          <div key={l.name} className="flex justify-between py-1 border-b border-white/5 text-slate-200">
                            <span className="truncate pr-2">{l.name}</span>
                            <span className="font-bold text-warm-peach">{l.count}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-slate-500">No locations yet.</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              {/* Recent Applications Overview Strip */}
              <div className="glass-card p-6 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-powder-blue" /> RECENT CANDIDATE APPLICATIONS
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="text-xs font-bold text-powder-blue hover:underline"
                  >
                    Manage All Applications &rarr;
                  </button>
                </div>
                {analytics?.recentApplications?.length > 0 ? (
                  <div className="divide-y divide-white/10 text-xs">
                    {analytics.recentApplications.map((ra) => (
                      <div key={ra.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ra.full_name || ra.email || 'Candidate'}</span>
                          <span className="text-slate-400"> applied for </span>
                          <span className="font-semibold text-powder-blue">{ra.job_title}</span>
                          <span className="text-slate-400"> at {ra.company}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                            {ra.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(ra.applied_at || ra.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No recent candidate applications yet.</p>
                )}
              </div>
            </div>
          )}

          {/* APPLICATIONS MANAGEMENT TAB */}
          {activeTab === 'applications' && (
            <AdminApplicationsTab
              jobs={jobs}
              onScheduleInterview={(app) => {
                setPreselectedAppForInterview(app);
                setActiveTab('interviews');
              }}
              onApplicationsChanged={fetchAdminData}
            />
          )}

          {/* INTERVIEWS MANAGEMENT TAB */}
          {activeTab === 'interviews' && (
            <AdminInterviewsTab
              preselectedApplication={preselectedAppForInterview}
              onClearPreselected={() => setPreselectedAppForInterview(null)}
              onInterviewsChanged={fetchAdminData}
            />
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
                        <th className="py-3.5 px-4">APPLICATIONS</th>
                        <th className="py-3.5 px-4">SALARY</th>
                        <th className="py-3.5 px-4">STATUS</th>
                        <th className="py-3.5 px-4 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {jobs.map((job) => {
                        const isExpired = Boolean(job.expires_at && new Date(job.expires_at).getTime() <= nowMs);
                        const isPublished = job.is_published !== false;
                        const statusLabel = !isPublished
                          ? 'Unpublished'
                          : job.is_active === false
                            ? 'Closed'
                            : isExpired
                              ? 'Expired'
                              : 'Published';
                        const statusStyle =
                          statusLabel === 'Published'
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
                            <td className="py-3.5 px-4">
                              <button
                                type="button"
                                onClick={() => setActiveTab('applications')}
                                className="px-2.5 py-1 rounded-lg bg-powder-blue/10 border border-powder-blue/25 text-powder-blue font-bold text-[11px]"
                              >
                                {job.applications_count ?? 0} Applied
                              </button>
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
              {/* Recent Applications Overview Strip */}
              <div className="glass-card p-6 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-powder-blue" /> RECENT CANDIDATE APPLICATIONS
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="text-xs font-bold text-powder-blue hover:underline"
                  >
                    Manage All Applications &rarr;
                  </button>
                </div>
                {analytics?.recentApplications?.length > 0 ? (
                  <div className="divide-y divide-white/10 text-xs">
                    {analytics.recentApplications.map((ra) => (
                      <div key={ra.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ra.full_name || ra.email || 'Candidate'}</span>
                          <span className="text-slate-400"> applied for </span>
                          <span className="font-semibold text-powder-blue">{ra.job_title}</span>
                          <span className="text-slate-400"> at {ra.company}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                            {ra.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(ra.applied_at || ra.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No recent candidate applications yet.</p>
                )}
              </div>
            </div>
          )}

          {/* APPLICATIONS MANAGEMENT TAB */}
          {activeTab === 'applications' && (
            <AdminApplicationsTab
              jobs={jobs}
              onScheduleInterview={(app) => {
                setPreselectedAppForInterview(app);
                setActiveTab('interviews');
              }}
              onApplicationsChanged={fetchAdminData}
            />
          )}

          {/* INTERVIEWS MANAGEMENT TAB */}
          {activeTab === 'interviews' && (
            <AdminInterviewsTab
              preselectedApplication={preselectedAppForInterview}
              onClearPreselected={() => setPreselectedAppForInterview(null)}
              onInterviewsChanged={fetchAdminData}
            />
          )}

          {/* USERS / CANDIDATE ACCOUNTS TAB */}
          {activeTab === 'users' && (
            <div className="space-y-4">
              <div className="glass-card p-4 rounded-2xl flex flex-col sm:flex-row gap-3 items-center justify-between border border-powder-blue/20">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    placeholder="Search candidates by name, email, location..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="input-field input-field-with-icon pl-11 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase">
                  {['all', 'candidate', 'admin'].map((rf) => (
                    <button
                      key={rf}
                      onClick={() => setUserRoleFilter(rf)}
                      className={`px-3 py-1.5 rounded-lg border ${
                        userRoleFilter === rf
                          ? 'bg-powder-blue/25 border-powder-blue/50 text-powder-blue'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400'
                      }`}
                    >
                      {rf}
                    </button>
                  ))}
                </div>
              </div>

              <div className="glass-card rounded-2xl overflow-x-auto border border-slate-200 dark:border-white/10">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-900/40">
                      <th className="py-3.5 px-4">CANDIDATE NAME</th>
                      <th className="py-3.5 px-4">EMAIL ADDRESS</th>
                      <th className="py-3.5 px-4">ROLE</th>
                      <th className="py-3.5 px-4">SCORE / ACTIVITY</th>
                      <th className="py-3.5 px-4">STATUS</th>
                      <th className="py-3.5 px-4 text-right">MANAGE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {users
                      .filter((u) => userRoleFilter === 'all' || (u.role || 'candidate') === userRoleFilter)
                      .filter((u) => {
                        if (!userSearch.trim()) return true;
                        const q = userSearch.trim().toLowerCase();
                        return (
                          (u.full_name && u.full_name.toLowerCase().includes(q)) ||
                          (u.email && u.email.toLowerCase().includes(q)) ||
                          (u.location && u.location.toLowerCase().includes(q))
                        );
                      })
                      .map((u) => {
                        const isAdminRow = u.role === 'admin';
                        const isActiveUser = u.is_active !== false;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-bold uppercase text-slate-900 dark:text-white">{u.full_name}</div>
                              <div className="text-[11px] text-slate-400">{u.experience_level || 'Fresh Graduate'} {u.location ? `• ${u.location}` : ''}</div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-medium">{u.email}</td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                                isAdminRow
                                  ? 'bg-warm-peach/15 border-warm-peach/30 text-warm-peach'
                                  : 'bg-powder-blue/15 border-powder-blue/30 text-powder-blue'
                              }`}>
                                {u.role || 'candidate'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-powder-blue">{u.resume_score ?? 0}/100</span>
                              <div className="text-[11px] text-slate-400">
                                {u.resumesCount ?? 0} resumes • {u.applicationsCount ?? 0} applied
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                isActiveUser
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                  : 'bg-red-500/10 border-red-500/30 text-red-400'
                              }`}>
                                {isActiveUser ? 'Active' : 'Suspended'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {!isAdminRow && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleCandidateStatus(u)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold uppercase transition-colors ${
                                    isActiveUser
                                      ? 'text-amber-400 border-amber-500/30 hover:bg-amber-500/10'
                                      : 'text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10'
                                  }`}
                                >
                                  {isActiveUser ? 'Suspend' : 'Activate'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Admin Invitation Management Panel */}
              <div className="glass-card p-6 rounded-2xl border border-warm-peach/25 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-warm-peach" /> ADMINISTRATOR INVITATION CODES
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Issue single-use invitation codes for new Admins to register securely via <code className="text-warm-peach">/admin/register</code>.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCreatingInvite(true);
                    setBannerError('');
                    setBannerSuccess('');
                    setGeneratedInviteCode('');
                    try {
                      const res = await api.post('/admin/invitations', {
                        invitedEmail: inviteEmail.trim() || null,
                        expiresHours: Number(inviteHours) || 48
                      });
                      if (res.data?.success && res.data?.inviteCode) {
                        setGeneratedInviteCode(res.data.inviteCode);
                        setInviteEmail('');
                        setBannerSuccess('Single-use administrator invitation code generated. Copy it now — only its SHA-256 hash is stored.');
                        await fetchAdminData();
                      }
                    } catch (err) {
                      setBannerError(err.response?.data?.message || 'Failed to generate administrator invitation.');
                    } finally {
                      setCreatingInvite(false);
                    }
                  }}
                  className="grid sm:grid-cols-4 gap-3 text-xs items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block font-bold uppercase text-slate-400 mb-1">LOCK TO EMAIL (OPTIONAL)</label>
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="new-admin@company.com (or leave blank)"
                      className="input-field h-10 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-400 mb-1">EXPIRES IN</label>
                    <select
                      value={inviteHours}
                      onChange={(e) => setInviteHours(Number(e.target.value))}
                      className="input-field h-10 text-xs"
                    >
                      <option value={12}>12 Hours</option>
                      <option value={24}>24 Hours</option>
                      <option value={48}>48 Hours</option>
                      <option value={168}>7 Days</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={creatingInvite}
                    className="btn-primary h-10 text-xs font-bold uppercase flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{creatingInvite ? 'Generating...' : 'Issue Invite Code'}</span>
                  </button>
                </form>

                {generatedInviteCode && (
                  <div className="p-3.5 rounded-xl bg-warm-peach/15 border border-warm-peach/40 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-warm-peach">New Single-Use Admin Invitation Code</div>
                      <div className="text-sm font-mono font-black text-white tracking-wider mt-0.5">{generatedInviteCode}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(generatedInviteCode)}
                      className="px-3 py-1.5 rounded-lg bg-warm-peach text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </button>
                  </div>
                )}

                {invitations.length > 0 && (
                  <div className="space-y-2">
                    {invitations.map((inv) => {
                      const isUsed = Boolean(inv.used_at);
                      const isExpired = !isUsed && new Date(inv.expires_at) < new Date();
                      const statusLabel = inv.is_revoked ? 'Revoked' : isUsed ? 'Redeemed' : isExpired ? 'Expired' : 'Active';
                      return (
                        <div
                          key={inv.id}
                          className="p-3 rounded-xl bg-slate-900/50 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-bold text-white">
                              {inv.invited_email ? `Email-locked: ${inv.invited_email}` : 'Any matching email'}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Expires: {new Date(inv.expires_at).toLocaleString()}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              statusLabel === 'Active'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                : 'bg-slate-800 border-slate-700 text-slate-400'
                            }`}>
                              {statusLabel}
                            </span>
                            {statusLabel === 'Active' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.delete(`/admin/invitations/${inv.id}`);
                                  await fetchAdminData();
                                }}
                                className="px-2.5 py-1 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 text-[11px] font-bold"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* Recent Applications Overview Strip */}
              <div className="glass-card p-6 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-powder-blue" /> RECENT CANDIDATE APPLICATIONS
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="text-xs font-bold text-powder-blue hover:underline"
                  >
                    Manage All Applications &rarr;
                  </button>
                </div>
                {analytics?.recentApplications?.length > 0 ? (
                  <div className="divide-y divide-white/10 text-xs">
                    {analytics.recentApplications.map((ra) => (
                      <div key={ra.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ra.full_name || ra.email || 'Candidate'}</span>
                          <span className="text-slate-400"> applied for </span>
                          <span className="font-semibold text-powder-blue">{ra.job_title}</span>
                          <span className="text-slate-400"> at {ra.company}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                            {ra.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(ra.applied_at || ra.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No recent candidate applications yet.</p>
                )}
              </div>
            </div>
          )}

          {/* APPLICATIONS MANAGEMENT TAB */}
          {activeTab === 'applications' && (
            <AdminApplicationsTab
              jobs={jobs}
              onScheduleInterview={(app) => {
                setPreselectedAppForInterview(app);
                setActiveTab('interviews');
              }}
              onApplicationsChanged={fetchAdminData}
            />
          )}

          {/* INTERVIEWS MANAGEMENT TAB */}
          {activeTab === 'interviews' && (
            <AdminInterviewsTab
              preselectedApplication={preselectedAppForInterview}
              onClearPreselected={() => setPreselectedAppForInterview(null)}
              onInterviewsChanged={fetchAdminData}
            />
          )}

          {/* JOB CATEGORIES & LOCATIONS TAXONOMY TAB */}
          {activeTab === 'taxonomy' && (
            <div className="space-y-6">
              <div className="glass-card p-6 rounded-2xl border border-powder-blue/20 space-y-4">
                <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                  <Tags className="w-4 h-4 text-powder-blue" /> STANDARDIZE JOB CATEGORIES &amp; LOCATIONS
                </h3>
                <form onSubmit={handleRenameTaxonomy} className="grid sm:grid-cols-4 gap-3 text-xs items-end">
                  <div>
                    <label className="block font-bold uppercase text-slate-400 mb-1">FIELD</label>
                    <select
                      value={taxonomyType}
                      onChange={(e) => setTaxonomyType(e.target.value)}
                      className="input-field text-xs"
                    >
                      <option value="category">Job Category</option>
                      <option value="location">Job Location</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-400 mb-1">EXISTING VALUE</label>
                    <input
                      type="text"
                      required
                      placeholder={taxonomyType === 'category' ? 'e.g. Engineering' : 'e.g. Bangalore'}
                      value={taxonomyFrom}
                      onChange={(e) => setTaxonomyFrom(e.target.value)}
                      className="input-field text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold uppercase text-slate-400 mb-1">NEW STANDARD VALUE</label>
                    <input
                      type="text"
                      required
                      placeholder={taxonomyType === 'category' ? 'e.g. Full Stack' : 'e.g. Bengaluru, India'}
                      value={taxonomyTo}
                      onChange={(e) => setTaxonomyTo(e.target.value)}
                      className="input-field text-xs"
                    />
                  </div>
                  <button type="submit" disabled={savingTaxonomy} className="btn-primary text-xs py-2.5 disabled:opacity-60">
                    {savingTaxonomy ? 'UPDATING...' : 'APPLY TO LISTINGS'}
                  </button>
                </form>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="glass-card p-6 rounded-2xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-powder-blue flex items-center gap-1.5">
                    <Tags className="w-4 h-4" /> ACTIVE JOB CATEGORIES ({content.jobCategories.length})
                  </h4>
                  {content.jobCategories.length > 0 ? (
                    <div className="space-y-2">
                      {content.jobCategories.map((c) => (
                        <div key={c.name} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-white/10 text-xs">
                          <span className="font-semibold text-white">{c.name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-powder-blue font-bold">{c.count} jobs</span>
                            <button
                              type="button"
                              onClick={() => { setTaxonomyType('category'); setTaxonomyFrom(c.name); }}
                              className="text-[10px] font-bold uppercase text-slate-400 hover:text-powder-blue"
                            >
                              Rename
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No job categories in database yet.</p>
                  )}
                </div>

                <div className="glass-card p-6 rounded-2xl space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-warm-peach flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" /> ACTIVE JOB LOCATIONS ({content.jobLocations.length})
                  </h4>
                  {content.jobLocations.length > 0 ? (
                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {content.jobLocations.map((l) => (
                        <div key={l.name} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-white/10 text-xs">
                          <span className="font-semibold text-white truncate pr-2">{l.name}</span>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-warm-peach font-bold">{l.count} jobs</span>
                            <button
                              type="button"
                              onClick={() => { setTaxonomyType('location'); setTaxonomyFrom(l.name); }}
                              className="text-[10px] font-bold uppercase text-slate-400 hover:text-warm-peach"
                            >
                              Rename
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No job locations in database yet.</p>
                  )}
                </div>
              </div>
              {/* Recent Applications Overview Strip */}
              <div className="glass-card p-6 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-powder-blue" /> RECENT CANDIDATE APPLICATIONS
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="text-xs font-bold text-powder-blue hover:underline"
                  >
                    Manage All Applications &rarr;
                  </button>
                </div>
                {analytics?.recentApplications?.length > 0 ? (
                  <div className="divide-y divide-white/10 text-xs">
                    {analytics.recentApplications.map((ra) => (
                      <div key={ra.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ra.full_name || ra.email || 'Candidate'}</span>
                          <span className="text-slate-400"> applied for </span>
                          <span className="font-semibold text-powder-blue">{ra.job_title}</span>
                          <span className="text-slate-400"> at {ra.company}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                            {ra.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(ra.applied_at || ra.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No recent candidate applications yet.</p>
                )}
              </div>
            </div>
          )}

          {/* APPLICATIONS MANAGEMENT TAB */}
          {activeTab === 'applications' && (
            <AdminApplicationsTab
              jobs={jobs}
              onScheduleInterview={(app) => {
                setPreselectedAppForInterview(app);
                setActiveTab('interviews');
              }}
              onApplicationsChanged={fetchAdminData}
            />
          )}

          {/* INTERVIEWS MANAGEMENT TAB */}
          {activeTab === 'interviews' && (
            <AdminInterviewsTab
              preselectedApplication={preselectedAppForInterview}
              onClearPreselected={() => setPreselectedAppForInterview(null)}
              onInterviewsChanged={fetchAdminData}
            />
          )}

          {/* PLATFORM CONTENT MANAGEMENT TAB (CAREER ROLES & SKILLS) */}
          {activeTab === 'content' && (
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Career Role Tracks Management */}
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2 border-b border-white/10 pb-3">
                  <Layers className="w-4 h-4 text-powder-blue" /> MANAGE CAREER ROLE TRACKS ({content.careerRoles.length})
                </h3>

                <form onSubmit={handleSaveCareerRole} className="space-y-3 text-xs p-4 rounded-xl bg-slate-900/50 border border-powder-blue/15">
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Track Title (e.g. Full Stack Developer)"
                      value={roleForm.title}
                      onChange={(e) => setRoleForm({ ...roleForm, title: e.target.value })}
                      className="input-field text-xs"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Category (e.g. Full Stack)"
                      value={roleForm.category}
                      onChange={(e) => setRoleForm({ ...roleForm, category: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder="Avg Salary (e.g. $75,000 - $130,000)"
                      value={roleForm.avg_salary}
                      onChange={(e) => setRoleForm({ ...roleForm, avg_salary: e.target.value })}
                      className="input-field text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Growth Rate (e.g. +22% YoY)"
                      value={roleForm.growth_rate}
                      onChange={(e) => setRoleForm({ ...roleForm, growth_rate: e.target.value })}
                      className="input-field text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Required Skills (comma separated)"
                    value={roleForm.required_skills}
                    onChange={(e) => setRoleForm({ ...roleForm, required_skills: e.target.value })}
                    className="input-field text-xs"
                  />
                  <textarea
                    rows={2}
                    placeholder="Description..."
                    value={roleForm.description}
                    onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                    className="input-field text-xs resize-none"
                  />
                  <div className="flex justify-end gap-2">
                    {editingRoleId && (
                      <button
                        type="button"
                        onClick={() => { setEditingRoleId(null); setRoleForm(EMPTY_ROLE_FORM); }}
                        className="btn-secondary text-xs"
                      >
                        Cancel
                      </button>
                    )}
                    <button type="submit" disabled={savingContent} className="btn-primary text-xs">
                      {editingRoleId ? 'Update Track' : 'Add Career Track'}
                    </button>
                  </div>
                </form>

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {content.careerRoles.length > 0 ? (
                    content.careerRoles.map((r) => (
                      <div key={r.id} className="p-3 rounded-xl bg-slate-900/60 border border-white/10 flex items-start justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-white uppercase">{r.title} <span className="text-[10px] text-powder-blue">({r.category})</span></div>
                          <div className="text-[11px] text-slate-400">{Array.isArray(r.required_skills) ? r.required_skills.join(', ') : ''}</div>
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoleId(r.id);
                              setRoleForm({
                                title: r.title || '',
                                category: r.category || '',
                                description: r.description || '',
                                avg_salary: r.avg_salary || '',
                                growth_rate: r.growth_rate || '',
                                required_skills: Array.isArray(r.required_skills) ? r.required_skills.join(', ') : '',
                                recommended_projects: Array.isArray(r.recommended_projects) ? r.recommended_projects.join('\n') : ''
                              });
                            }}
                            className="p-1.5 text-powder-blue hover:bg-powder-blue/10 rounded-lg"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCareerRole(r.id)}
                            className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No career_roles records yet. Add one above or run Migration 14.</p>
                  )}
                </div>
              </div>

              {/* Skills Catalog Management */}
              <div className="glass-card p-6 rounded-2xl space-y-4">
                <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2 border-b border-white/10 pb-3">
                  <CheckCircle2 className="w-4 h-4 text-warm-peach" /> MANAGE SKILLS CATALOG ({content.skills.length})
                </h3>

                <form onSubmit={handleAddSkill} className="flex flex-wrap gap-2 text-xs">
                  <input
                    type="text"
                    required
                    placeholder="Skill Name (e.g. TypeScript)"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    className="input-field text-xs flex-1 min-w-[140px]"
                  />
                  <select
                    value={newSkillCategory}
                    onChange={(e) => setNewSkillCategory(e.target.value)}
                    className="input-field text-xs w-36"
                  >
                    <option value="Technical">Technical</option>
                    <option value="Frontend">Frontend</option>
                    <option value="Backend">Backend</option>
                    <option value="Database">Database</option>
                    <option value="Cloud">Cloud</option>
                    <option value="AI / ML">AI / ML</option>
                    <option value="Soft Skills">Soft Skills</option>
                  </select>
                  <button type="submit" disabled={savingContent} className="btn-primary text-xs">
                    Add Skill
                  </button>
                </form>

                <div className="flex flex-wrap gap-2 max-h-96 overflow-y-auto pt-1">
                  {content.skills.length > 0 ? (
                    content.skills.map((s) => (
                      <div key={s.id} className="px-2.5 py-1 rounded-lg bg-slate-900/70 border border-white/10 text-xs flex items-center gap-2 text-slate-200">
                        <span>{s.name} <span className="text-[10px] text-slate-400">({s.category})</span></span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSkill(s.id)}
                          className="text-red-400 hover:text-red-300 font-bold"
                          title="Delete skill"
                        >
                          &times;
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No curated skills added to public.skills yet.</p>
                  )}
                </div>
              </div>
              {/* Recent Applications Overview Strip */}
              <div className="glass-card p-6 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-powder-blue" /> RECENT CANDIDATE APPLICATIONS
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('applications')}
                    className="text-xs font-bold text-powder-blue hover:underline"
                  >
                    Manage All Applications &rarr;
                  </button>
                </div>
                {analytics?.recentApplications?.length > 0 ? (
                  <div className="divide-y divide-white/10 text-xs">
                    {analytics.recentApplications.map((ra) => (
                      <div key={ra.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white">{ra.full_name || ra.email || 'Candidate'}</span>
                          <span className="text-slate-400"> applied for </span>
                          <span className="font-semibold text-powder-blue">{ra.job_title}</span>
                          <span className="text-slate-400"> at {ra.company}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                            {ra.status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(ra.applied_at || ra.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No recent candidate applications yet.</p>
                )}
              </div>
            </div>
          )}

          {/* APPLICATIONS MANAGEMENT TAB */}
          {activeTab === 'applications' && (
            <AdminApplicationsTab
              jobs={jobs}
              onScheduleInterview={(app) => {
                setPreselectedAppForInterview(app);
                setActiveTab('interviews');
              }}
              onApplicationsChanged={fetchAdminData}
            />
          )}

          {/* INTERVIEWS MANAGEMENT TAB */}
          {activeTab === 'interviews' && (
            <AdminInterviewsTab
              preselectedApplication={preselectedAppForInterview}
              onClearPreselected={() => setPreselectedAppForInterview(null)}
              onInterviewsChanged={fetchAdminData}
            />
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

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">CATEGORY</label>
                  <input
                    type="text"
                    placeholder="e.g. Full Stack"
                    value={jobForm.category}
                    onChange={(e) => setJobForm({ ...jobForm, category: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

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

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">MINIMUM EXPERIENCE</label>
                  <input
                    type="text"
                    placeholder="e.g. 0-2 years"
                    value={jobForm.experience_required}
                    onChange={(e) => setJobForm({ ...jobForm, experience_required: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">EDUCATION REQUIREMENTS</label>
                  <input
                    type="text"
                    placeholder="e.g. B.Tech / B.E / MCA"
                    value={jobForm.education_required}
                    onChange={(e) => setJobForm({ ...jobForm, education_required: e.target.value })}
                    className="input-field text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">SALARY RANGE (OPTIONAL)</label>
                  <input
                    type="text"
                    placeholder="e.g. 6 - 10 LPA"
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
                <label className="block font-bold uppercase text-slate-400 mb-1">JOB DESCRIPTION *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe the role overview, engineering team, and scope..."
                  value={jobForm.description}
                  onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                  className="input-field text-xs font-medium resize-y"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">KEY RESPONSIBILITIES</label>
                <textarea
                  rows={3}
                  placeholder="List core responsibilities (one per line)..."
                  value={jobForm.responsibilities}
                  onChange={(e) => setJobForm({ ...jobForm, responsibilities: e.target.value })}
                  className="input-field text-xs font-medium resize-y"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jobForm.is_published}
                    onChange={(e) => setJobForm({ ...jobForm, is_published: e.target.checked, is_active: e.target.checked })}
                    className="rounded border-powder-blue/40"
                  />
                  Publish Job Immediately (visible to candidates)
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={jobForm.is_active}
                    onChange={(e) => setJobForm({ ...jobForm, is_active: e.target.checked })}
                    className="rounded border-powder-blue/40"
                  />
                  Accepting Applications (Open)
                </label>
              </div>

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
