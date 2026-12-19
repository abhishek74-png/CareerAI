const jobMatchingService = require('../services/jobMatchingService');
const jobAggregatorService = require('../services/jobAggregatorService');
const env = require('../config/env');
const { supabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getClient(req) {
  return req.accessToken ? createUserClient(req.accessToken) : supabase;
}

function hasRealServiceRoleKey() {
  return Boolean(
    env.SUPABASE_SERVICE_ROLE_KEY &&
    !env.SUPABASE_SERVICE_ROLE_KEY.includes('mock') &&
    !env.SUPABASE_SERVICE_ROLE_KEY.includes('your_')
  );
}

// Collect profile, skills, resume analysis, education, and projects for matching
async function getCandidateProfileData(req) {
  const userId = req.user?.id;
  if (!userId) {
    return {
      skills: [],
      experience_level: 'Fresh Graduate',
      preferred_roles: [],
      projects: [],
      hasResumeAnalysis: false
    };
  }

  const userClient = getClient(req);

  try {
    const { data: profile } = await userClient
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    const profileId = profile?.id;

    const [skillsRes, analysisRes, eduRes, projRes, expRes] = await Promise.allSettled([
      profileId ? userClient.from('user_skills').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      userClient
        .from('resume_analysis')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      profileId ? userClient.from('education').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? userClient.from('projects').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? userClient.from('experience').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] })
    ]);

    const userSkills = skillsRes.status === 'fulfilled' && skillsRes.value?.data ? skillsRes.value.data : [];
    const resumeAnalysis = analysisRes.status === 'fulfilled' && analysisRes.value?.data ? analysisRes.value.data : null;
    const education = eduRes.status === 'fulfilled' && eduRes.value?.data ? eduRes.value.data : [];
    const projects = projRes.status === 'fulfilled' && projRes.value?.data ? projRes.value.data : [];
    const experience = expRes.status === 'fulfilled' && expRes.value?.data ? expRes.value.data : [];

    const hasResumeAnalysis = Boolean(
      resumeAnalysis &&
      (resumeAnalysis.id || resumeAnalysis.overall_score !== undefined)
    );

    const profileSkills = Array.isArray(profile?.preferred_technologies) ? profile.preferred_technologies : [];
    const userSkillsList = userSkills.map(s => s.skill_name || s.name).filter(Boolean);
    const resumeTechSkills = Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : [];
    const resumeAllSkills = Array.isArray(resumeAnalysis?.skills) ? resumeAnalysis.skills : [];
    const combinedSkills = [...new Set([...profileSkills, ...userSkillsList, ...resumeTechSkills, ...resumeAllSkills])];

    return {
      profile: profile || {},
      skills: combinedSkills,
      user_skills: userSkills,
      resume_analysis: resumeAnalysis || {},
      hasResumeAnalysis,
      experience_level: profile?.experience_level || 'Fresh Graduate',
      preferred_roles: Array.isArray(profile?.preferred_roles) ? profile.preferred_roles : [],
      preferred_locations: Array.isArray(profile?.preferred_locations) ? profile.preferred_locations : [],
      education,
      projects: projects.length > 0 ? projects : (Array.isArray(resumeAnalysis?.projects) ? resumeAnalysis.projects : []),
      experience: experience.length > 0 ? experience : (Array.isArray(resumeAnalysis?.experience) ? resumeAnalysis.experience : [])
    };
  } catch (err) {
    console.warn('Notice building candidate profile for matching:', err.message);
    return {
      skills: [],
      experience_level: 'Fresh Graduate',
      preferred_roles: [],
      projects: [],
      hasResumeAnalysis: false
    };
  }
}

function isJobPubliclyVisible(job, nowMs = Date.now()) {
  if (!job) return false;
  if (job.is_active === false) return false;
  if (job.is_published === false) return false;
  const st = String(job.status || '').toLowerCase().trim();
  if (st && st !== 'published') return false;
  if (!job.expires_at) return true;
  const expMs = new Date(job.expires_at).getTime();
  return Number.isNaN(expMs) || expMs > nowMs;
}

