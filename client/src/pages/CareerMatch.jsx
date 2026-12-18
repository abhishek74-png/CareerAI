import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import SkillBadge from '../components/SkillBadge';
import {
  Target,
  TrendingUp,
  DollarSign,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileText,
  Sparkles,
  FolderGit2,
  BookOpen
} from 'lucide-react';

export default function CareerMatch() {
  const [careerRoles, setCareerRoles] = useState([]);
  const [candidateSummary, setCandidateSummary] = useState(null);
  const [hasResumeAnalysis, setHasResumeAnalysis] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  useEffect(() => {
    fetchCareerMatches();
  }, []);

  const fetchCareerMatches = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/recommendations/careers');
      if (res.data?.success) {
        const hasAnalysis = res.data.hasResumeAnalysis !== false;
        setHasResumeAnalysis(hasAnalysis);
        setCandidateSummary(res.data.candidateSummary || null);
        setCareerRoles(Array.isArray(res.data.careerRoles) ? res.data.careerRoles : []);
      } else {
        setCareerRoles([]);
        setErrorMsg(res.data?.message || 'Unable to load career role matches.');
      }
    } catch (err) {
      console.error('Failed to fetch career role matches:', err);
      setCareerRoles([]);
      setErrorMsg(
        err.response?.data?.message || err.message || 'Unable to reach career matching service. Please retry.'
      );
    } finally {
      setLoading(false);
    }
  };

  const categories = ['All', ...new Set(careerRoles.map((r) => r.category).filter(Boolean))];
  const visibleRoles =
    selectedCategory === 'All'
      ? careerRoles
      : careerRoles.filter((r) => r.category === selectedCategory);

  const getScoreTone = (pct) => {
    if (pct >= 75) return 'text-emerald-400';
    if (pct >= 50) return 'text-powder-blue';
    return 'text-warm-peach';
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-6 h-6 text-powder-blue" /> TARGET CAREER ROLE MATCHER
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Analyze engineering specialization tracks and evaluate candidate preparation timelines.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchCareerMatches}
          disabled={loading}
          className="pill-border-button text-xs py-2 px-3.5 rounded-xl font-bold inline-flex items-center gap-1.5 self-start sm:self-auto disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Matches
        </button>
      </div>

      {/* Candidate Evidence Summary Strip */}
      {!loading && !errorMsg && hasResumeAnalysis && candidateSummary && (
        <div className="glass-card p-4 rounded-2xl border border-powder-blue/20 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="font-bold uppercase tracking-wider text-powder-blue flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Analyzed Resume Evidence:
            </span>
            <span>
              <strong className="text-white">{candidateSummary.totalVerifiedSkills ?? 0}</strong> Skills
            </span>
            <span>•</span>
            <span>
              <strong className="text-white">{candidateSummary.projectsCount ?? 0}</strong> Projects
            </span>
            <span>•</span>
            <span>
              <strong className="text-white">{candidateSummary.educationCount ?? 0}</strong> Education
            </span>
            <span>•</span>
            <span>
              <strong className="text-white">{candidateSummary.experienceCount ?? 0}</strong> Experience
            </span>
          </div>

          {categories.length > 2 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider rounded-lg border transition-all ${
                    selectedCategory === cat
                      ? 'bg-powder-blue/25 border-powder-blue/50 text-powder-blue'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ERROR STATE */}
      {errorMsg && (
        <div className="glass-card p-6 rounded-2xl border border-red-500/30 bg-red-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-red-300">
                Unable to Evaluate Career Matches
              </h3>
              <p className="text-xs text-red-200/90">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchCareerMatches}
            className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold border-red-400/40 text-red-200 hover:bg-red-500/20 self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* LOADING STATE */}
      {loading ? (
        <div className="glass-card p-14 rounded-2xl text-center space-y-4 border border-powder-blue/20">
          <div className="w-12 h-12 bg-powder-blue text-slate-950 flex items-center justify-center mx-auto animate-spin rounded-xl shadow-lg shadow-powder-blue/25">
            <RefreshCw className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold uppercase text-white">
            Evaluating Engineering Specialization Tracks...
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Comparing your analyzed resume skills, projects, education, and experience against core career tracks.
          </p>
        </div>
      ) : errorMsg ? null : !hasResumeAnalysis ? (
        /* MISSING RESUME ANALYSIS STATE */
        <div className="glass-card p-12 rounded-2xl text-center space-y-4 border border-powder-blue/25">
          <FileText className="w-11 h-11 text-powder-blue mx-auto" />
          <h3 className="text-sm font-bold uppercase text-white">
            Resume Analysis Required for Career Matching
          </h3>
          <p className="text-xs font-medium text-slate-400 max-w-lg mx-auto leading-relaxed">
            Upload and analyze your resume first so CareerAI can evaluate your real technical skills, projects, education, and experience across Frontend, Backend, Full Stack, Software Engineering, Data Analyst, and AI/ML tracks.
          </p>
          <Link
            to="/resume"
            className="glow-brand-button text-xs py-2.5 px-5 rounded-xl font-bold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" /> Upload &amp; Analyze Resume
          </Link>
        </div>
      ) : visibleRoles.length === 0 ? (
        /* EMPTY STATE */
        <div className="glass-card p-12 rounded-2xl text-center space-y-4 border border-powder-blue/20">
          <Target className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-sm font-bold uppercase text-white">No Career Tracks Found</h3>
          <p className="text-xs font-medium text-slate-400 max-w-md mx-auto">
            {selectedCategory !== 'All'
              ? `No tracks matched the "${selectedCategory}" category filter.`
              : 'No engineering specialization tracks are currently available.'}
          </p>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold"
            >
              Show All Tracks
            </button>
          )}
        </div>
      ) : (
        /* ROLE MATCH CARDS LIST */
        <div className="grid gap-6">
          {visibleRoles.map((role) => {
            const matchedSkills = Array.isArray(role.matchedSkills) ? role.matchedSkills : [];
            const missingSkills = Array.isArray(role.missingSkills) ? role.missingSkills : [];
            const nextSkills = Array.isArray(role.nextSkillsToLearn) ? role.nextSkillsToLearn : missingSkills.slice(0, 5);
            const timeline = Array.isArray(role.prepTimeline) ? role.prepTimeline : [];
            const recommendedProjects = Array.isArray(role.recommendedProjects)
              ? role.recommendedProjects
              : (Array.isArray(role.recommended_projects) ? role.recommended_projects : []);

            return (
              <div
                key={role.id || role.title}
                className="glass-card p-6 rounded-2xl space-y-5 border border-slate-200 dark:border-white/10 hover:border-powder-blue/40 transition-all"
              >
                {/* Top Info */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white uppercase">{role.title}</h3>
                      {role.category && (
                        <span className="px-2.5 py-0.5 text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-md">
                          {role.category}
                        </span>
                      )}
                    </div>
                    {role.description && (
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                        {role.description}
                      </p>
                    )}
                    {role.matchSummary && (
                      <p className="text-xs text-powder-blue/90 font-medium pt-0.5">
                        {role.matchSummary}
                      </p>
                    )}
                  </div>

                  {/* Match Score */}
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <div className="text-right">
                      <div className={`text-3xl font-black ${getScoreTone(role.matchPercentage ?? 0)}`}>
                        {role.matchPercentage ?? 0}%
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        MATCH SCORE
                      </span>
                    </div>
                    <Link
                      to="/skill-gap"
                      className="btn-primary text-xs py-2 px-3.5"
                    >
                      ANALYZE GAP ›
                    </Link>
                  </div>
                </div>

                {/* Specs Bar */}
                <div className="flex flex-wrap gap-4 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 pt-3 border-t border-slate-200 dark:border-white/10">
                  {role.avg_salary && (
                    <span className="flex items-center gap-1 text-powder-blue">
                      <DollarSign className="w-4 h-4" /> SALARY: {role.avg_salary}
                    </span>
                  )}
                  {role.growth_rate && (
                    <span className="flex items-center gap-1 text-warm-peach">
                      <TrendingUp className="w-4 h-4" /> GROWTH: {role.growth_rate}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-slate-400">
                    <Clock className="w-4 h-4 text-powder-blue" /> PREP TIME: ~{role.estimatedPrepWeeks ?? 4} WEEKS
                  </span>
                </div>

                {/* Skills Comparison */}
                <div className="grid sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> YOU HAVE ({matchedSkills.length})
                    </span>
                    {matchedSkills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {matchedSkills.map((s, i) => (
                          <SkillBadge key={i} skill={s} variant="matched" size="xs" />
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No direct track skills detected yet.</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> NEXT SKILLS TO LEARN ({missingSkills.length})
                    </span>
                    {nextSkills.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {nextSkills.map((s, i) => (
                          <SkillBadge key={i} skill={s} variant="missing" size="xs" />
                        ))}
                        {missingSkills.length > nextSkills.length && (
                          <span className="text-[11px] font-semibold text-slate-400 self-center">
                            +{missingSkills.length - nextSkills.length} more
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-emerald-400 font-medium">
                        All listed core skills covered! Focus on system design &amp; interview prep.
                      </p>
                    )}
                  </div>
                </div>

                {/* Personalized Preparation Timeline & Projects */}
                {(timeline.length > 0 || recommendedProjects.length > 0) && (
                  <div className="grid lg:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-white/10">
                    {timeline.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-powder-blue flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5" /> PERSONALIZED PREP TIMELINE ({role.estimatedPrepWeeks} WEEKS)
                        </span>
                        <div className="space-y-2">
                          {timeline.map((step, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl bg-slate-900/60 border border-powder-blue/15 text-xs space-y-0.5"
                            >
                              <div className="font-bold text-white flex items-center justify-between gap-2">
                                <span>{step.focus}</span>
                                <span className="text-[10px] font-bold uppercase text-powder-blue flex-shrink-0">
                                  {step.phase}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400">{step.outcome}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {recommendedProjects.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-warm-peach flex items-center gap-1.5">
                          <FolderGit2 className="w-3.5 h-3.5" /> RECOMMENDED PROJECTS TO BUILD
                        </span>
                        <ul className="space-y-2">
                          {recommendedProjects.map((proj, idx) => (
                            <li
                              key={idx}
                              className="p-2.5 rounded-xl bg-slate-900/60 border border-warm-peach/20 text-xs text-slate-200 leading-relaxed"
                            >
                              {proj}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
