import { supabase } from './supabase';
import api from './api';

function matchesExperienceFallback(job, expFilter) {
  if (!expFilter || expFilter === 'All') return true;
  const target = String(expFilter).toLowerCase().trim();
  const jobExp = String(job.experience_required || job.experience_level || '').toLowerCase().trim();
  if (!jobExp) return false;
  if (jobExp.includes(target)) return true;
  if (target === '0-2 years') {
    return (
      jobExp.includes('0-1') ||
      jobExp.includes('0-2') ||
      jobExp.includes('1-2') ||
      jobExp.includes('fresh') ||
      jobExp.includes('entry') ||
      jobExp.includes('intern')
    );
  }
  if (target === '1-3 years') {
    return (
      jobExp.includes('1-2') ||
      jobExp.includes('1-3') ||
      jobExp.includes('2-3') ||
      jobExp.includes('1+') ||
      jobExp.includes('2+')
    );
  }
  return false;
}

function filterJobsLocally(jobs, filters = {}) {
  let results = [...jobs];
  if (filters.search && String(filters.search).trim()) {
    const q = String(filters.search).toLowerCase().trim();
    results = results.filter(
      (j) =>
        (j.title && j.title.toLowerCase().includes(q)) ||
        (j.company && j.company.toLowerCase().includes(q)) ||
        (j.company_name && j.company_name.toLowerCase().includes(q)) ||
        (j.location && j.location.toLowerCase().includes(q)) ||
        (j.description && j.description.toLowerCase().includes(q)) ||
        (Array.isArray(j.required_skills) && j.required_skills.some((s) => String(s).toLowerCase().includes(q)))
    );
  }
  if (filters.workMode && filters.workMode !== 'All') {
    const mode = String(filters.workMode).toLowerCase().trim();
    results = results.filter(
      (j) =>
        (j.work_mode && j.work_mode.toLowerCase() === mode) ||
        (j.remote && j.remote.toLowerCase() === mode)
    );
  }
  const exp = filters.experience_level || filters.experience;
  if (exp && exp !== 'All') {
    results = results.filter((j) => matchesExperienceFallback(j, exp));
  }
  if (filters.location && filters.location !== 'All' && String(filters.location).trim()) {
    const loc = String(filters.location).toLowerCase().trim();
    results = results.filter((j) => j.location && j.location.toLowerCase().includes(loc));
  }
  const empType = filters.employment_type || filters.job_type;
  if (empType && empType !== 'All') {
    const t = String(empType).toLowerCase().trim();
    results = results.filter((j) =>
      j.employment_type?.toLowerCase() === t || j.job_type?.toLowerCase() === t
    );
  }
  if (filters.salary && filters.salary !== 'All') {
    if (filters.salary === 'listed') {
      results = results.filter((j) => Boolean(j.salary_range || j.salary_min || j.salary_max));
    } else {
      const thresh = Number(filters.salary);
      if (!Number.isNaN(thresh) && thresh > 0) {
        results = results.filter((j) => Number(j.salary_max || j.salary_min || 0) >= thresh);
      }
    }
  }
  return results;
}