// Fetch active, published, non-expired jobs from Supabase and merge with real external job feeds
async function fetchAvailableJobs(client = supabase, { includeExternal = true, forceRefresh = false } = {}) {
  const { data, error } = await client
    .from('jobs')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching jobs from Supabase:', error.message);
    throw error;
  }

  const nowMs = Date.now();
  const dbActiveJobs = (data || [])
    .filter((j) => isJobPubliclyVisible(j, nowMs))
    .map((j) => {
      const sourceName = j.source || 'CareerAI Direct';
      const isImported = Boolean(j.external_id) || (sourceName !== 'CareerAI Direct' && sourceName !== 'Manual');
      const indiaMeta = jobAggregatorService.detectIndiaMetadata(j.location, j.title, j.work_mode);
      const category = j.category || jobAggregatorService.classifyJobCategory(j.title, j.required_skills, j.employment_type);
      return {
        ...j,
        status: j.status || 'published',
        is_published: true,
        is_active: true,
        source: sourceName,
        isImported,
        is_imported: isImported,
        isIndia: indiaMeta.isIndia,
        isRemoteIndia: indiaMeta.isRemoteIndia,
        city: indiaMeta.city,
        category,
        last_synced_at: j.last_synced_at || j.updated_at || j.created_at
      };
    });

  const directCount = dbActiveJobs.filter((j) => !j.isImported).length;
  let sourcesSummary = [
    { source: 'CareerAI Direct', status: 'ok', count: directCount }
  ];
  let lastSyncedAt = dbActiveJobs[0]?.last_synced_at || null;
  let combined = [...dbActiveJobs];

  if (includeExternal) {
    try {
      const aggregated = await jobAggregatorService.getAggregatedJobs({ forceRefresh });
      const dbSourceExtKeys = new Set();
      const dbCompositeKeys = new Set();

      for (const row of dbActiveJobs) {
        if (row.external_id && row.source) {
          dbSourceExtKeys.add(`${jobAggregatorService.normalizeString(row.source)}::${row.external_id}`);
        }
        dbCompositeKeys.add(
          [
            jobAggregatorService.normalizeString(row.company || row.company_name),
            jobAggregatorService.normalizeString(row.title),
            jobAggregatorService.normalizeString(row.location),
            jobAggregatorService.normalizeString(row.application_url || '')
          ].join('::')
        );
      }

      const unsyncedExternal = (aggregated.jobs || []).filter((extJob) => {
        const extKey = `${jobAggregatorService.normalizeString(extJob.source)}::${extJob.external_id}`;
        const compKey = [
          jobAggregatorService.normalizeString(extJob.company),
          jobAggregatorService.normalizeString(extJob.title),
          jobAggregatorService.normalizeString(extJob.location),
          jobAggregatorService.normalizeString(extJob.application_url || '')
        ].join('::');
        return !dbSourceExtKeys.has(extKey) && !dbCompositeKeys.has(compKey);
      });

      combined = [...dbActiveJobs, ...unsyncedExternal];
      sourcesSummary = [...sourcesSummary, ...(aggregated.sourcesSummary || [])];
      if (aggregated.lastSyncedAt) {
        lastSyncedAt = aggregated.lastSyncedAt;
      }
    } catch (aggErr) {
      console.warn('Notice aggregating external job feeds:', aggErr.message);
    }
  }

  combined.sort((a, b) => {
    // Always prioritize Admin-published CareerAI Direct listings first so new postings appear at the top
    const aDirect = a.isImported ? 0 : 1;
    const bDirect = b.isImported ? 0 : 1;
    if (bDirect !== aDirect) return bDirect - aDirect;
    // Within each group, India-first then newest listings
    const aIndia = a.isIndia ? 1 : 0;
    const bIndia = b.isIndia ? 1 : 0;
    if (bIndia !== aIndia) return bIndia - aIndia;
    const aTime = new Date(a.posted_at || a.created_at || 0).getTime();
    const bTime = new Date(b.posted_at || b.created_at || 0).getTime();
    return bTime - aTime;
  });

  const indiaCount = combined.filter((j) => j.isIndia).length;
  const remoteIndiaCount = combined.filter((j) => j.isRemoteIndia).length;

  return {
    jobs: combined,
    dbCount: dbActiveJobs.length,
    directCount,
    indiaCount,
    remoteIndiaCount,
    sourcesSummary,
    lastSyncedAt
  };
}

