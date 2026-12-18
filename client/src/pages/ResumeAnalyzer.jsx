import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { resumeService } from '../services/resumeService';
import { normalizeResumeAnalysis, ensureArray, hasValidAnalysisScores } from '../utils/normalizeAnalysis';
import {
  FileText,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Award,
  Trash2,
  ExternalLink,
  FileCheck,
  Calendar,
  HardDrive,
  Target,
  Zap
} from 'lucide-react';
import SkillBadge from '../components/SkillBadge';

export default function ResumeAnalyzer() {
  const { user, updateProfileState } = useAuth();
  const [analysis, setAnalysis] = useState(null);
  const [statusState, setStatusState] = useState('idle');
  const [fileName, setFileName] = useState('');

  // Resume Storage State
  const [resumesList, setResumesList] = useState([]);
  const [currentResume, setCurrentResume] = useState(null);
  const [loadingResume, setLoadingResume] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const activeUserId = user?.user_id || user?.id || null;
  const selectedResumeIdRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    // Clear stale resume & analysis immediately when switching accounts
    selectedResumeIdRef.current = null;
    setCurrentResume(null);
    setResumesList([]);
    setAnalysis(null);
    setErrorMsg('');
    setSuccessMsg('');

    const initResumeState = async () => {
      if (!activeUserId) {
        if (isMounted) setLoadingResume(false);
        return;
      }

      setLoadingResume(true);
      try {
        const listRes = await resumeService.getUserResumes(activeUserId);
        let allResumes = listRes.success && Array.isArray(listRes.resumes) ? listRes.resumes : [];

        if (allResumes.length === 0) {
          const latestRes = await resumeService.getLatestResume(activeUserId);
          if (latestRes.success && latestRes.resume) {
            allResumes = [latestRes.resume];
          }
        }

        let rememberedId = null;
        try {
          rememberedId = sessionStorage.getItem(`career_ai_selected_resume_${activeUserId}`);
        } catch (e) {}

        const activeResume =
          (rememberedId && allResumes.find((r) => r.id === rememberedId)) ||
          allResumes[0] ||
          null;

        if (!isMounted) return;
        setResumesList(allResumes);
        setCurrentResume(activeResume);
        selectedResumeIdRef.current = activeResume?.id || null;

        if (activeResume?.id) {
          const analysisRes = await resumeService.getAnalysis(activeUserId, activeResume.id);
          if (
            isMounted &&
            selectedResumeIdRef.current === activeResume.id &&
            analysisRes.success &&
            analysisRes.analysis
          ) {
            const normalized = normalizeResumeAnalysis(analysisRes.analysis);
            if (
              normalized &&
              hasValidAnalysisScores(normalized) &&
              (!normalized.resume_id || normalized.resume_id === activeResume.id)
            ) {
              setAnalysis(normalized);
            }
          }
        }
      } catch (err) {
        console.warn('Error fetching resume or analysis from Supabase:', err);
      } finally {
        if (isMounted) setLoadingResume(false);
      }
    };

    initResumeState();

    return () => {
      isMounted = false;
    };
  }, [activeUserId]);

  const handleSelectResume = async (resumeItem) => {
    if (!resumeItem || resumeItem.id === currentResume?.id) return;
    selectedResumeIdRef.current = resumeItem.id;
    setCurrentResume(resumeItem);
    setAnalysis(null);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (activeUserId) {
        sessionStorage.setItem(`career_ai_selected_resume_${activeUserId}`, resumeItem.id);
      }
    } catch (e) {}

    if (activeUserId && resumeItem.id) {
      try {
        const res = await resumeService.getAnalysis(activeUserId, resumeItem.id);
        if (selectedResumeIdRef.current !== resumeItem.id) return;
        if (res.success && res.analysis) {
          const normalized = normalizeResumeAnalysis(res.analysis);
          if (
            normalized &&
            hasValidAnalysisScores(normalized) &&
            (!normalized.resume_id || normalized.resume_id === resumeItem.id)
          ) {
            setAnalysis(normalized);
          }
        }
      } catch (err) {
        console.warn('Failed to load saved analysis for selected resume:', err);
      }
    }
  };

  // Trigger AI Resume Analysis for explicit resumeId
  const handleAnalyzeResume = async (explicitResumeId = null) => {
    const targetResumeId = typeof explicitResumeId === 'string' ? explicitResumeId : currentResume?.id;
    if (!activeUserId || !targetResumeId) {
      setErrorMsg('Please upload a resume file before running AI analysis.');
      return;
    }

    selectedResumeIdRef.current = targetResumeId;
    setAnalyzing(true);
    setAnalysis(null);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await resumeService.analyzeResume(activeUserId, targetResumeId);
      if (selectedResumeIdRef.current !== targetResumeId) return;

      if (res.success && res.analysis) {
        const normalized = normalizeResumeAnalysis(res.analysis);
        if (!normalized || !hasValidAnalysisScores(normalized)) {
          setErrorMsg('Invalid AI analysis response: dynamic scores were missing.');
          return;
        }
        if (normalized.resume_id && normalized.resume_id !== targetResumeId) {
          setErrorMsg('Returned analysis did not match the selected resume.');
          return;
        }
        setAnalysis(normalized);
        if (typeof normalized.overall_score === 'number' && updateProfileState) {
          updateProfileState({ resume_score: normalized.overall_score });
        }
        setSuccessMsg('Resume analysis generated successfully using AI!');
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(res.error || 'Failed to analyze resume.');
      }
    } catch (err) {
      if (selectedResumeIdRef.current !== targetResumeId) return;
      console.error('Error triggering AI resume analysis:', err);
      setErrorMsg(err.message || 'An error occurred while analyzing your resume.');
    } finally {
      if (selectedResumeIdRef.current === targetResumeId) {
        setAnalyzing(false);
      }
    }
  };

  // Handle Resume File Selection & Upload (preserves existing resume records)
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');

    const validation = resumeService.validateFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      e.target.value = '';
      return;
    }

    if (!activeUserId) {
      setErrorMsg('User identity not found. Please log in first.');
      e.target.value = '';
      return;
    }

    setFileName(file.name);
    setUploading(true);
    setAnalysis(null);
    setStatusState('uploading');

    try {
      const res = await resumeService.uploadResume(activeUserId, file);

      if (res.success && res.resume) {
        selectedResumeIdRef.current = res.resume.id;
        setCurrentResume(res.resume);
        setResumesList((prev) => [res.resume, ...prev.filter((r) => r.id !== res.resume.id)]);
        try {
          sessionStorage.setItem(`career_ai_selected_resume_${activeUserId}`, res.resume.id);
        } catch (storageErr) {}
        setSuccessMsg('Resume file uploaded & stored in Supabase Storage successfully!');
        setStatusState('complete');
        setUploading(false);

        // Pass the newly uploaded resume ID explicitly (avoids stale closure)
        await handleAnalyzeResume(res.resume.id);
      } else {
        setErrorMsg(res.error || 'Failed to upload resume file.');
        setStatusState('idle');
        setUploading(false);
      }
    } catch (err) {
      console.error('Upload exception:', err);
      setErrorMsg(err.message || 'An error occurred during upload.');
      setStatusState('idle');
      setUploading(false);
    } finally {
      e.target.value = '';
    }
  };

  // Handle Resume Deletion
  const handleDeleteResume = async () => {
    if (!activeUserId || !currentResume) return;

    try {
      const deletedId = currentResume.id;
      await resumeService.deleteResume(activeUserId, deletedId, currentResume.file_path);
      const remaining = resumesList.filter((r) => r.id !== deletedId);
      const nextResume = remaining[0] || null;
      selectedResumeIdRef.current = nextResume?.id || null;
      setResumesList(remaining);
      setCurrentResume(nextResume);
      setAnalysis(null);
      setShowDeleteConfirm(false);
      try {
        if (nextResume?.id) {
          sessionStorage.setItem(`career_ai_selected_resume_${activeUserId}`, nextResume.id);
        } else {
          sessionStorage.removeItem(`career_ai_selected_resume_${activeUserId}`);
        }
      } catch (e) {}
      setSuccessMsg('Resume file deleted from Supabase Storage.');
      setTimeout(() => setSuccessMsg(''), 3000);

      if (nextResume?.id) {
        const nextAnalysis = await resumeService.getAnalysis(activeUserId, nextResume.id);
        if (
          selectedResumeIdRef.current === nextResume.id &&
          nextAnalysis.success &&
          nextAnalysis.analysis
        ) {
          setAnalysis(normalizeResumeAnalysis(nextAnalysis.analysis));
        }
      }
    } catch (err) {
      setErrorMsg('Failed to delete resume file.');
    }
  };

  // Strict references from actual analysis only (no fake fallbacks)
  const techSkillsList = ensureArray(analysis?.technical_skills || analysis?.skills, []);
  const softSkillsList = ensureArray(analysis?.soft_skills, []);
  const recommendedRolesList = ensureArray(analysis?.recommended_roles, []);
  const missingSkillsList = ensureArray(analysis?.missing_skills, []);
  const strengthsList = ensureArray(analysis?.strengths, []);
  const suggestionsList = ensureArray(analysis?.improvement_suggestions || analysis?.suggestions, []);
  const certificationsList = ensureArray(analysis?.certifications, []);

  const overallScore = analysis?.overall_score ?? analysis?.scores?.overall ?? null;
  const atsScore = analysis?.scores?.atsReadiness ?? null;
  const skillDepthScore = analysis?.scores?.skillsScore ?? null;
  const experienceImpactScore = analysis?.scores?.experienceScore ?? null;
  const scoreExplanations = analysis?.score_explanations || {};

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <FileText className="w-6 h-6 text-powder-blue" /> RESUME UPLOAD & AI ANALYSIS
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Upload PDF, DOC, or DOCX files stored securely in Supabase Storage and get instant AI resume analysis.
        </p>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center gap-2 rounded-xl">
          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400" /> {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-300 flex items-center gap-2 rounded-xl">
          <AlertCircle className="w-4.5 h-4.5 text-red-400" /> {errorMsg}
        </div>
      )}

      {/* UPLOAD & RESUME STATUS CARD */}
      <div className="glass-card p-6 rounded-2xl border border-powder-blue/20 space-y-6">

        {loadingResume ? (
          <div className="py-8 text-center space-y-3">
            <div className="w-10 h-10 bg-powder-blue/20 text-powder-blue flex items-center justify-center mx-auto animate-spin rounded-xl">
              <RefreshCw className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-400">Loading your uploaded resume...</p>
          </div>
        ) : uploading ? (
          /* UPLOADING STATE */
          <div className="py-8 text-center space-y-4">
            <div className="w-12 h-12 bg-powder-blue text-slate-950 flex items-center justify-center mx-auto animate-spin rounded-xl shadow-lg shadow-powder-blue/30">
              <RefreshCw className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold uppercase text-white">Uploading Resume to Supabase Storage...</h3>
              <p className="text-xs font-medium text-powder-blue mt-1">File: {fileName}</p>
            </div>
          </div>
        ) : currentResume ? (
          /* RESUME STATUS SECTION */
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-powder-blue/20 pb-3">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Resume Uploaded & Active</span>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                Verified Storage
              </span>
            </div>

            {resumesList.length > 1 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Select Resume:</span>
                {resumesList.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectResume(r)}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors ${
                      r.id === currentResume.id
                        ? 'bg-powder-blue/20 border-powder-blue text-powder-blue'
                        : 'bg-slate-900/40 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {r.file_name}
                  </button>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-900/60 border border-powder-blue/20">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">File Name</span>
                <p className="text-xs font-bold text-white truncate" title={currentResume.file_name}>
                  {currentResume.file_name}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Upload Date</span>
                <p className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-powder-blue" />
                  {currentResume.uploaded_at || currentResume.created_at ? new Date(currentResume.uploaded_at || currentResume.created_at).toLocaleDateString() : 'Today'}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">File Type</span>
                <p className="text-xs font-semibold text-powder-blue uppercase">
                  {currentResume.file_type || currentResume.file_name.split('.').pop()}
                </p>
              </div>

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">File Size</span>
                <p className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  <HardDrive className="w-3.5 h-3.5 text-powder-blue" />
                  {resumeService.formatFileSize(currentResume.file_size)}
                </p>
              </div>
            </div>

            {/* Resume Action Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleAnalyzeResume(currentResume.id)}
                  disabled={analyzing}
                  className="glow-brand-button text-xs py-2 px-4 rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
                  {analyzing ? 'Analyzing your resume...' : 'Analyze Resume with AI'}
                </button>

                {currentResume.downloadUrl && (
                  <a
                    href={currentResume.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold flex items-center gap-1.5 text-slate-300 hover:text-white"
                  >
                    <ExternalLink className="w-4 h-4" /> View / Download
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="replace-resume-input"
                />
                <label
                  htmlFor="replace-resume-input"
                  className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold cursor-pointer flex items-center gap-1.5 text-slate-300 hover:text-white"
                >
                  <Upload className="w-4 h-4 text-powder-blue" /> Upload New Resume
                </label>

                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="p-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 text-xs font-bold flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-4 h-4" /> Delete
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* NO RESUME UPLOADED DROPZONE AREA */
          <div className="border-2 border-dashed border-powder-blue/20 p-8 text-center bg-slate-900/40 rounded-xl hover:border-powder-blue transition-colors">
            <Upload className="w-10 h-10 text-powder-blue mx-auto mb-3 animate-bounce" />
            <h3 className="text-sm font-bold uppercase text-white mb-1">
              Select Resume Document File
            </h3>
            <p className="text-xs font-medium text-slate-400 mb-4">
              Supports PDF, DOC, and DOCX formats (Maximum file size 10MB)
            </p>

            <input
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={handleFileUpload}
              className="hidden"
              id="analyzer-file-input"
            />
            <label htmlFor="analyzer-file-input" className="glow-brand-button text-xs cursor-pointer inline-flex items-center gap-2 font-bold px-5 py-2.5 rounded-xl">
              <Upload className="w-4 h-4" /> UPLOAD RESUME 
            </label>
          </div>
        )}

      </div>

      {/* DELETE CONFIRMATION MODAL */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card p-6 max-w-md w-full rounded-2xl border border-red-500/30 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold uppercase text-white">Delete Resume File?</h3>
            <p className="text-xs text-slate-300">
              Are you sure you want to permanently delete <strong>{currentResume?.file_name}</strong> from Supabase Storage and remove your resume metadata?
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteResume}
                className="bg-red-500 hover:bg-red-600 text-white text-xs py-2 px-5 rounded-xl font-bold transition-colors shadow-md"
              >
                Yes, Delete Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ANALYZING LOADING STATE */}
      {analyzing && (
        <div className="glass-card p-8 rounded-2xl border border-powder-blue/30 text-center space-y-4">
          <div className="w-12 h-12 bg-gradient-to-r from-powder-blue to-warm-peach text-slate-950 flex items-center justify-center mx-auto animate-spin rounded-xl shadow-lg shadow-powder-blue/30">
            <RefreshCw className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold uppercase text-white tracking-wide">Analyzing your resume with AI...</h3>
            <p className="text-xs text-slate-400 mt-1">Extracting technical skills, experience metrics, ATS readiness score & role recommendations.</p>
          </div>
        </div>
      )}

      {/* RESULTS DISPLAY */}
      {analysis && !analyzing && hasValidAnalysisScores(analysis) && (
        <div className="space-y-6">

          {/* EXECUTIVE SUMMARY */}
          {analysis.summary && (
            <div className="glass-card p-6 rounded-2xl border border-powder-blue/20 space-y-2">
              <h3 className="text-xs font-bold uppercase text-powder-blue tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-powder-blue" /> Executive Resume Summary
              </h3>
              <p className="text-xs font-medium text-slate-200 leading-relaxed">
                {analysis.summary}
              </p>
            </div>
          )}

          {/* 4-UP SCORES */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Overall Score</span>
              <div className="text-3xl font-black text-powder-blue">
                {overallScore}/100
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-powder-blue rounded-full" style={{ width: `${overallScore}%` }} />
              </div>
              {scoreExplanations.overall && (
                <p className="text-[11px] text-slate-400 leading-snug pt-1">{scoreExplanations.overall}</p>
              )}
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">ATS Formatting</span>
              <div className="text-3xl font-black text-emerald-400">
                {atsScore}%
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${atsScore}%` }} />
              </div>
              {scoreExplanations.atsReadiness && (
                <p className="text-[11px] text-slate-400 leading-snug pt-1">{scoreExplanations.atsReadiness}</p>
              )}
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Skill Depth</span>
              <div className="text-3xl font-black text-indigo-400">
                {skillDepthScore}%
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-400 rounded-full" style={{ width: `${skillDepthScore}%` }} />
              </div>
              {scoreExplanations.skillsScore && (
                <p className="text-[11px] text-slate-400 leading-snug pt-1">{scoreExplanations.skillsScore}</p>
              )}
            </div>

            <div className="glass-card p-5 rounded-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Experience Impact</span>
              <div className="text-3xl font-black text-purple-400">
                {experienceImpactScore}%
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-purple-400 rounded-full" style={{ width: `${experienceImpactScore}%` }} />
              </div>
              {scoreExplanations.experienceScore && (
                <p className="text-[11px] text-slate-400 leading-snug pt-1">{scoreExplanations.experienceScore}</p>
              )}
            </div>

          </div>

          {/* EXTRACTED SKILLS & RECOMMENDED ROLES */}
          <div className="glass-card p-6 rounded-2xl space-y-4 border border-powder-blue/20">
            <h3 className="text-sm font-bold uppercase text-white flex items-center gap-2 border-b border-white/10 pb-3">
              <Award className="w-4 h-4 text-powder-blue" /> Extracted Skills & Role Targeting
            </h3>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/15 space-y-2">
                <span className="text-[11px] font-bold uppercase text-slate-400">Technical Skills</span>
                <div className="flex flex-wrap gap-1.5">
                  {techSkillsList.length > 0 ? techSkillsList.map((s, i) => (
                    <SkillBadge key={i} skill={s} variant="brand" size="xs" />
                  )) : (
                    <span className="text-xs text-slate-500">No technical skills detected</span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/15 space-y-2">
                <span className="text-[11px] font-bold uppercase text-slate-400">Soft Skills</span>
                <div className="flex flex-wrap gap-1.5">
                  {softSkillsList.length > 0 ? softSkillsList.map((s, i) => (
                    <SkillBadge key={i} skill={s} variant="matched" size="xs" />
                  )) : (
                    <span className="text-xs text-slate-500">No soft skills explicitly listed</span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/15 space-y-2">
                <span className="text-[11px] font-bold uppercase text-amber-400 flex items-center gap-1">
                  <Target className="w-3 h-3 text-amber-400" /> Recommended Roles
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {recommendedRolesList.length > 0 ? recommendedRolesList.map((r, i) => (
                    <span key={i} className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {r}
                    </span>
                  )) : (
                    <span className="text-xs text-slate-500">No roles suggested</span>
                  )}
                </div>
              </div>
            </div>

            {certificationsList.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-900/40 border border-powder-blue/15 space-y-2">
                <span className="text-[11px] font-bold uppercase text-powder-blue">Certifications</span>
                <div className="flex flex-wrap gap-1.5">
                  {certificationsList.map((cert, i) => (
                    <span key={i} className="text-[11px] font-semibold px-2.5 py-1 rounded bg-powder-blue/10 text-powder-blue border border-powder-blue/20">
                      {typeof cert === 'string' ? cert : [cert.name, cert.issuer, cert.year].filter(Boolean).join(' • ')}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* MISSING SKILLS TO LEARN */}
            {missingSkillsList.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-900/40 border border-indigo-500/20 space-y-2 mt-2">
                <span className="text-[11px] font-bold uppercase text-indigo-300 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-indigo-400" /> Key Skills to Add for 100% Match
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {missingSkillsList.map((ms, i) => (
                    <SkillBadge key={i} skill={ms} variant="missing" size="xs" />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* STRENGTHS & SUGGESTIONS */}
          <div className="grid md:grid-cols-2 gap-6">

            <div className="glass-card p-6 rounded-2xl space-y-3 border border-emerald-500/20">
              <h3 className="text-sm font-bold uppercase text-emerald-400 flex items-center gap-2 border-b border-white/10 pb-2">
                <CheckCircle2 className="w-4 h-4" /> RESUME STRENGTHS
              </h3>
              <ul className="space-y-2 text-xs font-medium text-slate-300">
                {strengthsList.length > 0 ? strengthsList.map((st, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">•</span>
                    <span>{st}</span>
                  </li>
                )) : (
                  <li className="text-slate-500">No strengths reported.</li>
                )}
              </ul>
            </div>

            <div className="glass-card p-6 rounded-2xl space-y-3 border border-amber-500/20">
              <h3 className="text-sm font-bold uppercase text-amber-400 flex items-center gap-2 border-b border-white/10 pb-2">
                <AlertCircle className="w-4 h-4" /> ATS ENHANCEMENTS & SUGGESTIONS
              </h3>
              <ul className="space-y-2 text-xs font-medium text-slate-300">
                {suggestionsList.length > 0 ? suggestionsList.map((sg, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span>{sg}</span>
                  </li>
                )) : (
                  <li className="text-slate-500">No enhancement suggestions reported.</li>
                )}
              </ul>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
