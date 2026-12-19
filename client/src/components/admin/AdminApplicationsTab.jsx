import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  Search,
  Sparkles,
  Download,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  FileText,
  ExternalLink,
  Calendar,
  Users,
  X,
  BarChart2
} from 'lucide-react';

const APPLICATION_STATUSES = [
  'Applied',
  'Under Review',
  'AI Evaluated',
  'Shortlisted',
  'Rejected',
  'Interview Scheduled',
  'Interview Completed',
  'Selected'
];

function getStatusBadgeClass(status) {
  switch (status) {
    case 'Shortlisted':
    case 'Selected':
      return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';
    case 'Interview Scheduled':
    case 'Interview Completed':
      return 'bg-powder-blue/20 border-powder-blue/40 text-powder-blue';
    case 'AI Evaluated':
    case 'Under Review':
      return 'bg-warm-peach/20 border-warm-peach/40 text-warm-peach';
    case 'Rejected':
      return 'bg-red-500/15 border-red-500/30 text-red-400';
    default:
      return 'bg-slate-800 border-slate-700 text-slate-300';
  }
}

function getRecBadgeClass(rec) {
  if (rec === 'Strong Match') return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';
  if (rec === 'Low Match') return 'bg-red-500/15 border-red-500/30 text-red-400';
  return 'bg-warm-peach/20 border-warm-peach/40 text-warm-peach';
}

