import React, { useState, useEffect } from 'react';
import api from '../services/api';
import {
  Bell,
  Calendar,
  Clock,
  Video,
  MapPin,
  ExternalLink,
  CheckCheck,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';

export default function RecruitmentNotificationsPanel({ compact = false }) {
  const [interviews, setInterviews] = useState({ upcoming: [], previous: [], all: [] });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [rescheduleModalIv, setRescheduleModalIv] = useState(null);
  const [reqDate, setReqDate] = useState('');
  const [reqTime, setReqTime] = useState('');
  const [reqZone, setReqZone] = useState('Asia/Kolkata (IST)');
  const [reqReason, setReqReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchRecruitmentFeed = async () => {
    setLoading(true);
    try {
      const [ivRes, notifRes] = await Promise.allSettled([
        api.get('/recruitment/interviews'),
        api.get('/recruitment/notifications')
      ]);

      if (ivRes.status === 'fulfilled' && ivRes.value?.data?.success) {
        setInterviews({
          upcoming: ivRes.value.data.upcoming || [],
          previous: ivRes.value.data.previous || [],
          all: ivRes.value.data.all || []
        });
      }
      if (notifRes.status === 'fulfilled' && notifRes.value?.data?.success) {
        setNotifications(notifRes.value.data.notifications || []);
        setUnreadCount(notifRes.value.data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Notice loading recruitment notifications:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecruitmentFeed();
  }, []);

  const handleMarkRead = async (id = 'all') => {
    try {
      await api.patch(`/recruitment/notifications/${id}/read`);
      await fetchRecruitmentFeed();
    } catch {}
  };

  const handleRequestReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleModalIv) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.post(`/recruitment/interviews/${rescheduleModalIv.id}/reschedule`, {
        requested_date: reqDate,
        requested_time: reqTime,
        requested_time_zone: reqZone,
        reason: reqReason
      });
      if (res.data?.success) {
        setFeedback({ type: 'success', text: res.data.message });
        setRescheduleModalIv(null);
        setReqDate('');
        setReqTime('');
        setReqReason('');
        await fetchRecruitmentFeed();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to submit reschedule request.'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold border flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <span className="flex items-center gap-1.5">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* UPCOMING INTERVIEWS */}
      <div className="glass-card p-6 rounded-2xl border border-powder-blue/25 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-powder-blue" /> UPCOMING RECRUITMENT INTERVIEWS ({interviews.upcoming.length})
          </h3>
          <button type="button" onClick={fetchRecruitmentFeed} className="text-xs font-bold text-powder-blue hover:underline flex items-center gap-1">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {loading ? (
          <p className="text-xs text-slate-400 py-4 text-center">Loading scheduled interviews...</p>
        ) : interviews.upcoming.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No upcoming interviews scheduled yet. Apply for published jobs to enter the hiring pipeline.
          </p>
        ) : (
          <div className="space-y-3">
            {interviews.upcoming.map((iv) => {
              const hasPendingReschedule = (iv.rescheduleRequests || []).some((r) => r.status === 'Pending');
              return (
                <div key={iv.id} className="p-4 rounded-xl glass-panel border border-powder-blue/25 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-black text-slate-900 dark:text-white uppercase">
                        {iv.job_title} {iv.company ? `— ${iv.company}` : ''}
                      </h4>
                      <p className="text-[11px] font-bold text-powder-blue">{iv.round_name}</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-powder-blue/20 text-powder-blue border border-powder-blue/30">
                      {iv.status}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-warm-peach" />
                      <span>
                        {iv.interview_date} at {iv.start_time} ({iv.duration_minutes}m, {iv.time_zone})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {iv.interview_mode === 'Online' ? <Video className="w-3.5 h-3.5 text-powder-blue" /> : <MapPin className="w-3.5 h-3.5 text-warm-peach" />}
                      <span>
                        {iv.interview_mode === 'Online' ? 'Online Video Call' : iv.interview_location}
                      </span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    <strong>Interviewer:</strong> {iv.interviewer_name} ({iv.interviewer_email})
                  </div>

                  {iv.instructions && (
                    <div className="p-2.5 rounded-lg bg-slate-900/5 dark:bg-slate-900/60 border border-white/10 text-[11px] text-slate-600 dark:text-slate-300">
                      <strong>Instructions:</strong> {iv.instructions}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {iv.interview_mode === 'Online' && iv.meeting_url ? (
                      <a
                        href={iv.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-1.5 rounded-lg bg-powder-blue text-slate-950 font-black text-[11px] inline-flex items-center gap-1.5"
                      >
                        Join Interview Meeting <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : <span />}

                    {hasPendingReschedule ? (
                      <span className="px-2.5 py-1 rounded-lg bg-warm-peach/15 border border-warm-peach/30 text-warm-peach text-[10px] font-bold">
                        Reschedule Request Pending Admin Approval
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleModalIv(iv);
                          setReqZone(iv.time_zone || 'Asia/Kolkata (IST)');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-warm-peach/40 text-warm-peach hover:bg-warm-peach/10 text-[11px] font-bold"
                      >
                        Request Reschedule
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Previous / Cancelled Interviews (when expanded) */}
        {!compact && interviews.previous.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            <h4 className="text-[11px] font-black uppercase text-slate-400">
              Previous &amp; Cancelled Interviews ({interviews.previous.length})
            </h4>
            {interviews.previous.map((iv) => (
              <div key={iv.id} className="p-3 rounded-xl bg-slate-900/40 border border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-white">{iv.job_title}</span> — {iv.round_name} ({iv.interview_date} at {iv.start_time})
                  {iv.feedback && <p className="text-[11px] text-slate-400 mt-1">Feedback: {iv.feedback}</p>}
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  iv.status === 'Cancelled' ? 'bg-red-500/15 text-red-400' : 'bg-emerald-500/15 text-emerald-400'
                }`}>
                  {iv.status}{iv.final_result && iv.final_result !== 'Pending' ? ` • ${iv.final_result}` : ''}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* IN-APP NOTIFICATIONS */}
      <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-warm-peach" /> NOTIFICATIONS ({unreadCount} unread)
          </h3>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => handleMarkRead('all')}
              className="text-[11px] font-bold text-powder-blue hover:underline inline-flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
            No notifications yet. Application status updates and interview invites will appear here.
          </p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {(compact ? notifications.slice(0, 5) : notifications).map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && handleMarkRead(n.id)}
                className={`p-3 rounded-xl border text-xs transition cursor-pointer ${
                  n.is_read
                    ? 'bg-slate-900/30 border-white/5 text-slate-400'
                    : 'bg-powder-blue/10 border-powder-blue/35 text-slate-900 dark:text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{n.title}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {new Date(n.created_at).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-[11px] mt-1 opacity-90">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Candidate Reschedule Request Modal */}
      {rescheduleModalIv && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-md w-full p-6 rounded-2xl border border-warm-peach/30 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-black uppercase text-white">Request Interview Reschedule</h3>
              <button type="button" onClick={() => setRescheduleModalIv(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-slate-300">
              Current Slot: <strong>{rescheduleModalIv.interview_date} at {rescheduleModalIv.start_time}</strong>. Submitting this request sends it for Administrator approval before any time changes.
            </p>
            <form onSubmit={handleRequestReschedule} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">Preferred Date *</label>
                  <input type="date" required value={reqDate} onChange={(e) => setReqDate(e.target.value)} className="input-field h-10 text-xs" />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-400 mb-1">Preferred Time *</label>
                  <input type="time" required value={reqTime} onChange={(e) => setReqTime(e.target.value)} className="input-field h-10 text-xs" />
                </div>
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Time Zone</label>
                <input type="text" value={reqZone} onChange={(e) => setReqZone(e.target.value)} className="input-field h-10 text-xs" />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Reason for Rescheduling *</label>
                <textarea rows={3} required value={reqReason} onChange={(e) => setReqReason(e.target.value)} placeholder="Explain schedule conflict..." className="input-field text-xs" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRescheduleModalIv(null)} className="btn-secondary text-xs">Cancel</button>
                <button type="submit" disabled={submitting} className="btn-primary text-xs">
                  {submitting ? 'Sending...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
