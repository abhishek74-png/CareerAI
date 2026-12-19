import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import {
  Video,
  Sparkles,
  Play,
  Clock,
  Award,
  ChevronRight,
  RefreshCw,
  TrendingUp,
  AlertCircle,
  Trash2,
  Code2,
  Briefcase,
  Layers,
  CheckCircle2,
  FileText
} from 'lucide-react';

const ROLE_OPTIONS = [
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'Software Engineer',
  'MERN Stack Developer',
  'React Developer',
  'Node.js Developer',
  'AI/ML Engineer',
  'Data Analyst',
  'DevOps Engineer'
];

const EXPERIENCE_LEVELS = [
  { value: 'Fresher', label: 'Fresher (Student / New Grad)' },
  { value: 'Internship', label: 'Internship Candidate' },
  { value: '0–1 years', label: '0–1 Years Experience' },
  { value: 'Experienced', label: 'Experienced (1+ Years)' }
];

const TECHNOLOGY_OPTIONS = [
  'JavaScript',
  'React.js',
  'Node.js',
  'Express.js',
  'MongoDB',
  'MERN Stack',
  'Python',
  'Java',
  'SQL',
  'TypeScript',
  'PostgreSQL',
  'Docker & Cloud'
];

const INTERVIEW_MODES = [
  { value: 'Technical', label: 'Technical Interview', desc: 'Core concepts, architecture & debugging' },
  { value: 'HR', label: 'HR & Behavioral', desc: 'Ownership, teamwork, STAR scenarios' },
  { value: 'Coding', label: 'Coding Interview', desc: 'Problem specs, I/O examples & static AI review' },
  { value: 'Project-based', label: 'Project Explanation', desc: 'Deep-dive on projects from your resume' },
  { value: 'Mixed', label: 'Full Mock Interview', desc: 'Combined Technical, Coding, Project & HR' }
];