export default function AdminApplicationsTab({ jobs = [], onScheduleInterview, onApplicationsChanged }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [jobFilter, setJobFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Detail modal & AI evaluation state
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [evaluatingId, setEvaluatingId] = useState(null);
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusDraft, setStatusDraft] = useState('Under Review');
  const [notesDraft, setNotesDraft] = useState('');
  const [actionBanner, setActionBanner] = useState(null);

  // Compare modal state
  const [compareData, setCompareData] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  const fetchApplications = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (jobFilter !== 'all') params.set('jobId', jobFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await api.get(`/admin/applications?${params.toString()}`);
      if (res.data?.success) {
        setApplications(res.data.applications || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [jobFilter, statusFilter, dateFrom, dateTo]);

  const openDetailModal = async (app) => {
    setLoadingDetail(true);
    setActionBanner(null);
    setStatusDraft(app.status || 'Under Review');
    setNotesDraft(app.admin_notes || '');
    setSelectedDetail(app);
    try {
      const res = await api.get(`/admin/applications/${app.id}`);
      if (res.data?.success && res.data.application) {
        setSelectedDetail(res.data.application);
        setStatusDraft(res.data.application.status || 'Under Review');
        setNotesDraft(res.data.application.admin_notes || '');
      }
    } catch (err) {
      setActionBanner({ type: 'error', text: err.response?.data?.message || 'Failed to load full applicant profile.' });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleEvaluateAI = async (appId, forceReevaluate = false) => {
    setEvaluatingId(appId);
    setActionBanner(null);
    try {
      const res = await api.post(`/admin/applications/${appId}/evaluate`, { forceReevaluate });
      if (res.data?.success && res.data.evaluation) {
        setActionBanner({
          type: 'success',
          text: res.data.cached
            ? 'Loaded existing AI evaluation. Click "Re-run AI Evaluation" for a fresh run.'
            : `AI evaluation saved: ${res.data.evaluation.overall_score}/100 (${res.data.evaluation.ai_recommendation}).`
        });
        await fetchApplications();
        if (selectedDetail?.id === appId) {
          await openDetailModal({ ...selectedDetail, id: appId });
        }
        onApplicationsChanged?.();
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'AI evaluation failed.'
      });
    } finally {
      setEvaluatingId(null);
    }
  };

  const handleSaveStatusAndNotes = async (appId, explicitStatus = null) => {
    setSavingStatus(true);
    setActionBanner(null);
    const nextStatus = explicitStatus || statusDraft;
    try {
      const res = await api.patch(`/admin/applications/${appId}/status`, {
        status: nextStatus,
        admin_notes: notesDraft
      });
      if (res.data?.success) {
        setStatusDraft(nextStatus);
        setActionBanner({
          type: 'success',
          text: `Application updated to "${nextStatus}" and candidate notified.`
        });
        await fetchApplications();
        if (selectedDetail?.id === appId) {
          setSelectedDetail((prev) => (prev ? { ...prev, status: nextStatus, admin_notes: notesDraft } : prev));
        }
        onApplicationsChanged?.();
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update application status.'
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleDownloadResume = async (appId) => {
    setActionBanner(null);
    try {
      const res = await api.get(`/admin/applications/${appId}/resume-url`);
      if (res.data?.success && res.data.signedUrl) {
        window.open(res.data.signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Unable to generate secure resume download link.'
      });
    }
  };

  const handleCompareForJob = async (targetJobId) => {
    if (!targetJobId || targetJobId === 'all') return;
    setLoadingCompare(true);
    setActionBanner(null);
    try {
      const res = await api.get(`/admin/jobs/${targetJobId}/compare`);
      if (res.data?.success) {
        setCompareData(res.data);
      }
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load candidate comparison.'
      });
    } finally {
      setLoadingCompare(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Unified Applications Container: Filters + Content Area */}
      <div className="glass-card rounded-2xl border border-powder-blue/20 overflow-hidden">
        {/* Filter Controls */}
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="relative md:col-span-5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search candidate name, email, or job..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchApplications()}
                className="input-field input-field-with-icon pl-10 h-10 text-xs w-full"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={jobFilter}
                onChange={(e) => setJobFilter(e.target.value)}
                className="input-field h-10 text-xs px-3 w-full"
                aria-label="Filter by Job"
              >
                <option value="all">All Published Jobs</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} — {j.company || j.company_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field h-10 text-xs px-3 w-full"
                aria-label="Filter by Status"
              >
                <option value="all">All Statuses</option>
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-white/10 text-xs">
            <span className="text-slate-400">
              Showing <strong className="text-white">{applications.length}</strong> application(s)
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400">From</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="input-field h-9 text-xs px-2.5 !w-36"
                  title="From date"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400">To</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="input-field h-9 text-xs px-2.5 !w-36"
                  title="To date"
                />
              </div>
              {jobFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => handleCompareForJob(jobFilter)}
                  disabled={loadingCompare}
                  className="h-9 px-3 rounded-xl bg-warm-peach/20 border border-warm-peach/40 text-warm-peach font-bold text-[11px] inline-flex items-center gap-1.5"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  <span>{loadingCompare ? 'Loading...' : 'Compare Candidates'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={fetchApplications}
                className="h-9 px-3 rounded-xl bg-powder-blue/15 border border-powder-blue/30 text-powder-blue font-bold text-[11px] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {actionBanner && (
            <div
              className={`p-3 rounded-xl text-xs font-bold border flex items-center justify-between gap-2 ${
                actionBanner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              <span>{actionBanner.text}</span>
              <button type="button" onClick={() => setActionBanner(null)}><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={fetchApplications} className="underline font-bold">Retry</button>
            </div>
          )}
        </div>

        {/* Applications List / Compact Empty State inside Same Unified Container */}
        {!error && (
          <div className="border-t border-white/10">
            {loading ? (
              <div className="py-6 px-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-powder-blue" />
                <span>Loading recruitment applications...</span>
              </div>
            ) : applications.length === 0 ? (
              <div className="py-6 px-4 flex items-center justify-center gap-2.5 text-xs text-slate-400">
                <Users className="w-4 h-4 text-slate-500 shrink-0" />
                <span>No candidate applications match the current filters.</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-900/40">
                <th className="py-3.5 px-4">CANDIDATE</th>
                <th className="py-3.5 px-4">JOB ROLE</th>
                <th className="py-3.5 px-4">AI MATCH</th>
                <th className="py-3.5 px-4">STATUS</th>
                <th className="py-3.5 px-4">APPLIED</th>
                <th className="py-3.5 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {applications.map((app) => {
                const aiEval = app.aiEvaluation;
                return (
                  <tr key={app.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{app.candidate_name}</div>
                      <div className="text-[11px] text-slate-400">{app.candidate_email}</div>
                      {app.candidate_location && (
                        <div className="text-[10px] text-slate-500">{app.candidate_location}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-800 dark:text-slate-100">{app.job_title}</div>
                      <div className="text-[11px] text-powder-blue">{app.company}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {aiEval ? (
                        <div className="space-y-1">
                          <span className="font-black text-powder-blue">{aiEval.overall_score}/100</span>
                          <div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getRecBadgeClass(aiEval.ai_recommendation)}`}>
                              {aiEval.ai_recommendation}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEvaluateAI(app.id, false)}
                          disabled={evaluatingId === app.id}
                          className="px-2.5 py-1 rounded-lg bg-powder-blue/15 border border-powder-blue/30 text-powder-blue font-bold text-[10px] inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{evaluatingId === app.id ? 'Evaluating...' : 'Run AI Match'}</span>
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadgeClass(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[11px] text-slate-400">
                      {new Date(app.applied_at || app.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetailModal(app)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold"
                        >
                          Inspect
                        </button>
                        {(app.resume_id || app.resume_path) && (
                          <button
                            type="button"
                            onClick={() => handleDownloadResume(app.id)}
                            title="Download Resume"
                            className="p-1.5 rounded-lg border border-powder-blue/30 text-powder-blue hover:bg-powder-blue/15"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {app.status === 'Shortlisted' && onScheduleInterview && (
                          <button
                            type="button"
                            onClick={() => onScheduleInterview(app)}
                            className="px-2.5 py-1 rounded-lg bg-warm-peach/20 border border-warm-peach/40 text-warm-peach text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Calendar className="w-3 h-3" /> Schedule
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Candidate Comparison Modal */}
      {compareData && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-4xl w-full p-6 rounded-2xl border border-warm-peach/30 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-black uppercase text-white">
                  CANDIDATE COMPARISON — {compareData.job?.title}
                </h3>
                <p className="text-xs text-slate-400">
                  Ranked by AI match scores (decision-support only — human administrator makes the final selection).
                </p>
              </div>
              <button type="button" onClick={() => setCompareData(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {compareData.candidates?.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No applications found for this job yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] uppercase text-slate-400">
                      <th className="py-2.5 px-3">Candidate</th>
                      <th className="py-2.5 px-3">Overall</th>
                      <th className="py-2.5 px-3">Skills</th>
                      <th className="py-2.5 px-3">Exp</th>
                      <th className="py-2.5 px-3">Edu</th>
                      <th className="py-2.5 px-3">Projects</th>
                      <th className="py-2.5 px-3">AI Signal</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {compareData.candidates.map((c) => (
                      <tr key={c.applicationId}>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-white">{c.fullName}</div>
                          <div className="text-[10px] text-slate-400">{c.email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-black text-powder-blue">
                          {c.evaluation ? `${c.evaluation.overall_score}%` : '—'}
                        </td>
                        <td className="py-2.5 px-3">{c.evaluation ? `${c.evaluation.technical_skills_match}%` : '—'}</td>
                        <td className="py-2.5 px-3">{c.evaluation ? `${c.evaluation.experience_match}%` : '—'}</td>
                        <td className="py-2.5 px-3">{c.evaluation ? `${c.evaluation.education_match}%` : '—'}</td>
                        <td className="py-2.5 px-3">{c.evaluation ? `${c.evaluation.project_relevance}%` : '—'}</td>
                        <td className="py-2.5 px-3">
                          {c.evaluation ? (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getRecBadgeClass(c.evaluation.ai_recommendation)}`}>
                              {c.evaluation.ai_recommendation}
                            </span>
                          ) : 'Not evaluated'}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-300">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Applicant Profile, AI Report & Status Management Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-4xl w-full p-6 sm:p-8 rounded-2xl border border-powder-blue/30 max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-powder-blue">
                  Application Review • {selectedDetail.job_title} ({selectedDetail.company})
                </div>
                <h3 className="text-xl font-black text-white mt-1">
                  {selectedDetail.full_name || selectedDetail.candidateProfile?.full_name || selectedDetail.candidate_name}
                </h3>
                <p className="text-xs text-slate-400">
                  {selectedDetail.email || selectedDetail.candidate_email} • {selectedDetail.phone || selectedDetail.candidate_phone || 'No phone'} • {selectedDetail.current_location || selectedDetail.candidate_location || 'Location not specified'}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedDetail(null)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionBanner && (
              <div className={`p-3 rounded-xl text-xs font-bold border ${
                actionBanner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}>
                {actionBanner.text}
              </div>
            )}

            {loadingDetail ? (
              <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-powder-blue" /> Loading complete applicant file...
              </div>
            ) : (
              <div className="space-y-5 text-xs">
                {/* Resume & External Links */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {(selectedDetail.resume_id || selectedDetail.resume_path) && (
                    <button
                      type="button"
                      onClick={() => handleDownloadResume(selectedDetail.id)}
                      className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Resume ({selectedDetail.resume_file_name || 'PDF/DOCX'})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleEvaluateAI(selectedDetail.id, Boolean(selectedDetail.aiEvaluation))}
                    disabled={evaluatingId === selectedDetail.id}
                    className="btn-secondary text-xs py-2 px-4 inline-flex items-center gap-1.5 border border-powder-blue/40 text-powder-blue"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {evaluatingId === selectedDetail.id
                      ? 'Running Groq AI Evaluation...'
                      : selectedDetail.aiEvaluation
                        ? 'Re-run AI Evaluation'
                        : 'Run AI Profile Match'}
                  </button>
                  {selectedDetail.github_url && (
                    <a href={selectedDetail.github_url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 inline-flex items-center gap-1">
                      GitHub <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {selectedDetail.linkedin_url && (
                    <a href={selectedDetail.linkedin_url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 inline-flex items-center gap-1">
                      LinkedIn <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {selectedDetail.portfolio_url && (
                    <a href={selectedDetail.portfolio_url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-xl bg-slate-800 text-slate-200 inline-flex items-center gap-1">
                      Portfolio <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {/* Submitted Profile Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="glass-panel p-4 rounded-xl border border-white/10 space-y-2">
                    <h4 className="text-[11px] font-black uppercase text-powder-blue">Education &amp; Skills</h4>
                    <p className="text-slate-200">
                      <strong>College / University:</strong> {selectedDetail.college_university || 'Not specified'}{' '}
                      {selectedDetail.graduation_year ? `(${selectedDetail.graduation_year})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(selectedDetail.skills || []).map((s, i) => (
                        <span key={i} className="px-2 py-0.5 rounded bg-powder-blue/15 text-powder-blue border border-powder-blue/30 text-[10px] font-bold">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="glass-panel p-4 rounded-xl border border-white/10 space-y-2">
                    <h4 className="text-[11px] font-black uppercase text-powder-blue">Experience &amp; Projects</h4>
                    {Array.isArray(selectedDetail.work_experience) && selectedDetail.work_experience.length > 0 ? (
                      <ul className="list-disc pl-4 text-slate-300 space-y-1">
                        {selectedDetail.work_experience.slice(0, 3).map((e, i) => (
                          <li key={i}>{typeof e === 'string' ? e : e.role || e.title || e.summary || JSON.stringify(e)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-400">No work experience listed.</p>
                    )}
                    {Array.isArray(selectedDetail.projects) && selectedDetail.projects.length > 0 && (
                      <ul className="list-disc pl-4 text-slate-300 space-y-1 pt-1 border-t border-white/10">
                        {selectedDetail.projects.slice(0, 3).map((p, i) => (
                          <li key={i}>{typeof p === 'string' ? p : p.title || p.name || p.summary || JSON.stringify(p)}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* AI Evaluation Report Card */}
                {selectedDetail.aiEvaluation && (
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-powder-blue/30 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <h4 className="text-xs font-black uppercase text-powder-blue flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-warm-peach" /> AI CANDIDATE EVALUATION REPORT
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          Decision-support only — Administrator retains full hiring discretion.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-2xl font-black text-white">{selectedDetail.aiEvaluation.overall_score}/100</span>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getRecBadgeClass(selectedDetail.aiEvaluation.ai_recommendation)}`}>
                          {selectedDetail.aiEvaluation.ai_recommendation}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { label: 'Technical Skills', val: selectedDetail.aiEvaluation.technical_skills_match },
                        { label: 'Experience Match', val: selectedDetail.aiEvaluation.experience_match },
                        { label: 'Education Match', val: selectedDetail.aiEvaluation.education_match },
                        { label: 'Project Relevance', val: selectedDetail.aiEvaluation.project_relevance }
                      ].map((m) => (
                        <div key={m.label} className="p-3 rounded-xl bg-slate-950/60 border border-white/10">
                          <div className="text-[10px] font-bold uppercase text-slate-400">{m.label}</div>
                          <div className="text-lg font-black text-powder-blue mt-0.5">{m.val}%</div>
                        </div>
                      ))}
                    </div>

                    {selectedDetail.aiEvaluation.relevant_experience_summary && (
                      <div className="p-3 rounded-xl bg-white/5 text-slate-200 leading-relaxed">
                        <strong>Relevant Experience Summary:</strong> {selectedDetail.aiEvaluation.relevant_experience_summary}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                        <div className="text-[10px] font-bold uppercase text-emerald-400 mb-1">Strengths</div>
                        <ul className="list-disc pl-4 text-slate-200 space-y-1 text-[11px]">
                          {(selectedDetail.aiEvaluation.strengths || []).map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                      <div className="p-3 rounded-xl bg-warm-peach/10 border border-warm-peach/25">
                        <div className="text-[10px] font-bold uppercase text-warm-peach mb-1">Weaknesses / Gaps</div>
                        <ul className="list-disc pl-4 text-slate-200 space-y-1 text-[11px]">
                          {(selectedDetail.aiEvaluation.weaknesses || []).map((w, i) => <li key={i}>{w}</li>)}
                        </ul>
                      </div>
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20">
                        <div className="text-[10px] font-bold uppercase text-red-400 mb-1">Missing Skills</div>
                        <ul className="list-disc pl-4 text-slate-200 space-y-1 text-[11px]">
                          {(selectedDetail.aiEvaluation.missing_skills || []).map((ms, i) => <li key={i}>{ms}</li>)}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {/* Admin Decision, Status Update & Internal Notes */}
                <div className="glass-panel p-4 rounded-xl border border-warm-peach/25 space-y-3">
                  <h4 className="text-[11px] font-black uppercase text-warm-peach">Admin Decision &amp; Internal Notes</h4>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Application Status</label>
                      <select
                        value={statusDraft}
                        onChange={(e) => setStatusDraft(e.target.value)}
                        className="input-field h-10 text-xs"
                      >
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Internal Admin Notes (Not visible to candidate)</label>
                      <input
                        type="text"
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Add internal review notes..."
                        className="input-field h-10 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveStatusAndNotes(selectedDetail.id, 'Shortlisted')}
                        disabled={savingStatus}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Shortlist Candidate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveStatusAndNotes(selectedDetail.id, 'Rejected')}
                        disabled={savingStatus}
                        className="px-3.5 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      {statusDraft === 'Shortlisted' && onScheduleInterview && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetApp = selectedDetail;
                            setSelectedDetail(null);
                            onScheduleInterview(targetApp);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-warm-peach/20 border border-warm-peach/40 text-warm-peach font-bold text-xs inline-flex items-center gap-1.5"
                        >
                          <Calendar className="w-3.5 h-3.5" /> Schedule Interview
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveStatusAndNotes(selectedDetail.id)}
                      disabled={savingStatus}
                      className="btn-primary text-xs py-2 px-5"
                    >
                      {savingStatus ? 'Saving...' : 'Save Status & Notes'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
