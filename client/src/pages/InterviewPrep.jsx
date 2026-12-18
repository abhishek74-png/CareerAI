import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Video, Sparkles, Play, Clock, Award, ChevronRight, RefreshCw } from 'lucide-react';

export default function InterviewPrep() {
  const [role, setRole] = useState('Full Stack Developer');
  const [technology, setTechnology] = useState('React');
  const [difficulty, setDifficulty] = useState('Medium');
  const [interviewType, setInterviewType] = useState('Technical');
  const [questionCount, setQuestionCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const navigate = useNavigate();

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await api.get('/interview/history');
      if (res.data.success) {
        setHistory(res.data.history || res.data.sessions || []);
      }
    } catch (err) {
      console.warn('Notice loading interview history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleStartMock = async () => {
    setLoading(true);
    try {
      const res = await api.post('/interview/generate', {
        targetRole: role,
        role,
        technology,
        difficulty,
        interviewType,
        questionCount
      });

      if (res.data.success && (res.data.sessionId || res.data.session?.id)) {
        const sId = res.data.sessionId || res.data.session.id;
        navigate(`/interview/${sId}`, { state: { session: res.data.session } });
      }
    } catch (err) {
      console.error('Error starting interview session:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <Video className="w-6 h-6 text-brand-500" /> AI MOCK INTERVIEW ROOM
        </h1>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Configure technical & HR practice sessions with instant AI answer evaluations.
        </p>
      </div>

      {/* SETUP CARD */}
      <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6 shadow-xl">
        <h2 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
          <Sparkles className="w-4 h-4 text-brand-500" /> CONFIGURE INTERVIEW SPECIFICATIONS
        </h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">Target Job Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="input-field text-xs font-bold uppercase"
            >
              <option value="Full Stack Developer">Full Stack Developer</option>
              <option value="Frontend Developer">Frontend Developer</option>
              <option value="Backend Developer">Backend Developer</option>
              <option value="DevOps Engineer">DevOps Engineer</option>
              <option value="Data Analyst">Data Analyst</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">Primary Technology</label>
            <select
              value={technology}
              onChange={(e) => setTechnology(e.target.value)}
              className="input-field text-xs font-bold uppercase"
            >
              <option value="React">React.js</option>
              <option value="Node.js">Node.js & Express</option>
              <option value="JavaScript">Core JavaScript</option>
              <option value="PostgreSQL">SQL & Databases</option>
              <option value="Docker">Docker & Cloud</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">Difficulty Level</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="input-field text-xs font-bold uppercase"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">Interview Type</label>
            <select
              value={interviewType}
              onChange={(e) => setInterviewType(e.target.value)}
              className="input-field text-xs font-bold uppercase"
            >
              <option value="Technical">Technical</option>
              <option value="HR">HR & Behavioral</option>
              <option value="Mixed">Mixed</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">Number of Questions</label>
            <select
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="input-field text-xs font-bold uppercase"
            >
              <option value={3}>3 Questions (Quick Practice)</option>
              <option value={5}>5 Questions (Standard Practice)</option>
              <option value={10}>10 Questions (Comprehensive Round)</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
          <button
            onClick={handleStartMock}
            disabled={loading}
            className="btn-primary text-xs py-3 px-6 font-bold flex items-center gap-2"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {loading ? 'GENERATING INTERVIEW ROOM...' : 'START INTERVIEW SESSION ›'}
          </button>
        </div>
      </div>

      {/* PAST SESSIONS HISTORY CARD */}
      <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
          <Clock className="w-4 h-4 text-brand-500" /> PAST INTERVIEW PRACTICE SESSIONS
        </h2>

        {loadingHistory ? (
          <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-brand-500" />
            <span>Loading history...</span>
          </div>
        ) : history.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No interview sessions generated yet. Configure specifications above to start practicing.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {history.map((s) => (
              <div
                key={s.id}
                onClick={() => navigate(`/interview/${s.id}`)}
                className="p-4 rounded-xl border border-slate-200 dark:border-white/10 hover:border-brand-500 cursor-pointer transition-all glass-panel flex items-center justify-between"
              >
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase">{s.role || s.targetRole || 'Software Developer'}</h3>
                  <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-1">
                    <span>{s.technology}</span>
                    <span>•</span>
                    <span>{s.interviewType}</span>
                    <span>•</span>
                    <span className="font-bold text-brand-500">{s.overallScore ? `${s.overallScore}/10` : s.status}</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
}

