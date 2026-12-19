import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import JobCard from '../components/JobCard';
import SkillBadge from '../components/SkillBadge';
import RecruitmentNotificationsPanel from '../components/RecruitmentNotificationsPanel';
import { 
  Sparkles, 
  FileText, 
  Target, 
  Award, 
  Map, 
  Video, 
  TrendingUp, 
  CheckCircle2, 
  AlertCircle,
  ChevronRight,
  BookmarkCheck
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip } from 'recharts';

export default function Dashboard() {
  const { user } = useAuth();
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  const progressData = [
    { week: 'W1', score: 65, readiness: 60 },
    { week: 'W2', score: 72, readiness: 68 },
    { week: 'W3', score: 80, readiness: 74 },
    { week: 'W4', score: 84, readiness: 78 }
  ];

  useEffect(() => {
    fetchRecommendations();
  }, []);

  const fetchRecommendations = async () => {
    try {
      const res = await api.get('/recommendations/jobs');
      if (res.data.success) {
        setRecommendedJobs(res.data.recommendations);
      }
    } catch (err) {
      console.warn('Using fallback recommended jobs list');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      
      {/* Welcome Hero Band */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#141c2e] to-slate-950 text-white p-8 sm:p-10 border border-powder-blue/20 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-powder-blue/15 rounded-full blur-[90px] pointer-events-none" />
        
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-powder-blue/15 border border-powder-blue/30 text-xs font-bold tracking-wider uppercase text-powder-blue">
            <Sparkles className="w-3.5 h-3.5 text-warm-peach" /> Candidate Workspace
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight uppercase">
            WELCOME BACK, {user?.full_name?.split(' ')[0] || 'ALEX'}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-slate-300 max-w-xl">
            You match <strong className="text-powder-blue font-bold">87%</strong> of requirements for <strong className="text-white font-bold">Full Stack Developer</strong> roles in your preferred track.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/resume" className="btn-primary text-xs py-2.5 px-5">
            RE-ANALYZE RESUME ›
          </Link>
          <Link to="/interview" className="btn-secondary text-xs py-2.5 px-5">
            MOCK INTERVIEW
          </Link>
        </div>
      </div>

      {/* METRIC CARDS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* Profile Completion */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Profile Completion</span>
            <CheckCircle2 className="w-4 h-4 text-brand-500" />
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-white">
            {user?.profile_completion || 85}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-brand-500 rounded-full" style={{ width: `${user?.profile_completion || 85}%` }} />
          </div>
        </div>

        {/* ATS Resume Score */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>ATS Resume Score</span>
            <FileText className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400">
            {user?.resume_score ?? 0}/100
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${user?.resume_score ?? 0}%` }} />
          </div>
        </div>

        {/* Career Readiness */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Career Readiness</span>
            <TrendingUp className="w-4 h-4 text-warm-peach" />
          </div>
          <div className="text-3xl font-black text-warm-peach">
            {user?.career_readiness || 78}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-warm-peach rounded-full" style={{ width: `${user?.career_readiness || 78}%` }} />
          </div>
        </div>

        {/* Skill Gap Count */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Target Skill Gap</span>
            <AlertCircle className="w-4 h-4 text-warm-peach" />
          </div>
          <div className="text-3xl font-black text-warm-peach">
            3 Missing
          </div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Docker, AWS, TypeScript</p>
        </div>
      </div>

      {/* TWO COLUMN SECTION */}
      <div className="grid lg:grid-cols-3 gap-6">
        
        <div className="lg:col-span-2 space-y-6">
          
          {/* Verified Skills */}
          <div className="glass-card p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-3">
              <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-brand-500" /> Verified Candidate Skills
              </h3>
              <Link to="/profile" className="text-xs font-bold text-brand-500 hover:text-brand-600 uppercase tracking-wider">EDIT SKILLS ›</Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {(user?.skills || ['React', 'JavaScript', 'Node.js', 'Express.js', 'PostgreSQL', 'HTML5', 'CSS3', 'Git', 'REST APIs']).map((s, i) => (
                <SkillBadge key={i} skill={s} variant="brand" />
              ))}
            </div>
          </div>

          {/* Skill Gap Priority Callout */}
          <div className="glass-card p-6 rounded-2xl space-y-3 bg-warm-peach/10 border-l-4 border-l-warm-peach">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-warm-peach flex items-center gap-1">
                <AlertCircle className="w-4 h-4 text-warm-peach" /> Skill Gap Priority
              </span>
              <Link to="/skill-gap" className="text-xs font-bold text-brand-500 hover:text-brand-600 uppercase tracking-wider">VIEW FULL MATRIX ›</Link>
            </div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              You are missing 3 skills for target "Full Stack Developer"
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Adding Docker and Cloud Deployment to your candidate profile will elevate your overall job match score by +18%.
            </p>
          </div>

        </div>

        {/* Readiness Progress Chart */}
        <div className="glass-card p-6 rounded-2xl space-y-4">
          <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
            <TrendingUp className="w-4 h-4 text-brand-500" /> Readiness Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Weekly Score & Skill Progression</p>
          <div className="h-44 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={progressData}>
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[40, 100]} />
                <Tooltip />
                <Area type="monotone" dataKey="score" stroke="#8DB9F0" fill="#8DB9F0" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* RECRUITMENT INTERVIEWS & NOTIFICATIONS */}
      <RecruitmentNotificationsPanel compact={true} />

      {/* RECOMMENDED JOBS SECTION */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-500" /> TOP AI JOB MATCHES
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ranked by candidate skill compatibility</p>
          </div>
          <Link to="/jobs" className="text-xs font-bold text-brand-500 hover:text-brand-600 uppercase tracking-wider">EXPLORE ALL JOBS ›</Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recommendedJobs.slice(0, 3).map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      </div>

    </div>
  );
}
