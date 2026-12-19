import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { jobService } from '../services/jobService';
import { supabase } from '../services/supabase';
import api from '../services/api';
import JobCard from '../components/JobCard';
import SkillBadge from '../components/SkillBadge';
import JobApplicationModal from '../components/jobs/JobApplicationModal';
import {
  Briefcase,
  Search,
  X,
  Sparkles,
  MapPin,
  DollarSign,
  ExternalLink,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Calendar,
  Clock,
  FileText
} from 'lucide-react';

export default function JobDiscovery() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [savedJobIds, setSavedJobIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'recommended', 'saved'
  const [hasResumeAnalysis, setHasResumeAnalysis] = useState(false);
  const [totalJobsCount, setTotalJobsCount] = useState(null);

  // Search & Filter State (India-First)
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('All'); // 'All' (India first), 'india', 'remote_india'
  const [cityFilter, setCityFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [skillFilter, setSkillFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [workMode, setWorkMode] = useState('All');
  const [experienceLevel, setExperienceLevel] = useState('All');
  const [employmentType, setEmploymentType] = useState('All');
  const [salaryFilter, setSalaryFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filteredCount, setFilteredCount] = useState(null);
  const [indiaJobsCount, setIndiaJobsCount] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [sourcesSummary, setSourcesSummary] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [applyingJob, setApplyingJob] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [syncingLive, setSyncingLive] = useState(false);

  const requestSeqRef = useRef(0);
  const selectedJobRef = useRef(null);
  const fetchLatestSilentRef = useRef(null);
  const lastFocusSyncRef = useRef(0);
  const activeUserId = user?.user_id || user?.id || null;

  useEffect(() => {
    selectedJobRef.current = selectedJob;
  }, [selectedJob]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchJobData(1, false);
    }, (search || locationFilter || skillFilter) ? 250 : 0);

    return () => clearTimeout(timer);
  }, [search, regionFilter, cityFilter, categoryFilter, skillFilter, locationFilter, workMode, experienceLevel, employmentType, salaryFilter, activeTab, activeUserId]);

  const buildActiveFilters = (pageNum = 1) => ({
    search: search.trim() || undefined,
    region: regionFilter !== 'All' ? regionFilter : undefined,
    city: cityFilter !== 'All' ? cityFilter : undefined,
    category: categoryFilter !== 'All' ? categoryFilter : undefined,
    skill: skillFilter.trim() || undefined,
    location: locationFilter.trim() || undefined,
    workMode: workMode !== 'All' ? workMode : undefined,
    experience: experienceLevel !== 'All' ? experienceLevel : undefined,
    employment_type: employmentType !== 'All' ? employmentType : undefined,
    salary: salaryFilter !== 'All' ? salaryFilter : undefined,
    page: pageNum,
    limit: 24
  });

  const fetchJobData = async (targetPage = 1, append = false, { silent = false } = {}) => {
    const reqId = ++requestSeqRef.current;
    if (append) {
      setLoadingMore(true);
    } else if (silent) {
      setSyncingLive(true);
    } else {
      setLoading(true);
      setPage(1);
    }
    if (!silent) setErrorMsg('');

    const filters = buildActiveFilters(targetPage);

    try {
      let mainRes;
      if (activeTab === 'saved') {
        mainRes = await jobService.getSavedJobs(activeUserId, filters);
      } else if (activeTab === 'recommended') {
        mainRes = await jobService.getRecommendedJobs(filters);
      } else {
        mainRes = await jobService.getJobs(filters);
      }

      if (requestSeqRef.current !== reqId) return;

      let resolvedList = [];
      if (!mainRes.success) {
        if (!append && !silent) setJobs([]);
        setErrorMsg(mainRes.error || 'Unable to load jobs. Please try again.');
      } else if (activeTab === 'recommended') {
        setHasResumeAnalysis(Boolean(mainRes.hasResumeAnalysis));
        setTotalJobsCount(mainRes.totalCount ?? null);
        setIndiaJobsCount(mainRes.indiaCount ?? null);
        setFilteredCount(mainRes.count ?? (mainRes.recommendations || []).length);
        setHasMore(false);
        setSourcesSummary(mainRes.sourcesSummary || []);
        setLastSyncedAt(mainRes.lastSyncedAt || null);
        resolvedList = mainRes.recommendations || [];
        setJobs(resolvedList);
      } else {
        if (typeof mainRes.hasResumeAnalysis === 'boolean') {
          setHasResumeAnalysis(mainRes.hasResumeAnalysis);
        }
        const incoming = mainRes.jobs || [];
        setTotalJobsCount(mainRes.totalCount ?? incoming.length);
        setIndiaJobsCount(mainRes.indiaCount ?? null);
        setFilteredCount(mainRes.filteredCount ?? mainRes.count ?? incoming.length);
        setHasMore(Boolean(mainRes.hasMore));
        setPage(mainRes.page ?? targetPage);
        setSourcesSummary(mainRes.sourcesSummary || []);
        setLastSyncedAt(mainRes.lastSyncedAt || null);
        resolvedList = incoming;
        setJobs((prev) => (append ? [...prev, ...incoming] : incoming));
      }

      // Keep currently opened job detail modal synced with live edits / unpublish / close events
      const openJob = selectedJobRef.current;
      if (openJob && mainRes.success && !append) {
        const matchInList = resolvedList.find((j) => String(j.id) === String(openJob.id));
        if (matchInList) {
          setSelectedJob((prev) => (prev && String(prev.id) === String(matchInList.id) ? { ...prev, ...matchInList } : prev));
        } else {
          const detailCheck = await jobService.getJobById(openJob.id);
          if (requestSeqRef.current === reqId) {
            if (detailCheck.success && detailCheck.job) {
              setSelectedJob(detailCheck.job);
            } else {
              setSelectedJob(null);
              setErrorMsg('The selected job posting was unpublished or closed by an administrator.');
            }
          }
        }
      }

      // Sync saved jobs badge & bookmark state on initial page load
      if (!append) {
        if (activeUserId) {
          const savedRes =
            activeTab === 'saved' && !search && !locationFilter && workMode === 'All' && experienceLevel === 'All' && employmentType === 'All' && salaryFilter === 'All'
              ? mainRes
              : await jobService.getSavedJobs(activeUserId);

          if (requestSeqRef.current === reqId && savedRes.success && Array.isArray(savedRes.jobs)) {
            setSavedJobIds(new Set(savedRes.jobs.map((j) => j.id)));
          }
        } else {
          setSavedJobIds(new Set());
        }
      }
    } catch (err) {
      if (requestSeqRef.current !== reqId) return;
      console.error('Error fetching jobs:', err);
      if (!append && !silent) setJobs([]);
      setErrorMsg(err.message || 'Unable to load jobs. Please try again.');
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
        setLoadingMore(false);
        setSyncingLive(false);
      }
    }
  };

  fetchLatestSilentRef.current = () => {
    fetchJobData(1, false, { silent: true });
  };

  // Real-time synchronization with Admin Job Management (Supabase Realtime + BroadcastChannel + focus refetch)
  useEffect(() => {
    let syncTimer = null;
    const triggerSilentSync = () => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        fetchLatestSilentRef.current?.();
      }, 250);
    };

    const jobsChannel = supabase
      .channel('candidate-jobs-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jobs' },
        triggerSilentSync
      )
      .subscribe();

    let broadcastChannel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel('careerai-jobs-sync');
        broadcastChannel.onmessage = () => {
          triggerSilentSync();
        };
      } catch {}
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 1500) return;
      lastFocusSyncRef.current = now;
      triggerSilentSync();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearTimeout(syncTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (broadcastChannel) {
        try {
          broadcastChannel.close();
        } catch {}
      }
      supabase.removeChannel(jobsChannel);
    };
  }, []);

  const handleLoadMore = () => {
    if (loadingMore || !hasMore) return;
    fetchJobData(page + 1, true);
  };

  const handleSaveJob = async (jobId) => {
    setSavedJobIds((prev) => new Set([...prev, jobId]));
    const res = await jobService.saveJob(activeUserId, jobId);
    if (!res.success) {
      setSavedJobIds((prev) => {
        const next = new Set(prev);
        next.delete(jobId);
        return next;
      });
      setErrorMsg(res.error || 'Failed to save job.');
    } else if (res.savedJobId && res.savedJobId !== jobId) {
      setSavedJobIds((prev) => {
        const next = new Set(prev);
        next.delete(jobId);
        next.add(res.savedJobId);
        return next;
      });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, id: res.savedJobId, isSaved: true } : j)));
    }
  };

  const handleUnsaveJob = async (jobId) => {
    const prevList = jobs;
    setSavedJobIds((prev) => {
      const next = new Set(prev);
      next.delete(jobId);
      return next;
    });
    if (activeTab === 'saved') {
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    }

    const res = await jobService.unsaveJob(activeUserId, jobId);
    if (!res.success) {
      setSavedJobIds((prev) => new Set([...prev, jobId]));
      if (activeTab === 'saved') {
        setJobs(prevList);
      }
      setErrorMsg(res.error || 'Failed to remove saved job.');
    }
  };

  const handleApplyJob = async (job) => {
    if (!job || job.isApplied) return;
    const isImported = Boolean(job.isImported || job.is_imported || (job.source && job.source !== 'CareerAI Direct' && job.source !== 'Manual'));
    if (!isImported) {
      setApplyingJob(job);
      return;
    }

    try {
      await api.post('/applications', {
        job_id: job.id,
        job_title: job.title,
        company: job.company || job.company_name,
        job_url: job.application_url || '',
        status: 'Applied'
      });
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, isApplied: true } : j)));
      if (selectedJob && selectedJob.id === job.id) {
        setSelectedJob((prev) => ({ ...prev, isApplied: true }));
      }
    } catch (err) {
      if (err.response?.status === 409 || err.response?.data?.isApplied) {
        setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, isApplied: true } : j)));
        if (selectedJob && selectedJob.id === job.id) {
          setSelectedJob((prev) => ({ ...prev, isApplied: true }));
        }
      }
    }
  };

  const handleClearFilters = () => {
    setSearch('');
    setRegionFilter('All');
    setCityFilter('All');
    setCategoryFilter('All');
    setSkillFilter('');
    setLocationFilter('');
    setWorkMode('All');
    setExperienceLevel('All');
    setEmploymentType('All');
    setSalaryFilter('All');
  };

  const hasActiveFilters = Boolean(
    search.trim() ||
    regionFilter !== 'All' ||
    cityFilter !== 'All' ||
    categoryFilter !== 'All' ||
    skillFilter.trim() ||
    locationFilter.trim() ||
    workMode !== 'All' ||
    experienceLevel !== 'All' ||
    employmentType !== 'All' ||
    salaryFilter !== 'All'
  );

  const getMatchScoreLabel = (score) => {
    if (score >= 85) return { label: 'Strong Match', color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' };
    if (score >= 70) return { label: 'Good Match', color: 'text-powder-blue border-powder-blue/30 bg-powder-blue/15' };
    if (score >= 55) return { label: 'Moderate Match', color: 'text-amber-400 border-amber-500/30 bg-amber-500/10' };
    return { label: 'Low Match', color: 'text-slate-400 border-slate-700 bg-slate-800/50' };
  };

  const renderEmptyState = () => {
    if (activeTab === 'recommended' && !hasResumeAnalysis) {
      return (
        <div className="glass-card p-12 rounded-2xl text-center space-y-4 border border-powder-blue/20">
          <FileText className="w-10 h-10 text-powder-blue mx-auto" />
          <h3 className="text-sm font-bold uppercase text-white">RESUME ANALYSIS REQUIRED FOR RECOMMENDATIONS</h3>
          <p className="text-xs font-medium text-slate-400 max-w-md mx-auto">
            Upload and analyze your resume first so CareerAI can rank jobs by your verified skills, experience, and match percentage.
          </p>
          <Link
            to="/resume"
            className="glow-brand-button text-xs py-2.5 px-5 rounded-xl font-bold inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" /> ANALYZE RESUME
          </Link>
        </div>
      );
    }

    if (activeTab === 'saved' && !hasActiveFilters) {
      return (
        <div className="glass-card p-12 rounded-2xl text-center space-y-3 border border-powder-blue/20">
          <Bookmark className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-sm font-bold uppercase text-white">NO SAVED JOBS YET</h3>
          <p className="text-xs font-medium text-slate-400">
            Bookmark jobs from the All Jobs or Recommended tabs to save them here.
          </p>
        </div>
      );
    }

    if (!hasActiveFilters && totalJobsCount === 0) {
      return (
        <div className="glass-card p-12 rounded-2xl text-center space-y-3 border border-powder-blue/20">
          <Briefcase className="w-10 h-10 text-powder-blue/70 mx-auto" />
          <h3 className="text-sm font-bold uppercase text-white">NO JOBS AVAILABLE YET</h3>
          <p className="text-xs font-medium text-slate-400 max-w-md mx-auto">
            There are currently no active job postings in the jobs database. Once jobs are published, they will appear here automatically.
          </p>
        </div>
      );
    }

    return (
      <div className="glass-card p-12 rounded-2xl text-center space-y-4 border border-powder-blue/20">
        <Briefcase className="w-10 h-10 text-slate-500 mx-auto" />
        <h3 className="text-sm font-bold uppercase text-white">NO MATCHING JOBS FOUND</h3>
        <p className="text-xs font-medium text-slate-400">
          Try adjusting your search keywords, work mode, or experience filters.
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClearFilters}
            className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold inline-flex items-center gap-1.5"
          >
            CLEAR FILTERS
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-powder-blue/15 pb-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Briefcase className="w-6 h-6 text-powder-blue" /> JOB MATCHING & RECOMMENDATIONS
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Browse available engineering roles or rank opportunities against your technical skills and AI resume analysis.
          </p>
        </div>

        {/* View Tabs */}
        <div className="flex items-center gap-2 bg-slate-900/60 p-1.5 rounded-xl border border-powder-blue/20">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg transition-all ${
              activeTab === 'all'
                ? 'bg-powder-blue text-slate-950 shadow-md font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All Jobs
          </button>
          <button
            onClick={() => setActiveTab('recommended')}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg flex items-center gap-1.5 transition-all ${
              activeTab === 'recommended'
                ? 'bg-powder-blue text-slate-950 shadow-md font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" /> Recommended
          </button>
          <button
            onClick={() => setActiveTab('saved')}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-lg flex items-center gap-1.5 transition-all ${
              activeTab === 'saved'
                ? 'bg-powder-blue text-slate-950 shadow-md font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" /> Saved Jobs ({savedJobIds.size})
          </button>
        </div>
      </div>

      {/* SEARCH & MULTI-FILTER CONTROL BAR */}
      <div className="glass-card p-4 rounded-2xl space-y-3 border border-powder-blue/20">

        {/* Region Priority Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-powder-blue/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Region:</span>
            {[
              { id: 'All', label: 'All (India Prioritized)' },
              { id: 'india', label: indiaJobsCount !== null ? `India Only (${indiaJobsCount})` : 'India Only' },
              { id: 'remote_india', label: 'Remote (India) / WFH' }
            ].map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => setRegionFilter(reg.id)}
                className={`px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all ${
                  regionFilter === reg.id
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {reg.label}
              </button>
            ))}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-[11px] font-bold uppercase tracking-wider text-warm-peach hover:underline"
            >
              Reset All Filters
            </button>
          )}
        </div>

        {/* Primary Search, City, Category & Skill Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search title or company (e.g. SDE, Razorpay)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field input-field-with-icon pl-10 h-10 text-xs font-medium w-full"
            />
          </div>

          {/* City Selector */}
          <div className="lg:col-span-3">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="input-field h-10 text-xs font-medium px-3 w-full"
              aria-label="Indian City"
            >
              <option value="All">All Cities (India &amp; Global)</option>
              <option value="Bengaluru">Bengaluru / Bangalore</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Delhi NCR">Delhi NCR</option>
              <option value="Noida">Noida</option>
              <option value="Gurugram">Gurugram</option>
              <option value="Pune">Pune</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Chennai">Chennai</option>
              <option value="Kolkata">Kolkata</option>
              <option value="Remote (India)">Remote (India)</option>
            </select>
          </div>

          {/* Job Category Selector */}
          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="input-field h-10 text-xs font-medium px-3 w-full"
              aria-label="Job Category"
            >
              <option value="All">All Job Categories</option>
              <option value="Software Engineer">Software Engineer</option>
              <option value="Full Stack Developer">Full Stack Developer</option>
              <option value="Frontend Developer">Frontend Developer</option>
              <option value="Backend Developer">Backend Developer</option>
              <option value="React Developer">React Developer</option>
              <option value="Node.js Developer">Node.js Developer</option>
              <option value="MERN Stack Developer">MERN Stack Developer</option>
              <option value="AI/ML Engineer">AI/ML Engineer</option>
              <option value="Data Analyst">Data Analyst</option>
              <option value="Software Developer Intern">Software Developer Intern</option>
            </select>
          </div>

          {/* Skill Input */}
          <div className="lg:col-span-2">
            <input
              type="text"
              placeholder="Skill (React, Python...)"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="input-field h-10 text-xs font-medium px-3 w-full"
            />
          </div>
        </div>

        {/* Mode & Experience Pills Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          {/* Work Mode Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Mode:</span>
            {['All', 'Remote', 'Hybrid', 'Onsite'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setWorkMode(mode)}
                className={`px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all ${
                  workMode === mode
                    ? 'bg-powder-blue/25 border-powder-blue/50 text-powder-blue'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Experience Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Exp:</span>
            {[
              { id: 'All', label: 'All' },
              { id: 'Fresher', label: 'Fresher / Intern' },
              { id: '0-1 years', label: '0-1 yrs' },
              { id: '0-2 years', label: '0-2 yrs' },
              { id: 'Experienced', label: 'Experienced' }
            ].map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => setExperienceLevel(exp.id)}
                className={`px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-lg border transition-all ${
                  experienceLevel === exp.id
                    ? 'bg-powder-blue/25 border-powder-blue/50 text-powder-blue'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {exp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Employment Type, Salary & Custom City Aligned Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={employmentType}
            onChange={(e) => setEmploymentType(e.target.value)}
            className="input-field h-10 text-xs font-medium px-3 w-full"
            aria-label="Employment Type"
          >
            <option value="All">All Employment Types</option>
            <option value="Full-time">Full-time</option>
            <option value="Internship">Internship</option>
            <option value="Contract">Contract</option>
            <option value="Part-time">Part-time</option>
          </select>

          <select
            value={salaryFilter}
            onChange={(e) => setSalaryFilter(e.target.value)}
            className="input-field h-10 text-xs font-medium px-3 w-full"
            aria-label="Salary Filter"
          >
            <option value="All">Any Salary</option>
            <option value="listed">Salary Disclosed</option>
            <option value="50000">$50k+ / eq.</option>
            <option value="100000">$100k+ / eq.</option>
          </select>

          <input
            type="text"
            placeholder="Other city or keyword..."
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="input-field h-10 text-xs font-medium px-3 w-full"
          />
        </div>

        {/* Live Source & Updated Info Strip */}
        {(totalJobsCount !== null || lastSyncedAt) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-powder-blue/10 text-[11px] text-slate-400">
            <span>
              Showing <strong className="text-slate-200">{jobs.length}</strong>
              {filteredCount !== null && filteredCount > jobs.length ? ` of ${filteredCount}` : ''}
              {totalJobsCount !== null ? ` (${totalJobsCount} total active • ${indiaJobsCount ?? 0} India)` : ' listings'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {sourcesSummary
                .filter((s) => s.count > 0)
                .map((s) => (
                  <span key={s.source} className="px-2 py-0.5 rounded bg-slate-900/70 border border-slate-800 text-[10px]">
                    {s.source}: {s.count}
                  </span>
                ))}
              {lastSyncedAt && (
                <span>Updated {new Date(lastSyncedAt).toLocaleString()}</span>
              )}
              <button
                type="button"
                onClick={() => fetchJobData(1, false, { silent: true })}
                disabled={syncingLive}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-powder-blue/10 border border-powder-blue/25 text-powder-blue hover:bg-powder-blue/20 text-[10px] font-bold uppercase disabled:opacity-60"
                title="Refresh live job listings"
              >
                <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                {syncingLive ? 'Syncing' : 'Sync'}
              </button>
            </div>
          </div>
        )}

      </div>

      {/* ERROR BANNER */}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-300 flex items-center justify-between gap-3 rounded-xl">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4.5 h-4.5 text-red-400 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchJobData(1, false)}
            className="px-3 py-1 rounded-lg border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 text-[11px] font-bold uppercase"
          >
            Retry
          </button>
        </div>
      )}

      {/* JOB GRID SECTION */}
      {loading ? (
        <div className="py-16 text-center space-y-4">
          <div className="w-12 h-12 bg-powder-blue text-slate-950 flex items-center justify-center mx-auto animate-spin rounded-xl shadow-lg shadow-powder-blue/30">
            <RefreshCw className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold uppercase text-white">Finding the best jobs for you...</h3>
          <p className="text-xs text-slate-400">Loading available job listings and matching requirements.</p>
        </div>
      ) : errorMsg ? null : jobs.length === 0 ? (
        renderEmptyState()
      ) : (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs.map((job) => {
              const isJobSaved = savedJobIds.has(job.id) || Boolean(job.isSaved);
              return (
                <JobCard
                  key={job.id}
                  job={{ ...job, isSaved: isJobSaved }}
                  onSave={handleSaveJob}
                  onUnsave={handleUnsaveJob}
                  onApply={handleApplyJob}
                  onViewDetails={(j) => setSelectedJob({ ...j, isSaved: isJobSaved })}
                />
              );
            })}
          </div>

          {hasMore && activeTab === 'all' && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="pill-border-button px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 disabled:opacity-60"
              >
                {loadingMore ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Loading More Jobs...
                  </>
                ) : (
                  <>
                    Load More Jobs ({filteredCount ? `${filteredCount - jobs.length} remaining` : 'Next Page'})
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* JOB DETAIL MODAL */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-card max-w-2xl w-full p-6 sm:p-8 space-y-6 max-h-[90vh] overflow-y-auto border border-powder-blue/30 shadow-2xl relative rounded-2xl">

            <button
              onClick={() => setSelectedJob(null)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-white border border-slate-800 bg-slate-900/60"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 pr-8">
              <img
                src={selectedJob.company_logo || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=60'}
                alt={selectedJob.company || selectedJob.company_name || selectedJob.title}
                className="w-14 h-14 object-cover border border-powder-blue/20 rounded-xl p-1 bg-slate-900"
                onError={(e) => {
                  e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100&auto=format&fit=crop&q=60';
                }}
              />
              <div className="space-y-1">
                <h2 className="text-xl font-bold uppercase tracking-tight text-white">{selectedJob.title}</h2>
                {(selectedJob.company || selectedJob.company_name) && (
                  <p className="text-xs font-bold text-powder-blue uppercase tracking-wider">
                    {selectedJob.company || selectedJob.company_name}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-300 pt-1">
                  {selectedJob.location && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-powder-blue" /> {selectedJob.location}
                    </span>
                  )}
                  {(selectedJob.work_mode || selectedJob.remote) && (
                    <span className="flex items-center gap-1">
                      <Briefcase className="w-3.5 h-3.5 text-powder-blue" /> {selectedJob.work_mode || selectedJob.remote}
                    </span>
                  )}
                  {(selectedJob.employment_type || selectedJob.job_type) && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-powder-blue" /> {selectedJob.employment_type || selectedJob.job_type}
                    </span>
                  )}
                  {selectedJob.salary_range && (
                    <span className="flex items-center gap-1 text-emerald-400 font-bold">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> {selectedJob.salary_range}
                    </span>
                  )}
                  {(selectedJob.posted_at || selectedJob.created_at) && (
                    <span className="flex items-center gap-1 text-slate-400">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />{' '}
                      Posted {new Date(selectedJob.posted_at || selectedJob.created_at).toLocaleDateString()}
                    </span>
                  )}
                  {selectedJob.expires_at && !Number.isNaN(new Date(selectedJob.expires_at).getTime()) && (
                    <span className="flex items-center gap-1 text-warm-peach">
                      <Clock className="w-3.5 h-3.5 text-warm-peach" />{' '}
                      Apply by {new Date(selectedJob.expires_at).toLocaleDateString()}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-[10px] font-bold uppercase text-slate-300">
                    Source: {selectedJob.source || 'CareerAI Direct'}
                  </span>
                </div>
              </div>
            </div>

            {/* AI Match Rationale Banner (only when resume match score exists) */}
            {typeof selectedJob.matchPercentage === 'number' && (
              <div className="p-4 rounded-xl bg-slate-900/80 border border-powder-blue/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-powder-blue">
                    <Sparkles className="w-4 h-4 text-amber-300" /> AI Skill Match Assessment
                  </div>
                  {(() => {
                    const matchInfo = getMatchScoreLabel(selectedJob.matchPercentage);
                    return (
                      <span className={`text-[10px] font-bold uppercase px-2.5 py-1 rounded-md border ${matchInfo.color}`}>
                        {selectedJob.matchPercentage}% • {matchInfo.label}
                      </span>
                    );
                  })()}
                </div>
                {Array.isArray(selectedJob.whyItMatches) && selectedJob.whyItMatches.length > 0 && (
                  <ul className="text-xs font-medium text-slate-300 space-y-1 pl-4 list-disc">
                    {selectedJob.whyItMatches.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Job Description */}
            {selectedJob.description && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">JOB DESCRIPTION</h4>
                <p className="text-xs font-medium text-slate-300 leading-relaxed whitespace-pre-wrap">{selectedJob.description}</p>
              </div>
            )}

            {/* Key Responsibilities */}
            {selectedJob.responsibilities && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">KEY RESPONSIBILITIES</h4>
                <p className="text-xs font-medium text-slate-300 leading-relaxed whitespace-pre-wrap">{selectedJob.responsibilities}</p>
              </div>
            )}

            {/* Minimum Experience & Education */}
            {(selectedJob.experience_required || selectedJob.education_required) && (
              <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-900/50 border border-white/10 text-xs">
                {selectedJob.experience_required && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Minimum Experience</span>
                    <span className="font-semibold text-white">{selectedJob.experience_required}</span>
                  </div>
                )}
                {selectedJob.education_required && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Education Requirement</span>
                    <span className="font-semibold text-white">{selectedJob.education_required}</span>
                  </div>
                )}
              </div>
            )}

            {/* Matched Technical Skills */}
            {Array.isArray(selectedJob.matchedSkills) && selectedJob.matchedSkills.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> MATCHED SKILLS
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedJob.matchedSkills.map((s, i) => (
                    <SkillBadge key={i} skill={s} variant="matched" />
                  ))}
                </div>
              </div>
            )}

            {/* Required Technical Skills */}
            {Array.isArray(selectedJob.required_skills) && selectedJob.required_skills.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Briefcase className="w-3.5 h-3.5 text-powder-blue" /> ALL REQUIRED TECHNICAL SKILLS
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedJob.required_skills.map((s, i) => (
                    <SkillBadge key={i} skill={s} variant="brand" />
                  ))}
                </div>
              </div>
            )}

            {/* Preferred Skills */}
            {Array.isArray(selectedJob.preferred_skills) && selectedJob.preferred_skills.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">PREFERRED / NICE-TO-HAVE SKILLS</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedJob.preferred_skills.map((s, i) => (
                    <SkillBadge key={i} skill={s} variant="matched" />
                  ))}
                </div>
              </div>
            )}

            {/* Missing Skill Gap */}
            {Array.isArray(selectedJob.missingSkills) && selectedJob.missingSkills.length > 0 && (
              <div className="space-y-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> SKILL GAPS TO LEARN
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedJob.missingSkills.map((ms, i) => (
                    <SkillBadge key={i} skill={ms} variant="missing" size="xs" />
                  ))}
                </div>
              </div>
            )}

            {/* Modal Footer Actions */}
            <div className="pt-4 border-t border-powder-blue/20 flex items-center justify-between gap-3">
              <button
                onClick={() => {
                  if (savedJobIds.has(selectedJob.id)) {
                    handleUnsaveJob(selectedJob.id);
                  } else {
                    handleSaveJob(selectedJob.id);
                  }
                  setSelectedJob((prev) => ({ ...prev, isSaved: !prev.isSaved }));
                }}
                className={`pill-border-button text-xs py-2 px-4 rounded-xl font-bold flex items-center gap-1.5 ${
                  savedJobIds.has(selectedJob.id) ? 'text-powder-blue border-powder-blue/40 bg-powder-blue/15' : 'text-slate-300'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${savedJobIds.has(selectedJob.id) ? 'fill-current text-powder-blue' : ''}`} />
                {savedJobIds.has(selectedJob.id) ? 'Saved' : 'Save Job'}
              </button>

              <div className="flex items-center gap-2">
                <button onClick={() => setSelectedJob(null)} className="pill-border-button text-xs py-2 px-4 rounded-xl font-bold">
                  CLOSE
                </button>
                {(selectedJob.isImported || selectedJob.is_imported) && /^https?:\/\//i.test(String(selectedJob.application_url || '').trim()) ? (
                  <a
                    href={selectedJob.application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleApplyJob(selectedJob)}
                    className={`glow-brand-button text-xs py-2 px-5 rounded-xl font-bold flex items-center gap-1.5 ${
                      selectedJob.isApplied ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : ''
                    }`}
                  >
                    {selectedJob.isApplied ? 'APPLIED' : 'APPLY NOW'} <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(selectedJob.isApplied)}
                    onClick={() => handleApplyJob(selectedJob)}
                    className={`glow-brand-button text-xs py-2 px-5 rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-75 ${
                      selectedJob.isApplied ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : ''
                    }`}
                  >
                    {selectedJob.isApplied ? 'APPLIED' : 'APPLY NOW'}
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* CANDIDATE JOB APPLICATION MODAL */}
      {applyingJob && (
        <JobApplicationModal
          job={applyingJob}
          onClose={() => setApplyingJob(null)}
          onSubmitted={(jobId) => {
            setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, isApplied: true } : j)));
            if (selectedJob && selectedJob.id === jobId) {
              setSelectedJob((prev) => ({ ...prev, isApplied: true }));
            }
          }}
        />
      )}

    </div>
  );
}