function matchesExperienceFilter(job, filterValue) {
  if (!filterValue || filterValue === 'All') return true;
  const target = String(filterValue).toLowerCase().trim();
  const jobExp = String(job.experience_required || job.experience_level || '').toLowerCase().trim();
  const jobTitle = String(job.title || '').toLowerCase();
  const jobEmp = String(job.employment_type || job.job_type || '').toLowerCase();
  const combined = `${jobExp} ${jobTitle} ${jobEmp}`;

  if (jobExp.includes(target)) return true;

  if (target === 'fresher' || target === 'fresher / intern' || target === 'internship' || target === '0-1 years') {
    return (
      Boolean(job.isFresherFriendly) ||
      /\bintern(ship)?\b|\bfresher\b|\btrainee\b|\b0-1\b|\bentry[\s-]?level\b|\bjunior\b|\b202[67]\s*(?:grad|graduate|batch)\b|\bnew grad\b/.test(combined)
    );
  }
  if (target === '0-2 years' || target === 'entry-level') {
    return /\b0-1\b|\b0-2\b|\b1-2\b|\bfresh|\bentry|\bintern|\bjunior|\btrainee\b/.test(combined);
  }
  if (target === 'experienced') {
    return (
      !job.isFresherFriendly &&
      !/\bintern(ship)?\b|\bfresher\b|\btrainee\b/.test(combined) &&
      (/\bmid[\s-]?level\b|\bsenior\b|\blead\b|\bstaff\b|\bprincipal\b|\b2\+|\b3\+|\b4\+|\b5\+|\b2-5\b/.test(combined) || jobExp === 'not specified')
    );
  }
  if (target === '1-3 years') {
    return /\b1-2\b|\b1-3\b|\b2-3\b|\b1\+\b|\b2\+\b|\bentry[\s-]?level\b|\bmid[\s-]?level\b/.test(combined);
  }
  if (target === 'mid-level' || target === '2-5 years') {
    return /\bmid[\s-]?level\b|\b2-4\b|\b2-5\b|\b3\+|\b4\+/.test(combined);
  }
  if (target === 'senior' || target === '5+ years') {
    return /\bsenior\b|\b5\+|\b6\+|\b7\+|\blead\b|\bstaff\b|\bprincipal\b/.test(combined);
  }
  return false;
}

function matchesCityFilter(job, cityFilter) {
  if (!cityFilter || cityFilter === 'All') return true;
  const target = String(cityFilter).toLowerCase().trim();
  const loc = `${job.location || ''} ${job.city || ''}`.toLowerCase();

  if (target === 'bengaluru' || target === 'bangalore') {
    return /\bbengaluru\b|\bbangalore\b/.test(loc);
  }
  if (target === 'gurugram' || target === 'gurgaon') {
    return /\bgurugram\b|\bgurgaon\b/.test(loc);
  }
  if (target === 'delhi ncr' || target === 'delhi') {
    return /\bdelhi\b|\bncr\b|\bnoida\b|\bgurugram\b|\bgurgaon\b/.test(loc);
  }
  if (target === 'remote (india)' || target === 'remote india') {
    return Boolean(job.isRemoteIndia);
  }
  return loc.includes(target);
}

