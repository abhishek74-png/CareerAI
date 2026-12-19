import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { supabase } from '../../services/supabase';
import { resumeService } from '../../services/resumeService';
import {
  X,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  FileText,
  Send,
  RefreshCw
} from 'lucide-react';

export default function JobApplicationModal({ job, onClose, onSubmitted }) {
  const { user } = useAuth();
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [existingResumes, setExistingResumes] = useState([]);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [newResumeFile, setNewResumeFile] = useState(null);
  const [uploadingResume, setUploadingResume] = useState(false);

  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    current_location: user?.location || '',
    college_university: '',
    graduation_year: '',
    education_summary: '',
    skills: Array.isArray(user?.skills) ? user.skills.join(', ') : '',
    work_experience: '',
    projects: '',
    portfolio_url: user?.portfolio_url || '',
    github_url: user?.github_url || '',
    linkedin_url: user?.linkedin_url || '',
    notes: ''
  });

  useEffect(() => {
    let active = true;
    const loadCandidateData = async () => {
      setLoadingProfile(true);
      try {
        const [profRes, resumesQuery, analysisRes] = await Promise.allSettled([
          api.get('/auth/profile'),
          user?.user_id
            ? supabase
                .from('resumes')
                .select('id, file_name, file_path, uploaded_at')
                .eq('user_id', user.user_id)
                .order('uploaded_at', { ascending: false })
            : Promise.resolve({ data: [] }),
          api.get('/resumes/analysis').catch(() => ({ data: null }))
        ]);

        if (!active) return;

        const profile = profRes.status === 'fulfilled' && profRes.value?.data?.profile ? profRes.value.data.profile : user || {};
        const resumesList =
          resumesQuery.status === 'fulfilled' && Array.isArray(resumesQuery.value?.data)
            ? resumesQuery.value.data
            : [];
        const analysis =
          analysisRes.status === 'fulfilled' && analysisRes.value?.data?.analysis
            ? analysisRes.value.data.analysis
            : null;

        setExistingResumes(resumesList);
        if (resumesList.length > 0) {
          setSelectedResumeId(resumesList[0].id);
        }

        const firstEdu = Array.isArray(analysis?.education) && analysis.education[0] ? analysis.education[0] : null;
        const eduText = Array.isArray(analysis?.education)
          ? analysis.education.map((e) => (typeof e === 'string' ? e : [e.degree, e.institution, e.year].filter(Boolean).join(' - '))).join('\n')
          : '';
        const expText = Array.isArray(analysis?.experience)
          ? analysis.experience.map((e) => (typeof e === 'string' ? e : [e.role || e.title, e.company, e.duration].filter(Boolean).join(' @ '))).join('\n')
          : '';
        const projText = Array.isArray(analysis?.projects)
          ? analysis.projects.map((p) => (typeof p === 'string' ? p : [p.title || p.name, p.description].filter(Boolean).join(': '))).join('\n')
          : '';

        const mergedSkills = [
          ...(Array.isArray(profile?.preferred_technologies) ? profile.preferred_technologies : []),
          ...(Array.isArray(analysis?.technical_skills) ? analysis.technical_skills : [])
        ];

        setForm((prev) => ({
          ...prev,
          full_name: profile?.full_name || prev.full_name,
          email: profile?.email || user?.email || prev.email,
          phone: profile?.phone || prev.phone,
          current_location: profile?.location || prev.current_location,
          college_university: firstEdu?.institution || profile?.college_university || prev.college_university,
          graduation_year: firstEdu?.year || firstEdu?.graduation_year || prev.graduation_year,
          education_summary: eduText || prev.education_summary,
          skills: [...new Set(mergedSkills.filter(Boolean))].join(', ') || prev.skills,
          work_experience: expText || prev.work_experience,
          projects: projText || prev.projects,
          portfolio_url: profile?.portfolio_url || prev.portfolio_url,
          github_url: profile?.github_url || prev.github_url,
          linkedin_url: profile?.linkedin_url || prev.linkedin_url
        }));
      } catch (err) {
        console.warn('Notice pre-filling job application form:', err.message);
      } finally {
        if (active) setLoadingProfile(false);
      }
    };

    loadCandidateData();
    return () => {
      active = false;
    };
  }, [user]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) {
      setNewResumeFile(null);
      return;
    }
    const validation = resumeService.validateFile(file);
    if (!validation.valid) {
      setError(validation.error);
      setNewResumeFile(null);
      e.target.value = '';
      return;
    }
    setNewResumeFile(file);
    setSelectedResumeId('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.full_name.trim() || !form.email.trim() || !form.phone.trim() || !form.current_location.trim()) {
      setError('Full name, email, phone number, and current location are required.');
      return;
    }

    if (!newResumeFile && !selectedResumeId) {
      setError('Please upload a PDF/DOCX resume or choose an existing uploaded resume.');
      return;
    }

    setSubmitting(true);
    try {
      let resumeId = selectedResumeId || null;
      let resumePath = null;
      let resumeFileName = null;

      if (newResumeFile) {
        setUploadingResume(true);
        const uploadRes = await resumeService.uploadResume(user?.user_id, newResumeFile);
        setUploadingResume(false);
        if (!uploadRes?.success || !uploadRes.resume?.id) {
          throw new Error(uploadRes?.error || 'Failed to upload resume file.');
        }
        resumeId = uploadRes.resume.id;
        resumePath = uploadRes.resume.file_path;
        resumeFileName = uploadRes.resume.file_name;
      } else if (resumeId) {
        const chosen = existingResumes.find((r) => r.id === resumeId);
        resumePath = chosen?.file_path || null;
        resumeFileName = chosen?.file_name || null;
      }

      const skillsList = form.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.post('/applications', {
        isDetailedApplication: true,
        job_id: job.id,
        job_title: job.title,
        company: job.company || job.company_name,
        job_url: job.application_url || '',
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        current_location: form.current_location.trim(),
        college_university: form.college_university.trim(),
        graduation_year: form.graduation_year.trim(),
        education: form.education_summary.trim(),
        skills: skillsList,
        work_experience: form.work_experience.trim(),
        projects: form.projects.trim(),
        portfolio_url: form.portfolio_url.trim(),
        github_url: form.github_url.trim(),
        linkedin_url: form.linkedin_url.trim(),
        resume_id: resumeId,
        resume_path: resumePath,
        resume_file_name: resumeFileName,
        notes: form.notes.trim()
      });

      if (res.data?.success) {
        setSuccessMsg('Application submitted! The hiring team can now review your profile and resume.');
        onSubmitted?.(job.id, res.data.application);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to submit job application.');
      if (err.response?.status === 409) {
        onSubmitted?.(job.id, err.response?.data?.application);
      }
    } finally {
      setUploadingResume(false);
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-card max-w-3xl w-full p-6 sm:p-8 rounded-2xl border border-powder-blue/30 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-white border border-slate-800 bg-slate-900/60"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="pr-10 border-b border-white/10 pb-3">
          <div className="text-[10px] font-black uppercase tracking-wider text-powder-blue">
            Candidate Job Application
          </div>
          <h2 className="text-xl font-black text-white uppercase mt-0.5">
            {job.title} — {job.company || job.company_name}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Fields are pre-populated from your profile and latest resume analysis. Review and attach your resume below.
          </p>
        </div>

        {loadingProfile ? (
          <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-powder-blue" /> Loading your profile &amp; saved resumes...
          </div>
        ) : successMsg ? (
          <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="text-base font-black text-white uppercase">Application Submitted!</h3>
            <p className="text-xs text-emerald-200 max-w-md mx-auto">{successMsg}</p>
            <button type="button" onClick={onClose} className="btn-primary text-xs px-6 py-2.5">
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  placeholder="+91 9876543210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Current Location *</label>
                <input
                  type="text"
                  required
                  placeholder="Bengaluru, India"
                  value={form.current_location}
                  onChange={(e) => setForm({ ...form, current_location: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold uppercase text-slate-400 mb-1">College / University</label>
                <input
                  type="text"
                  placeholder="e.g. AKTU / IIT / NIT"
                  value={form.college_university}
                  onChange={(e) => setForm({ ...form, college_university: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Graduation Year</label>
                <input
                  type="text"
                  placeholder="e.g. 2026"
                  value={form.graduation_year}
                  onChange={(e) => setForm({ ...form, graduation_year: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold uppercase text-slate-400 mb-1">Education Summary</label>
              <textarea
                rows={2}
                placeholder="Degree, specialization, CGPA/percentage..."
                value={form.education_summary}
                onChange={(e) => setForm({ ...form, education_summary: e.target.value })}
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="block font-bold uppercase text-slate-400 mb-1">Technical &amp; Core Skills (Comma separated)</label>
              <input
                type="text"
                placeholder="React, Node.js, JavaScript, SQL..."
                value={form.skills}
                onChange={(e) => setForm({ ...form, skills: e.target.value })}
                className="input-field h-10 text-xs"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Work / Internship Experience</label>
                <textarea
                  rows={3}
                  placeholder="List internships or work experience (or 'Fresher')..."
                  value={form.work_experience}
                  onChange={(e) => setForm({ ...form, work_experience: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Key Projects</label>
                <textarea
                  rows={3}
                  placeholder="Summarize notable projects and tech stack..."
                  value={form.projects}
                  onChange={(e) => setForm({ ...form, projects: e.target.value })}
                  className="input-field text-xs"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">Portfolio URL</label>
                <input
                  type="url"
                  placeholder="https://portfolio.dev"
                  value={form.portfolio_url}
                  onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">GitHub URL</label>
                <input
                  type="url"
                  placeholder="https://github.com/username"
                  value={form.github_url}
                  onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-400 mb-1">LinkedIn URL</label>
                <input
                  type="url"
                  placeholder="https://linkedin.com/in/username"
                  value={form.linkedin_url}
                  onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })}
                  className="input-field h-10 text-xs"
                />
              </div>
            </div>

            {/* Resume Selection or Fresh Upload */}
            <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/25 space-y-3">
              <div className="font-bold uppercase text-powder-blue flex items-center gap-1.5">
                <FileText className="w-4 h-4" /> Resume Attachment (PDF or DOCX) *
              </div>

              {existingResumes.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">Use Saved Resume:</label>
                  <select
                    value={selectedResumeId}
                    onChange={(e) => {
                      setSelectedResumeId(e.target.value);
                      if (e.target.value) setNewResumeFile(null);
                    }}
                    className="input-field h-10 text-xs"
                  >
                    <option value="">-- Or upload a new file below --</option>
                    {existingResumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.file_name} (Uploaded {new Date(r.uploaded_at).toLocaleDateString()})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Upload New Resume (PDF / DOC / DOCX, max 10MB):
                </label>
                <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-powder-blue/40 hover:border-powder-blue cursor-pointer bg-slate-950/40 text-slate-200">
                  <UploadCloud className="w-4 h-4 text-powder-blue" />
                  <span>{newResumeFile ? newResumeFile.name : 'Choose PDF or DOCX file'}</span>
                  <input type="file" accept=".pdf,.doc,.docx" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block font-bold uppercase text-slate-400 mb-1">Additional Note for Hiring Team (Optional)</label>
              <input
                type="text"
                placeholder="Notice period, availability, or cover note..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="input-field h-10 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary text-xs inline-flex items-center gap-1.5 px-6">
                {submitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{uploadingResume ? 'Uploading Resume...' : 'Submitting Application...'}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Application</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