export default function InterviewPrep() {
  const [role, setRole] = useState('Full Stack Developer');
  const [experienceLevel, setExperienceLevel] = useState('Fresher');
  const [technology, setTechnology] = useState('MERN Stack');
  const [customTech, setCustomTech] = useState('');
  const [difficulty, setDifficulty] = useState('Medium');
  const [interviewType, setInterviewType] = useState('Mixed');
  const [questionCount, setQuestionCount] = useState(5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const [trends, setTrends] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const navigate = useNavigate();

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      const res = await api.get('/interview/history');
      if (res.data.success) {
        setHistory(res.data.history || res.data.sessions || []);
        setTrends(res.data.trends || null);
      } else {
        setHistoryError(res.data.message || 'Unable to load interview history.');
      }
    } catch (err) {
      console.error('Error loading interview history:', err);
      setHistoryError(err.response?.data?.message || 'Failed to load past interview sessions.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleStartMock = async () => {
    setLoading(true);
    setError(null);
    const chosenTech = customTech.trim() ? customTech.trim() : technology;
    try {
      const res = await api.post('/interview/generate', {
        targetRole: role,
        role,
        experienceLevel,
        technology: chosenTech,
        difficulty,
        interviewType,
        questionCount
      });

      if (res.data.success && (res.data.sessionId || res.data.session?.id)) {
        const sId = res.data.sessionId || res.data.session.id;
        navigate(`/interview/${sId}`, { state: { session: res.data.session } });
      } else {
        setError(res.data.message || 'Could not start interview session.');
      }
    } catch (err) {
      console.error('Error starting interview session:', err);
      setError(err.response?.data?.message || 'Failed to generate personalized interview questions. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    setDeletingId(sessionId);
    try {
      await api.delete(`/interview/${sessionId}`);
      await fetchHistory();
    } catch (err) {
      console.error('Error deleting interview session:', err);
      setHistoryError(err.response?.data?.message || 'Failed to delete session.');
    } finally {
      setDeletingId(null);
    }
  };

  const selectedModeInfo = INTERVIEW_MODES.find((m) => m.value === interviewType);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Video className="w-6 h-6 text-powder-blue" /> AI INTERVIEW PREPARATION STUDIO
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Practice Technical, Coding, HR, Project-based, and Full Mock interviews calibrated to your resume and experience level.
          </p>
        </div>
        {trends && trends.completedCount > 0 && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-soft-lavender/70 dark:bg-slate-800 border border-powder-blue/30 text-xs font-bold text-slate-800 dark:text-slate-100">
            <Award className="w-4 h-4 text-powder-blue" />
            <span>Avg Score: {trends.averageScore}/10</span>
            <span className="text-slate-400">|</span>
            <span className="text-warm-peach">Best: {trends.bestScore}/10</span>
          </div>
        )}
      </div>

      {/* SETUP CARD */}
      <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
          <h2 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-powder-blue" /> CONFIGURE INTERVIEW SESSION
          </h2>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-powder-blue/15 text-slate-800 dark:text-powder-blue border border-powder-blue/30">
            Resume & Projects Context Auto-Loaded
          </span>
        </div>

        {/* Interview Mode Pills */}
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Interview Mode
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {INTERVIEW_MODES.map((mode) => {
              const active = interviewType === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => setInterviewType(mode.value)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-powder-blue/20 border-powder-blue shadow-sm dark:bg-powder-blue/15'
                      : 'glass-panel border-slate-200 dark:border-white/10 hover:border-powder-blue/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">{mode.label}</span>
                    {mode.value === 'Coding' && <Code2 className="w-3.5 h-3.5 text-powder-blue shrink-0" />}
                    {mode.value === 'Project-based' && <FileText className="w-3.5 h-3.5 text-warm-peach shrink-0" />}
                    {mode.value === 'Mixed' && <Layers className="w-3.5 h-3.5 text-powder-blue shrink-0" />}
                    {mode.value === 'Technical' && <Briefcase className="w-3.5 h-3.5 text-powder-blue shrink-0" />}
                    {mode.value === 'HR' && <CheckCircle2 className="w-3.5 h-3.5 text-warm-peach shrink-0" />}
                  </div>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-1 leading-snug">{mode.desc}</p>
                </button>
              );
            })}
          </div>
          {selectedModeInfo && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Selected Mode: <strong className="text-slate-800 dark:text-slate-200">{selectedModeInfo.label}</strong> — {selectedModeInfo.desc}.
            </p>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Target Job Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="input-field text-xs font-bold"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="input-field text-xs font-bold"
            >
              {EXPERIENCE_LEVELS.map((exp) => (
                <option key={exp.value} value={exp.value}>{exp.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Technology / Skill Focus
            </label>
            <select
              value={technology}
              onChange={(e) => setTechnology(e.target.value)}
              className="input-field text-xs font-bold"
            >
              {TECHNOLOGY_OPTIONS.map((tech) => (
                <option key={tech} value={tech}>{tech}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Optional Custom Skill Override
            </label>
            <input
              type="text"
              value={customTech}
              onChange={(e) => setCustomTech(e.target.value)}
              placeholder="e.g., Next.js, Redis, Spring Boot"
              className="input-field text-xs font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Difficulty Level
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="input-field text-xs font-bold"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
              Number of Questions
            </label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="input-field text-xs font-bold"
            >
              <option value={3}>3 Questions (Quick Practice)</option>
              <option value={5}>5 Questions (Standard Round)</option>
              <option value={8}>8 Questions (Deep Mock)</option>
              <option value={10}>10 Questions (Full Round)</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-600 dark:text-red-300 font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleStartMock}
              disabled={loading}
              className="px-3 py-1 rounded-lg bg-red-500 text-white font-bold text-[11px] hover:bg-red-600 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Questions are tailored dynamically to <strong className="text-slate-700 dark:text-slate-200">{experienceLevel}</strong> expectations and your saved resume projects & skills.
          </p>
          <button
            onClick={handleStartMock}
            disabled={loading}
            className="btn-primary text-xs py-3 px-6 font-bold flex items-center justify-center gap-2 shrink-0"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {loading ? 'GENERATING INTERVIEW...' : 'START INTERVIEW SESSION'}
          </button>
        </div>
      </div>

      {/* PERFORMANCE TRENDS */}
      {trends && trends.completedCount > 0 && (
        <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-powder-blue" /> PERFORMANCE TRENDS ACROSS SESSIONS
            </h2>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {trends.completedCount} completed out of {trends.totalSessions} sessions
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="glass-panel p-3.5 rounded-xl border border-slate-200 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase text-slate-500">Average Score</div>
              <div className="text-2xl font-black text-powder-blue mt-0.5">{trends.averageScore}/10</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-slate-200 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase text-slate-500">Best Score</div>
              <div className="text-2xl font-black text-warm-peach mt-0.5">{trends.bestScore}/10</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-slate-200 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase text-slate-500">Latest Score</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{trends.latestScore}/10</div>
            </div>
            <div className="glass-panel p-3.5 rounded-xl border border-slate-200 dark:border-white/10">
              <div className="text-[10px] font-bold uppercase text-slate-500">Recent Change</div>
              <div className={`text-2xl font-black mt-0.5 ${
                trends.scoreDelta > 0
                  ? 'text-emerald-500'
                  : trends.scoreDelta < 0
                    ? 'text-amber-500'
                    : 'text-slate-700 dark:text-slate-200'
              }`}>
                {trends.scoreDelta > 0 ? `+${trends.scoreDelta}` : trends.scoreDelta}
              </div>
            </div>
          </div>

          {Array.isArray(trends.series) && trends.series.length > 0 && (
            <div className="pt-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                Recent Completed Sessions Score Progression
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2 items-end h-28 pt-2">
                {trends.series.map((pt) => {
                  const pct = Math.max(12, Math.min(100, (Number(pt.score) / 10) * 100));
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => navigate(`/interview/${pt.id}`)}
                      title={`${pt.role} (${pt.type}) — ${pt.score}/10`}
                      className="flex flex-col items-center justify-end h-full group"
                    >
                      <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 mb-1">
                        {pt.score}
                      </span>
                      <div className="w-full max-w-[36px] bg-slate-200/70 dark:bg-slate-800 rounded-t-lg h-16 flex items-end overflow-hidden">
                        <div
                          className="w-full bg-gradient-to-t from-powder-blue to-warm-peach rounded-t-lg transition-all group-hover:opacity-90"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-slate-500 dark:text-slate-400 truncate max-w-full mt-1">
                        {pt.type}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAST SESSIONS HISTORY CARD */}
      <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
            <Clock className="w-4 h-4 text-powder-blue" /> INTERVIEW HISTORY & SESSION REVIEWS
          </h2>
          <button
            type="button"
            onClick={fetchHistory}
            className="text-[11px] font-bold text-powder-blue hover:underline flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loadingHistory ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {historyError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 flex items-center justify-between gap-2">
            <span>{historyError}</span>
            <button type="button" onClick={fetchHistory} className="px-2.5 py-1 rounded bg-red-500 text-white font-bold text-[10px]">
              Retry
            </button>
          </div>
        )}

        {loadingHistory ? (
          <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-powder-blue" />
            <span>Loading interview sessions...</span>
          </div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No interview sessions yet. Configure your role, experience level, and interview mode above to start practicing.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {history.map((s) => {
              const isCompleted = s.status === 'Completed';
              return (
                <div
                  key={s.id}
                  onClick={() => navigate(`/interview/${s.id}`)}
                  className="p-4 rounded-xl border border-slate-200 dark:border-white/10 hover:border-powder-blue cursor-pointer transition-all glass-panel flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-extrabold text-slate-900 dark:text-white uppercase truncate">
                        {s.role || s.targetRole || 'Software Developer'}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isCompleted
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                          : 'bg-warm-peach/20 text-amber-900 dark:text-warm-peach border-warm-peach/40'
                      }`}>
                        {s.status}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span>{s.technology}</span>
                      <span>•</span>
                      <span>{s.interviewType}</span>
                      <span>•</span>
                      <span>{s.experienceLevel || 'Fresher'}</span>
                      <span>•</span>
                      <span>{s.difficulty}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                      <span>{s.createdAt ? new Date(s.createdAt).toLocaleDateString() : ''}</span>
                      {s.readinessAssessment && (
                        <>
                          <span>•</span>
                          <span className="font-semibold text-powder-blue">{s.readinessAssessment}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-black text-powder-blue">
                        {isCompleted && s.overallScore ? `${s.overallScore}/10` : 'Resume'}
                      </div>
                      <div className="text-[10px] text-slate-400">{isCompleted ? 'Review Report' : 'In Progress'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, s.id)}
                      disabled={deletingId === s.id}
                      title="Delete session"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