function matchesCategoryFilter(job, categoryFilter) {
  if (!categoryFilter || categoryFilter === 'All') return true;
  const target = String(categoryFilter).toLowerCase().trim();
  const jobCat = String(job.category || '').toLowerCase();
  const title = String(job.title || '').toLowerCase();
  const skills = (Array.isArray(job.required_skills) ? job.required_skills : []).map((s) => String(s).toLowerCase());

  if (jobCat === target) return true;
  if (target === 'react developer') return /\breact\b/.test(title) || skills.includes('react');
  if (target === 'node.js developer') return /\bnode(\.?js)?\b/.test(title) || skills.includes('node.js');
  if (target === 'mern stack developer') {
    return /\bmern\b/.test(title) || (skills.includes('react') && skills.includes('node.js') && skills.includes('mongodb'));
  }
  if (target === 'software developer intern') return job.employment_type === 'Internship' || /\bintern\b|\btrainee\b/.test(title);
  if (target === 'full stack developer') return /\bfull[\s-]?stack\b/.test(title) || jobCat.includes('full stack');
  if (target === 'frontend developer') return /\bfront[\s-]?end\b|\bui\b/.test(title) || jobCat.includes('frontend');
  if (target === 'backend developer') return /\bback[\s-]?end\b|\bserver\b/.test(title) || jobCat.includes('backend');
  if (target === 'ai/ml engineer') return /\bai\b|\bml\b|\bmachine learning\b|\bllm\b|\bdata scientist\b/.test(title) || jobCat.includes('ai/ml');
  if (target === 'data analyst') return /\bdata analyst\b|\bbusiness analyst\b|\banalytics\b/.test(title) || jobCat.includes('data analyst');
  if (target === 'software engineer') return /\bsoftware\b|\bsde\b|\bdeveloper\b|\bengineer\b/.test(title);

  return jobCat.includes(target) || title.includes(target);
}

function matchesSalaryFilter(job, salaryFilter) {
  if (!salaryFilter || salaryFilter === 'All') return true;
  if (salaryFilter === 'listed' || salaryFilter === 'disclosed') {
    return Boolean(job.salary_range || job.salary_min || job.salary_max);
  }
  const threshold = Number(salaryFilter);
  if (!Number.isNaN(threshold) && threshold > 0) {
    const val = Number(job.salary_max || job.salary_min || 0);
    return val >= threshold;
  }
  return true;
}