export const jobService = {
  // Fetch all active jobs with optional search, filters, and pagination
  async getJobs(filters = {}) {
    let apiError = null;
    try {
      const params = {
        ...filters,
        experience_level: filters.experience_level || filters.experience
      };
      const response = await api.get('/jobs', { params });
      if (response.data && response.data.success) {
        return {
          success: true,
          jobs: response.data.jobs || [],
          totalCount: response.data.totalCount ?? (response.data.jobs || []).length,
          directCount: response.data.directCount ?? null,
          indiaCount: response.data.indiaCount ?? null,
          remoteIndiaCount: response.data.remoteIndiaCount ?? null,
          filteredCount: response.data.filteredCount ?? response.data.count ?? (response.data.jobs || []).length,
          count: response.data.count ?? (response.data.jobs || []).length,
          page: response.data.page ?? 1,
          totalPages: response.data.totalPages ?? 1,
          hasMore: Boolean(response.data.hasMore),
          sourcesSummary: response.data.sourcesSummary || [],
          lastSyncedAt: response.data.lastSyncedAt || null,
          hasResumeAnalysis: Boolean(response.data.hasResumeAnalysis)
        };
      }
      apiError = response.data?.message || 'Unexpected response from jobs API.';
    } catch (err) {
      apiError = err.response?.data?.message || err.message || 'Backend jobs endpoint unavailable.';
      console.warn('Backend API job search notice:', apiError);
    }

    // Supabase direct fallback only when backend API failed
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        return {
          success: false,
          jobs: [],
          totalCount: 0,
          error: error.message || apiError || 'Failed to fetch jobs.'
        };
      }

      const nowMs = Date.now();
      const allRows = (data || [])
        .filter((j) => {
          if (j.is_active === false || j.is_published === false) return false;
          const st = String(j.status || '').toLowerCase().trim();
          if (st && st !== 'published') return false;
          if (!j.expires_at) return true;
          const expMs = new Date(j.expires_at).getTime();
          return Number.isNaN(expMs) || expMs > nowMs;
        })
        .map((j) => {
          const sourceName = j.source || 'CareerAI Direct';
          const isImported = Boolean(j.external_id) || (sourceName !== 'CareerAI Direct' && sourceName !== 'Manual');
          return {
            ...j,
            status: 'published',
            source: sourceName,
            isImported,
            is_imported: isImported
          };
        })
        .sort((a, b) => {
          const aDirect = a.isImported ? 0 : 1;
          const bDirect = b.isImported ? 0 : 1;
          if (bDirect !== aDirect) return bDirect - aDirect;
          return new Date(b.posted_at || b.created_at || 0).getTime() - new Date(a.posted_at || a.created_at || 0).getTime();
        });

      const filtered = filterJobsLocally(allRows, filters).map((j) => ({
        ...j,
        matchPercentage: null,
        matchedSkills: [],
        missingSkills: [],
        whyItMatches: []
      }));

      return {
        success: true,
        jobs: filtered,
        totalCount: allRows.length,
        directCount: allRows.filter((j) => !j.isImported).length,
        count: filtered.length,
        hasResumeAnalysis: false
      };
    } catch (e) {
      console.warn('Supabase jobs fallback query error:', e);
      return {
        success: false,
        jobs: [],
        totalCount: 0,
        error: apiError || e.message || 'Unable to load jobs.'
      };
    }
  },

  // Fetch personalized recommended jobs based on user's resume analysis & profile
  async getRecommendedJobs(filters = {}) {
    try {
      const params = {
        ...filters,
        experience_level: filters.experience_level || filters.experience
      };
      const response = await api.get('/jobs/recommended', { params });
      if (response.data && response.data.success) {
        return {
          success: true,
          recommendations: response.data.recommendations || [],
          hasResumeAnalysis: Boolean(response.data.hasResumeAnalysis),
          totalCount: response.data.totalCount ?? 0,
          indiaCount: response.data.indiaCount ?? null,
          remoteIndiaCount: response.data.remoteIndiaCount ?? null,
          count: response.data.count ?? (response.data.recommendations || []).length,
          sourcesSummary: response.data.sourcesSummary || [],
          lastSyncedAt: response.data.lastSyncedAt || null
        };
      }
      return {
        success: false,
        recommendations: [],
        hasResumeAnalysis: false,
        error: response.data?.message || 'Failed to load job recommendations.'
      };
    } catch (err) {
      console.warn('Failed to fetch job recommendations from backend:', err);
      return {
        success: false,
        recommendations: [],
        hasResumeAnalysis: false,
        error: err.response?.data?.message || err.message || 'Failed to fetch recommended jobs.'
      };
    }
  },

  // Fetch saved jobs for authenticated user
  async getSavedJobs(userId, filters = {}) {
    let apiError = null;
    try {
      const params = {
        ...filters,
        experience_level: filters.experience_level || filters.experience
      };
      const response = await api.get('/jobs/saved', { params });
      if (response.data && response.data.success) {
        return {
          success: true,
          jobs: response.data.jobs || [],
          totalCount: response.data.totalCount ?? (response.data.jobs || []).length,
          hasResumeAnalysis: Boolean(response.data.hasResumeAnalysis)
        };
      }
      apiError = response.data?.message || 'Failed to fetch saved jobs.';
    } catch (err) {
      apiError = err.response?.data?.message || err.message || 'API getSavedJobs error.';
      console.warn('API getSavedJobs error:', apiError);
    }

    if (userId) {
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', userId)
          .maybeSingle();

        let query = supabase.from('saved_jobs').select('job_id, jobs(*)');
        if (profile?.id) {
          query = query.or(`user_id.eq.${userId},profile_id.eq.${profile.id}`);
        } else {
          query = query.eq('user_id', userId);
        }

        const { data, error } = await query;
        if (error) {
          return { success: false, jobs: [], totalCount: 0, error: error.message || apiError };
        }
        const allSaved = (data || [])
          .map((item) => item.jobs)
          .filter(Boolean)
          .map((j) => ({ ...j, isSaved: true }));
        const filtered = filterJobsLocally(allSaved, filters);
        return { success: true, jobs: filtered, totalCount: allSaved.length };
      } catch (e) {
        return { success: false, jobs: [], totalCount: 0, error: apiError || e.message };
      }
    }

    return { success: false, jobs: [], totalCount: 0, error: apiError || 'Authentication required.' };
  },

  // Save job for authenticated candidate
  async saveJob(userId, jobId) {
    try {
      const res = await api.post(`/jobs/${jobId}/save`);
      if (res.data?.success) {
        return { success: true, savedJobId: res.data.savedJobId || jobId };
      }
      return { success: false, error: res.data?.message || 'Failed to save job.' };
    } catch (e) {
      console.warn('API saveJob notice:', e.message);
      if (userId && jobId && !e.response) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();

          const payload = { user_id: userId, job_id: jobId };
          if (profile?.id) payload.profile_id = profile.id;

          const { error } = await supabase.from('saved_jobs').insert([payload]).select();
          if (!error || error.code === '23505') return { success: true };
          return { success: false, error: error.message };
        } catch (dbErr) {
          return { success: false, error: dbErr.message };
        }
      }
      return { success: false, error: e.response?.data?.message || e.message || 'Failed to save job.' };
    }
  },

  // Unsave job for authenticated candidate
  async unsaveJob(userId, jobId) {
    try {
      const res = await api.delete(`/jobs/${jobId}/save`);
      if (res.data?.success) {
        return { success: true };
      }
      return { success: false, error: res.data?.message || 'Failed to unsave job.' };
    } catch (e) {
      console.warn('API unsaveJob notice:', e.message);
      if (userId && jobId && !e.response) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle();

          let query = supabase.from('saved_jobs').delete().eq('job_id', jobId);
          if (profile?.id) {
            query = query.or(`user_id.eq.${userId},profile_id.eq.${profile.id}`);
          } else {
            query = query.eq('user_id', userId);
          }
          const { error } = await query;
          if (!error) return { success: true };
          return { success: false, error: error.message };
        } catch (dbErr) {
          return { success: false, error: dbErr.message };
        }
      }
      return { success: false, error: e.response?.data?.message || e.message || 'Failed to remove saved job.' };
    }
  },

  // Get job details with match rationale
  async getJobById(jobId) {
    try {
      const response = await api.get(`/jobs/${jobId}`);
      if (response.data && response.data.success) {
        return { success: true, job: response.data.job };
      }
    } catch (err) {
      console.warn('API getJobById error:', err.message);
    }
    return { success: false, job: null };
  },

  // Calculate job match for specific job
  async getJobMatch(jobId) {
    try {
      const response = await api.get(`/jobs/${jobId}/match`);
      if (response.data && response.data.success) {
        return { success: true, match: response.data.match };
      }
    } catch (err) {
      console.warn('API getJobMatch error:', err.message);
    }
    return { success: false, match: null };
  }
};

export default jobService;
