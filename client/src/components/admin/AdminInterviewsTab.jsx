import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import {
  Calendar,
  Clock,
  Video,
  MapPin,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Pencil,
  X,
  AlertCircle
} from 'lucide-react';

const ROUNDS = ['HR Interview', 'Technical Interview', 'Managerial Interview', 'Final Interview'];
const RESULTS = ['Pending', 'Pass', 'Strong Hire', 'Hold', 'Reject'];

const EMPTY_FORM = {
  application_id: '',
  round_name: 'Technical Interview',
  interview_date: '',
  start_time: '11:00',
  duration_minutes: 45,
  time_zone: 'Asia/Kolkata (IST)',
  interview_mode: 'Online',
  meeting_url: '',
  interview_location: '',
  interviewer_name: '',
  interviewer_email: '',
  instructions: ''
};

export default function AdminInterviewsTab({ preselectedApplication = null, onClearPreselected, onInterviewsChanged }) {
  const [interviews, setInterviews] = useState([]);
  const [rescheduleRequests, setRescheduleRequests] = useState([]);
  const [eligibleApps, setEligibleApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState(null);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingInterviewId, setEditingInterviewId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Feedback / Result modal
  const [feedbackModalIv, setFeedbackModalIv] = useState(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [finalResult, setFinalResult] = useState('Pending');
  const [markSelected, setMarkSelected] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const [ivRes, appsRes] = await Promise.all([
        api.get('/admin/interviews'),
        api.get('/admin/applications')
      ]);

      if (ivRes.data?.success) {
        setInterviews(ivRes.data.interviews || []);
        setRescheduleRequests(ivRes.data.rescheduleRequests || []);
      }
      if (appsRes.data?.success) {
        const eligible = (appsRes.data.applications || []).filter((a) =>
          ['Shortlisted', 'Interview Scheduled', 'Interview Completed'].includes(a.status)
        );
        setEligibleApps(eligible);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load interview schedule.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (preselectedApplication?.id) {
      setEditingInterviewId(null);
      setForm({
        ...EMPTY_FORM,
        application_id: preselectedApplication.id
      });
      setShowScheduleModal(true);
    }
  }, [preselectedApplication]);

  const handleCloseModal = () => {
    setShowScheduleModal(false);
    setEditingInterviewId(null);
    setForm(EMPTY_FORM);
    onClearPreselected?.();
  };

  const handleOpenEdit = (iv) => {
    setEditingInterviewId(iv.id);
    setForm({
      application_id: iv.application_id,
      round_name: iv.round_name,
      interview_date: iv.interview_date ? String(iv.interview_date).slice(0, 10) : '',
      start_time: iv.start_time || '11:00',
      duration_minutes: iv.duration_minutes || 45,
      time_zone: iv.time_zone || 'Asia/Kolkata (IST)',
      interview_mode: iv.interview_mode || 'Online',
      meeting_url: iv.meeting_url || '',
      interview_location: iv.interview_location || '',
      interviewer_name: iv.interviewer_name || '',
      interviewer_email: iv.interviewer_email || '',
      instructions: iv.instructions || ''
    });
    setShowScheduleModal(true);
  };

  const handleSubmitSchedule = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      if (editingInterviewId) {
        const res = await api.put(`/admin/interviews/${editingInterviewId}`, {
          ...form,
          status: 'Rescheduled'
        });
        if (res.data?.success) {
          setBanner({ type: 'success', text: 'Interview updated and candidate notified.' });
          handleCloseModal();
          await fetchData();
          onInterviewsChanged?.();
        }
      } else {
        const res = await api.post('/admin/interviews', form);
        if (res.data?.success) {
          setBanner({
            type: 'success',
            text: res.data.message || 'Interview scheduled and candidate notified.'
          });
          handleCloseModal();
          await fetchData();
          onInterviewsChanged?.();
        }
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to save interview schedule.'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelInterview = async (iv) => {
    setBanner(null);
    try {
      const res = await api.put(`/admin/interviews/${iv.id}`, { status: 'Cancelled' });
      if (res.data?.success) {
        setBanner({ type: 'success', text: `Cancelled ${iv.round_name} and notified ${iv.candidate_name}.` });
        await fetchData();
        onInterviewsChanged?.();
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || 'Failed to cancel interview.' });
    }
  };

  const handleSaveFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackModalIv) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await api.put(`/admin/interviews/${feedbackModalIv.id}`, {
        status: 'Completed',
        feedback: feedbackText,
        final_result: finalResult,
        markSelected: markSelected && ['Pass', 'Strong Hire'].includes(finalResult),
        markRejected: finalResult === 'Reject'
      });
      if (res.data?.success) {
        setBanner({ type: 'success', text: 'Interview marked completed and evaluation saved.' });
        setFeedbackModalIv(null);
        await fetchData();
        onInterviewsChanged?.();
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || 'Failed to update interview result.' });
    } finally {
      setSaving(false);
    }
  };

  const handleReviewReschedule = async (requestId, decision) => {
    setBanner(null);
    try {
      const res = await api.patch(`/admin/reschedule-requests/${requestId}`, { decision });
      if (res.data?.success) {
        setBanner({
          type: 'success',
          text: `Reschedule request ${decision.toLowerCase()} and candidate notified.`
        });
        await fetchData();
        onInterviewsChanged?.();
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.response?.data?.message || 'Failed to review reschedule request.' });
    }
  };

  const pendingReschedules = rescheduleRequests.filter((r) => r.status === 'Pending');

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black uppercase text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-powder-blue" /> INTERVIEW SCHEDULING &amp; ROUNDS
          </h3>
          <p className="text-xs text-slate-400">
            Schedule interviews for shortlisted candidates, review reschedule requests, and record round outcomes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingInterviewId(null);
              setForm(EMPTY_FORM);
              setShowScheduleModal(true);
            }}
            className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Schedule Interview
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Pending Reschedule Requests */}
      {pendingReschedules.length > 0 && (
        <div className="glass-card p-5 rounded-2xl border border-warm-peach/35 space-y-3">
          <h4 className="text-xs font-black uppercase text-warm-peach flex items-center gap-2">
            <AlertCircle className="w-4 h-4" /> Pending Candidate Reschedule Requests ({pendingReschedules.length})
          </h4>
          <div className="space-y-2.5">
            {pendingReschedules.map((req) => (
              <div
                key={req.id}
                className="p-3.5 rounded-xl bg-slate-900/70 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-bold text-white">
                    {req.candidate_name} ({req.candidate_email}) — {req.job_title}
                  </div>
                  <div className="text-powder-blue font-semibold">
                    Requested New Slot: {req.requested_date} at {req.requested_time} ({req.requested_time_zone})
                  </div>
                  <div className="text-slate-300 italic">Reason: &ldquo;{req.reason}&rdquo;</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleReviewReschedule(req.id, 'Approved')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewReschedule(req.id, 'Rejected')}
                    className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 font-bold inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scheduled Interviews List */}
      <div className="glass-card rounded-2xl overflow-x-auto border border-slate-200 dark:border-white/10">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-powder-blue" /> Loading interviews...
          </div>
        ) : interviews.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 space-y-2">
            <Calendar className="w-8 h-8 text-slate-500 mx-auto" />
            <p>No interviews scheduled yet. Shortlist a candidate in Applications, then click Schedule Interview.</p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-900/40">
                <th className="py-3.5 px-4">CANDIDATE &amp; ROLE</th>
                <th className="py-3.5 px-4">ROUND &amp; SLOT</th>
                <th className="py-3.5 px-4">MODE / INTERVIEWER</th>
                <th className="py-3.5 px-4">STATUS / RESULT</th>
                <th className="py-3.5 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {interviews.map((iv) => (
                <tr key={iv.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-white">{iv.candidate_name}</div>
                    <div className="text-[11px] text-powder-blue">{iv.job_title} • {iv.company}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-white">{iv.round_name}</div>
                    <div className="text-[11px] text-slate-300 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3 text-powder-blue" />
                      <span>{iv.interview_date} at {iv.start_time} ({iv.duration_minutes}m, {iv.time_zone})</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1 font-semibold text-slate-200">
                      {iv.interview_mode === 'Online' ? <Video className="w-3.5 h-3.5 text-powder-blue" /> : <MapPin className="w-3.5 h-3.5 text-warm-peach" />}
                      <span>{iv.interview_mode}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {iv.interviewer_name} ({iv.interviewer_email})
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                      iv.status === 'Completed'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        : iv.status === 'Cancelled'
                          ? 'bg-red-500/15 border-red-500/30 text-red-400'
                          : 'bg-powder-blue/20 border-powder-blue/40 text-powder-blue'
                    }`}>
                      {iv.status}
                    </span>
                    {iv.final_result && iv.final_result !== 'Pending' && (
                      <div className="text-[10px] font-bold text-warm-peach mt-1">Result: {iv.final_result}</div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {iv.status !== 'Cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(iv)}
                            title="Edit / Reschedule"
                            className="p-1.5 rounded-lg border border-powder-blue/30 text-powder-blue hover:bg-powder-blue/15"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFeedbackModalIv(iv);
                              setFeedbackText(iv.feedback || '');
                              setFinalResult(iv.final_result || 'Pass');
                              setMarkSelected(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold"
                          >
                            Complete / Feedback
                          </button>
                          {iv.status !== 'Completed' && (
                            <button
                              type="button"
                              onClick={() => handleCancelInterview(iv)}
                              className="px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-[11px] font-bold"
                            >
                              Cancel
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Schedule / Edit Interview Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-2xl w-full p-6 sm:p-8 rounded-2xl border border-powder-blue/30 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-black uppercase text-white">
                {editingInterviewId ? 'Edit / Reschedule Interview' : 'Schedule Candidate Interview'}
              </h3>
              <button type="button" onClick={handleCloseModal} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {banner && banner.type === 'error' && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {banner.text}
              </div>
            )}

            <form onSubmit={handleSubmitSchedule} className="space-y-4 text-xs">
              {!editingInterviewId && (
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">SHORTLISTED CANDIDATE &amp; JOB *</label>
                  <select
                    required
                    value={form.application_id}
                    onChange={(e) => setForm({ ...form, application_id: e.target.value })}
                    className="input-field h-10 text-xs"
                  >
                    <option value="">Select shortlisted application...</option>
                    {eligibleApps.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.candidate_name} ({app.candidate_email}) — {app.job_title} @ {app.company} [{app.status}]
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEW ROUND *</label>
                  <select
                    value={form.round_name}
                    onChange={(e) => setForm({ ...form, round_name: e.target.value })}
                    className="input-field h-10 text-xs"
                  >
                    {ROUNDS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEW MODE *</label>
                  <select
                    value={form.interview_mode}
                    onChange={(e) => setForm({ ...form, interview_mode: e.target.value })}
                    className="input-field h-10 text-xs"
                  >
                    <option value="Online">Online (Video Call)</option>
                    <option value="Offline">Offline (In-Person)</option>
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">DATE *</label>
                  <input
                    type="date"
                    required
                    value={form.interview_date}
                    onChange={(e) => setForm({ ...form, interview_date: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">START TIME *</label>
                  <input
                    type="time"
                    required
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">DURATION (MIN)</label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={form.duration_minutes}
                    onChange={(e) => setForm({ ...form, duration_minutes: Number(e.target.value) })}
                    className="input-field h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">TIME ZONE *</label>
                  <input
                    type="text"
                    required
                    value={form.time_zone}
                    onChange={(e) => setForm({ ...form, time_zone: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
              </div>

              {form.interview_mode === 'Online' ? (
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">MEETING URL *</label>
                  <input
                    type="url"
                    required
                    placeholder="https://meet.google.com/xxx-xxxx-xxx"
                    value={form.meeting_url}
                    onChange={(e) => setForm({ ...form, meeting_url: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEW LOCATION / VENUE *</label>
                  <input
                    type="text"
                    required
                    placeholder="Office address & floor"
                    value={form.interview_location}
                    onChange={(e) => setForm({ ...form, interview_location: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEWER NAME *</label>
                  <input
                    type="text"
                    required
                    placeholder="Priya Sharma (Tech Lead)"
                    value={form.interviewer_name}
                    onChange={(e) => setForm({ ...form, interviewer_name: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEWER EMAIL *</label>
                  <input
                    type="email"
                    required
                    placeholder="priya@company.com"
                    value={form.interviewer_email}
                    onChange={(e) => setForm({ ...form, interviewer_email: e.target.value })}
                    className="input-field h-10 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">ADDITIONAL INSTRUCTIONS</label>
                <textarea
                  rows={3}
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                  placeholder="Preparation notes, system check guidelines, or documents to carry..."
                  className="input-field text-xs resize-y"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={handleCloseModal} className="btn-secondary text-xs">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary text-xs">
                  {saving ? 'Saving...' : editingInterviewId ? 'Save Updated Slot' : 'Confirm & Notify Candidate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mark Completed & Add Feedback Modal */}
      {feedbackModalIv && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-lg w-full p-6 rounded-2xl border border-powder-blue/30 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-black uppercase text-white">
                Complete {feedbackModalIv.round_name} — {feedbackModalIv.candidate_name}
              </h3>
              <button type="button" onClick={() => setFeedbackModalIv(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFeedback} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">FINAL ROUND RESULT</label>
                <select
                  value={finalResult}
                  onChange={(e) => setFinalResult(e.target.value)}
                  className="input-field h-10 text-xs"
                >
                  {RESULTS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">INTERVIEW FEEDBACK</label>
                <textarea
                  rows={4}
                  required
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="Summarize candidate technical performance, communication, and next round readiness..."
                  className="input-field text-xs"
                />
              </div>
              {['Pass', 'Strong Hire'].includes(finalResult) && (
                <label className="flex items-center gap-2 text-emerald-300 font-semibold">
                  <input
                    type="checkbox"
                    checked={markSelected}
                    onChange={(e) => setMarkSelected(e.target.checked)}
                  />
                  <span>Also mark application status as Final Selected</span>
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setFeedbackModalIv(null)} className="btn-secondary text-xs">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary text-xs">
                  {saving ? 'Saving...' : 'Save Evaluation & Mark Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