function applyJobFilters(jobs, query = {}) {
  const {
    search,
    region,
    city,
    category,
    location,
    workMode,
    job_type,
    employment_type,
    remote,
    experience,
    experience_level,
    salary,
    source,
    skill
  } = query;
  let results = [...jobs];

  if (region && region !== 'All' && region !== 'all') {
    const r = String(region).toLowerCase().trim();
    if (r === 'india') {
      results = results.filter((j) => Boolean(j.isIndia));
    } else if (r === 'remote_india' || r === 'remote-india') {
      results = results.filter((j) => Boolean(j.isRemoteIndia));
    }
  }

  if (city && city !== 'All') {
    results = results.filter((j) => matchesCityFilter(j, city));
  }

  if (category && category !== 'All') {
    results = results.filter((j) => matchesCategoryFilter(j, category));
  }

  if (search && String(search).trim()) {
    const q = String(search).toLowerCase().trim();
    results = results.filter((j) =>
      (j.title && j.title.toLowerCase().includes(q)) ||
      (j.company && j.company.toLowerCase().includes(q)) ||
      (j.company_name && j.company_name.toLowerCase().includes(q)) ||
      (j.location && j.location.toLowerCase().includes(q)) ||
      (j.city && j.city.toLowerCase().includes(q)) ||
      (j.category && j.category.toLowerCase().includes(q)) ||
      (j.source && j.source.toLowerCase().includes(q)) ||
      (j.description && j.description.toLowerCase().includes(q)) ||
      (Array.isArray(j.required_skills) && j.required_skills.some((s) => String(s).toLowerCase().includes(q))) ||
      (Array.isArray(j.preferred_skills) && j.preferred_skills.some((s) => String(s).toLowerCase().includes(q)))
    );
  }

  const modeFilter = workMode || remote;
  if (modeFilter && modeFilter !== 'All') {
    const rawTarget = String(modeFilter).toLowerCase().trim();
    const targetMode = rawTarget === 'work from home' || rawTarget === 'wfh' ? 'remote' : rawTarget;
    results = results.filter((j) => {
      if (j.work_mode && String(j.work_mode).toLowerCase() === targetMode) return true;
      if (typeof j.remote === 'boolean') {
        return targetMode === 'remote' ? j.remote : !j.remote;
      }
      return j.remote && String(j.remote).toLowerCase() === targetMode;
    });
  }

  const typeFilter = employment_type || job_type;
  if (typeFilter && typeFilter !== 'All') {
    const targetType = String(typeFilter).toLowerCase().trim();
    results = results.filter((j) =>
      j.employment_type?.toLowerCase() === targetType ||
      j.job_type?.toLowerCase() === targetType
    );
  }

  const expFilter = experience_level || experience;
  if (expFilter && expFilter !== 'All') {
    results = results.filter((j) => matchesExperienceFilter(j, expFilter));
  }

  if (location && location !== 'All' && String(location).trim()) {
    const targetLoc = String(location).toLowerCase().trim();
    results = results.filter((j) => matchesCityFilter(j, targetLoc) || (j.location && j.location.toLowerCase().includes(targetLoc)));
  }

  if (salary && salary !== 'All') {
    results = results.filter((j) => matchesSalaryFilter(j, salary));
  }

  if (source && source !== 'All') {
    const targetSrc = String(source).toLowerCase().trim();
    if (targetSrc === 'direct' || targetSrc === 'admin') {
      results = results.filter((j) => !j.isImported);
    } else if (targetSrc === 'imported') {
      results = results.filter((j) => j.isImported);
    } else {
      results = results.filter((j) => String(j.source || '').toLowerCase() === targetSrc);
    }
  }

  if (skill && String(skill).trim()) {
    const targetSkill = String(skill).toLowerCase().trim();
    results = results.filter((j) =>
      Array.isArray(j.required_skills) &&
      j.required_skills.some((s) => String(s).toLowerCase().includes(targetSkill))
    );
  }

  return results;
}

// Helper to fetch set of saved job IDs strictly per userId/profileId
async function getSavedJobIds(req, profileId) {
  const set = new Set();
  const userId = req.user?.id;
  if (!userId) return set;

  const userClient = getClient(req);

  try {
    let query = userClient.from('saved_jobs').select('job_id');
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    let { data, error } = await query;
    if (error && profileId) {
      const retry = await userClient
        .from('saved_jobs')
        .select('job_id')
        .eq('profile_id', profileId);
      data = retry.data;
      error = retry.error;
    }
    if (!error && Array.isArray(data)) {
      data.forEach((item) => {
        if (item.job_id) set.add(String(item.job_id));
      });
    }
  } catch (e) {
    console.warn('Error fetching saved jobs:', e.message);
  }

  return set;
}

// Helper to fetch set of applied job IDs strictly per userId/profileId
async function getAppliedJobIds(req, profileId) {
  const set = new Set();
  const userId = req.user?.id;
  if (!userId) return set;

  const userClient = getClient(req);

  try {
    let query = userClient.from('applications').select('job_id, job_title, company');
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    let { data, error } = await query;
    if (error && profileId) {
      const retry = await userClient
        .from('applications')
        .select('job_id, job_title, company')
        .eq('profile_id', profileId);
      data = retry.data;
      error = retry.error;
    }
    if (!error && Array.isArray(data)) {
      data.forEach((item) => {
        if (item.job_id) set.add(String(item.job_id));
        if (item.job_title && item.company) {
          set.add(`${item.job_title.toLowerCase().trim()}::${item.company.toLowerCase().trim()}`);
        }
      });
    }
  } catch (e) {}

  return set;
}

function formatJobOutput(job, { candidateData, savedSet, appliedSet, includeMatch }) {
  const jobKey = `${(job.title || '').toLowerCase().trim()}::${(job.company || job.company_name || '').toLowerCase().trim()}`;
  const isSaved = savedSet.has(String(job.id));
  const isApplied = appliedSet.has(String(job.id)) || appliedSet.has(jobKey);
  const sourceName = job.source || 'CareerAI Direct';
  const isImported = typeof job.isImported === 'boolean'
    ? job.isImported
    : (Boolean(job.external_id) || (sourceName !== 'CareerAI Direct' && sourceName !== 'Manual'));

  if (includeMatch) {
    const match = jobMatchingService.calculateMatch(candidateData, job);
    return {
      ...job,
      source: sourceName,
      isImported,
      last_synced_at: job.last_synced_at || job.updated_at || job.created_at,
      matchPercentage: match.match_score,
      matchedSkills: match.matched_skills,
      missingSkills: match.missing_skills,
      whyItMatches: Array.isArray(match.why_it_matches) ? match.why_it_matches : [match.match_reason],
      fresherFriendly: Boolean(match.fresher_friendly),
      isSaved,
      isApplied
    };
  }

  return {
    ...job,
    source: sourceName,
    isImported,
    last_synced_at: job.last_synced_at || job.updated_at || job.created_at,
    matchPercentage: null,
    matchedSkills: [],
    missingSkills: [],
    whyItMatches: [],
    fresherFriendly: jobMatchingService.isFresherFriendlyJob(job),
    isSaved,
    isApplied
  };
}

exports.getJobs = async (req, res, next) => {
  try {
    const userClient = getClient(req);
    const forceRefresh = req.query.refresh === 'true';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 24));

    const { jobs: allJobs, directCount, indiaCount, remoteIndiaCount, sourcesSummary, lastSyncedAt } = await fetchAvailableJobs(userClient, {
      includeExternal: true,
      forceRefresh
    });

    const filteredJobs = applyJobFilters(allJobs, req.query);

    const candidateData = await getCandidateProfileData(req);
    const profileId = candidateData.profile?.id || null;
    const savedSet = await getSavedJobIds(req, profileId);
    const appliedSet = await getAppliedJobIds(req, profileId);

    const totalFiltered = filteredJobs.length;
    const startIdx = (page - 1) * limit;
    const pageJobs = filteredJobs.slice(startIdx, startIdx + limit);

    const processedJobs = pageJobs.map((job) =>
      formatJobOutput(job, {
        candidateData,
        savedSet,
        appliedSet,
        includeMatch: candidateData.hasResumeAnalysis
      })
    );

    res.json({
      success: true,
      totalCount: allJobs.length,
      directCount,
      indiaCount,
      remoteIndiaCount,
      filteredCount: totalFiltered,
      count: processedJobs.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
      hasMore: startIdx + processedJobs.length < totalFiltered,
      hasResumeAnalysis: candidateData.hasResumeAnalysis,
      sourcesSummary,
      lastSyncedAt,
      jobs: processedJobs
    });
  } catch (err) {
    next(err);
  }
};

exports.getRecommendedJobs = async (req, res, next) => {
  try {
    const userClient = getClient(req);
    const candidateData = await getCandidateProfileData(req);
    const { jobs: allJobs, indiaCount, remoteIndiaCount, sourcesSummary, lastSyncedAt } = await fetchAvailableJobs(userClient, {
      includeExternal: true
    });

    if (!candidateData.hasResumeAnalysis) {
      return res.json({
        success: true,
        hasResumeAnalysis: false,
        totalCount: allJobs.length,
        indiaCount,
        remoteIndiaCount,
        count: 0,
        sourcesSummary,
        lastSyncedAt,
        recommendations: []
      });
    }

    const profileId = candidateData.profile?.id || null;
    const savedSet = await getSavedJobIds(req, profileId);
    const appliedSet = await getAppliedJobIds(req, profileId);

    const filteredJobs = applyJobFilters(allJobs, req.query);
    const processedJobs = filteredJobs.map((job) =>
      formatJobOutput(job, {
        candidateData,
        savedSet,
        appliedSet,
        includeMatch: true
      })
    );

    const candExpYears = jobMatchingService.extractCandidateExperienceYears(candidateData);
    const prioritizeFresher = candExpYears <= 1.5;

    const sortedRecommendations = processedJobs.sort((a, b) => {
      const scoreDiff = (b.matchPercentage ?? 0) - (a.matchPercentage ?? 0);
      if (Math.abs(scoreDiff) > 2) return scoreDiff;
      if (Boolean(a.isIndia) !== Boolean(b.isIndia)) {
        return a.isIndia ? -1 : 1;
      }
      if (prioritizeFresher && a.fresherFriendly !== b.fresherFriendly) {
        return a.fresherFriendly ? -1 : 1;
      }
      return scoreDiff;
    });

    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 25));

    res.json({
      success: true,
      hasResumeAnalysis: true,
      totalCount: allJobs.length,
      indiaCount,
      remoteIndiaCount,
      count: sortedRecommendations.length,
      sourcesSummary,
      lastSyncedAt,
      recommendations: sortedRecommendations.slice(0, limit)
    });
  } catch (err) {
    next(err);
  }
};

exports.getJobById = async (req, res, next) => {
  try {
    const jobId = req.params.jobId || req.params.id;
    const userClient = getClient(req);
    const { jobs: allJobs } = await fetchAvailableJobs(userClient, { includeExternal: true });
    const job = allJobs.find((j) => String(j.id) === String(jobId));

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job posting not found.' });
    }

    const candidateData = await getCandidateProfileData(req);
    const profileId = candidateData.profile?.id || null;
    const savedSet = await getSavedJobIds(req, profileId);
    const appliedSet = await getAppliedJobIds(req, profileId);

    res.json({
      success: true,
      hasResumeAnalysis: candidateData.hasResumeAnalysis,
      job: formatJobOutput(job, {
        candidateData,
        savedSet,
        appliedSet,
        includeMatch: candidateData.hasResumeAnalysis
      })
    });
  } catch (err) {
    next(err);
  }
};

exports.calculateJobMatch = async (req, res, next) => {
  try {
    const jobId = req.params.jobId || req.params.id;
    const userClient = getClient(req);
    const { jobs: allJobs } = await fetchAvailableJobs(userClient, { includeExternal: true });
    const job = allJobs.find((j) => String(j.id) === String(jobId));

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job posting not found.' });
    }

    const candidateData = await getCandidateProfileData(req);
    if (!candidateData.hasResumeAnalysis) {
      return res.status(400).json({
        success: false,
        message: 'Analyze a resume first to calculate personalized job match scores.'
      });
    }

    const match = jobMatchingService.calculateMatch(candidateData, job);

    res.json({
      success: true,
      match: {
        job_id: job.id,
        match_score: match.match_score,
        matched_skills: match.matched_skills,
        missing_skills: match.missing_skills,
        match_reason: match.match_reason,
        why_it_matches: match.why_it_matches,
        fresher_friendly: match.fresher_friendly
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.getJobMatch = async (req, res, next) => {
  return exports.calculateJobMatch(req, res, next);
};

exports.saveJob = async (req, res, next) => {
  try {
    let jobId = req.params.jobId || req.params.id;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const userClient = getClient(req);

    // If user tries to save an unsynced external job, persist it into Supabase if backend has service role
    if (!UUID_REGEX.test(String(jobId))) {
      const { jobs: allJobs } = await fetchAvailableJobs(userClient, { includeExternal: true });
      const extJob = allJobs.find((j) => String(j.id) === String(jobId));
      if (!extJob) {
        return res.status(404).json({ success: false, message: 'Job listing not found.' });
      }

      if (!hasRealServiceRoleKey()) {
        return res.status(400).json({
          success: false,
          code: 'EXTERNAL_JOB_NOT_SYNCED',
          message: 'This external listing must be synced into the database by an admin before bookmarking. You can still apply directly via its official link.'
        });
      }

      const rowPayload = jobAggregatorService.buildDatabaseInsertRow(extJob, new Date().toISOString());
      const { data: inserted, error: insertErr } = await supabase
        .from('jobs')
        .insert([rowPayload])
        .select('id')
        .single();

      if (insertErr || !inserted?.id) {
        return res.status(400).json({
          success: false,
          message: insertErr?.message || 'Unable to sync external job for saving.'
        });
      }
      jobId = inserted.id;
    }

    const { data: profile } = await userClient
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    const profileId = profile?.id || null;

    const savedSet = await getSavedJobIds(req, profileId);
    if (savedSet.has(String(jobId))) {
      return res.json({ success: true, message: 'Job already saved.', isSaved: true, savedJobId: jobId });
    }

    const payload = {
      user_id: userId,
      job_id: jobId
    };
    if (profileId) {
      payload.profile_id = profileId;
    }

    const { error } = await userClient
      .from('saved_jobs')
      .insert([payload]);

    if (error) {
      if (error.code === '23505') {
        return res.json({ success: true, message: 'Job already saved.', isSaved: true, savedJobId: jobId });
      }
      console.error('Error saving job:', error);
      return res.status(500).json({ success: false, message: error.message || 'Failed to save job.' });
    }

    res.json({ success: true, message: 'Job saved successfully.', isSaved: true, savedJobId: jobId });
  } catch (err) {
    next(err);
  }
};

exports.unsaveJob = async (req, res, next) => {
  try {
    const jobId = req.params.jobId || req.params.id;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (!UUID_REGEX.test(String(jobId))) {
      return res.status(400).json({ success: false, message: 'Invalid saved job ID.' });
    }

    const userClient = getClient(req);
    const { data: profile } = await userClient
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    const profileId = profile?.id || null;

    let deleteQuery = userClient
      .from('saved_jobs')
      .delete()
      .eq('job_id', jobId);

    if (profileId) {
      deleteQuery = deleteQuery.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      deleteQuery = deleteQuery.eq('user_id', userId);
    }

    const { error } = await deleteQuery;

    if (error) {
      console.error('Error unsaving job:', error);
      return res.status(500).json({ success: false, message: error.message || 'Failed to remove saved job.' });
    }

    res.json({ success: true, message: 'Job removed from saved list.', isSaved: false });
  } catch (err) {
    next(err);
  }
};

exports.getSavedJobs = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const userClient = getClient(req);
    const candidateData = await getCandidateProfileData(req);
    const profileId = candidateData.profile?.id || null;
    const savedSet = await getSavedJobIds(req, profileId);
    const appliedSet = await getAppliedJobIds(req, profileId);

    const { jobs: allJobs } = await fetchAvailableJobs(userClient, { includeExternal: false });
    const savedOnly = allJobs.filter((j) => savedSet.has(String(j.id)));
    const filteredSaved = applyJobFilters(savedOnly, req.query);
    const savedJobs = filteredSaved.map((job) => ({
      ...formatJobOutput(job, {
        candidateData,
        savedSet,
        appliedSet,
        includeMatch: candidateData.hasResumeAnalysis
      }),
      isSaved: true
    }));

    res.json({
      success: true,
      hasResumeAnalysis: candidateData.hasResumeAnalysis,
      totalCount: savedOnly.length,
      count: savedJobs.length,
      jobs: savedJobs
    });
  } catch (err) {
    next(err);
  }
};
