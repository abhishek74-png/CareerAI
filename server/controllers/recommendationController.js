const { createUserClient } = require('../config/supabaseUserClient');
const { supabase } = require('../config/supabase');
const aiService = require('../services/aiService');
const matchingEngine = require('../services/matchingEngine');
const jobMatchingService = require('../services/jobMatchingService');
const jobAggregatorService = require('../services/jobAggregatorService');
const careerMatchService = require('../services/careerMatchService');

function getSupabaseForUser(req) {
  return req.accessToken ? createUserClient(req.accessToken) : supabase;
}

async function getProfileId(supabaseClient, userId) {
  if (!userId) return null;
  try {
    const { data: profile } = await supabaseClient.from('profiles').select('id').eq('user_id', userId).maybeSingle();
    return profile?.id || userId;
  } catch (e) {
    return userId;
  }
}

async function getCandidateContext(supabaseClient, userId) {
  if (!userId) {
    return {
      profile: {},
      skills: [],
      user_skills: [],
      resume_analysis: {},
      hasResumeAnalysis: false,
      experience_level: 'Fresh Graduate',
      preferred_roles: [],
      preferred_locations: [],
      education: [],
      projects: [],
      experience: [],
      jobs: []
    };
  }

  try {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    const profileId = profile?.id;

    const [skillsRes, analysisRes, eduRes, projRes, expRes, jobsRes] = await Promise.allSettled([
      profileId ? supabaseClient.from('user_skills').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      supabaseClient.from('resume_analysis').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      profileId ? supabaseClient.from('education').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('projects').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('experience').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      supabaseClient.from('jobs').select('*').eq('is_active', true)
    ]);

    const userSkills = skillsRes.status === 'fulfilled' && skillsRes.value?.data ? skillsRes.value.data : [];
    const resumeAnalysis = analysisRes.status === 'fulfilled' && analysisRes.value?.data ? analysisRes.value.data : null;
    const educationRows = eduRes.status === 'fulfilled' && eduRes.value?.data ? eduRes.value.data : [];
    const projectRows = projRes.status === 'fulfilled' && projRes.value?.data ? projRes.value.data : [];
    const experienceRows = expRes.status === 'fulfilled' && expRes.value?.data ? expRes.value.data : [];
    const jobs = jobsRes.status === 'fulfilled' && jobsRes.value?.data ? jobsRes.value.data : [];

    const hasResumeAnalysis = Boolean(
      resumeAnalysis &&
      (resumeAnalysis.id || resumeAnalysis.overall_score !== undefined)
    );

    const profileSkills = Array.isArray(profile?.preferred_technologies)
      ? profile.preferred_technologies
      : (Array.isArray(profile?.skills) ? profile.skills : []);
    const userSkillsList = userSkills.map(s => s.skill_name || s.name).filter(Boolean);
    const resumeTechSkills = Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : [];
    const resumeLegacySkills = Array.isArray(resumeAnalysis?.skills) ? resumeAnalysis.skills : [];
    const combinedSkills = [...new Set([...profileSkills, ...userSkillsList, ...resumeTechSkills, ...resumeLegacySkills].filter(Boolean))];

    const resumeProjects = Array.isArray(resumeAnalysis?.projects_list)
      ? resumeAnalysis.projects_list
      : (Array.isArray(resumeAnalysis?.projects) ? resumeAnalysis.projects : []);
    const resumeEducation = Array.isArray(resumeAnalysis?.education_list)
      ? resumeAnalysis.education_list
      : (Array.isArray(resumeAnalysis?.education) ? resumeAnalysis.education : []);
    const resumeExperience = Array.isArray(resumeAnalysis?.experience_timeline)
      ? resumeAnalysis.experience_timeline
      : (Array.isArray(resumeAnalysis?.experience) ? resumeAnalysis.experience : []);

    return {
      profile: profile || {},
      skills: combinedSkills,
      user_skills: userSkills,
      resume_analysis: resumeAnalysis || {},
      hasResumeAnalysis,
      experience_level: profile?.experience_level || 'Fresh Graduate',
      preferred_roles: Array.isArray(profile?.preferred_roles) ? profile.preferred_roles : [],
      preferred_locations: Array.isArray(profile?.preferred_locations) ? profile.preferred_locations : [],
      education: educationRows.length > 0 ? educationRows : resumeEducation,
      projects: projectRows.length > 0 ? projectRows : resumeProjects,
      experience: experienceRows.length > 0 ? experienceRows : resumeExperience,
      jobs
    };
  } catch (err) {
    console.warn('Notice assembling candidate context:', err);
    return {
      profile: {},
      skills: [],
      user_skills: [],
      resume_analysis: {},
      hasResumeAnalysis: false,
      education: [],
      projects: [],
      experience: [],
      jobs: []
    };
  }
}

// GET /api/skill-gaps or GET /api/recommendations/skill-gap
exports.getSkillGap = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    let skillGapData = null;

    try {
      let query = supabaseClient.from('skill_gaps').select('*').order('created_at', { ascending: false });
      if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const record = data[0];
        skillGapData = {
          targetRole: record.target_role,
          gapPercentage: record.gap_percentage,
          matchingSkills: record.matching_skills || [],
          missingSkills: record.missing_skills || [],
          recommendationSummary: `You match ${100 - record.gap_percentage}% of requirements for ${record.target_role}.`
        };
      }
    } catch (e) {}

    if (!skillGapData) {
      // Auto-analyze skill gap using real candidate context
      const context = await getCandidateContext(supabaseClient, userId);
      const targetRole = context.preferred_roles[0] || 'Full Stack Developer';
      skillGapData = await aiService.analyzeSkillGap(context.skills, targetRole);
    }

    res.json({
      success: true,
      skillGap: skillGapData
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/skill-gaps/analyze or POST /api/recommendations/skill-gap
exports.analyzeSkillGap = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { targetRole = 'Full Stack Developer' } = req.body;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    const context = await getCandidateContext(supabaseClient, userId);

    const generatedGap = await aiService.analyzeSkillGap(context.skills, targetRole);

    const payload = {
      profile_id: profileId || userId,
      target_role: targetRole,
      gap_percentage: generatedGap.gapPercentage || 25,
      matching_skills: generatedGap.matchingSkills || [],
      missing_skills: generatedGap.missingSkills || []
    };

    try {
      // Upsert into skill_gaps table
      const { data: existing } = await supabaseClient
        .from('skill_gaps')
        .select('id')
        .or(`profile_id.eq.${profileId},profile_id.eq.${userId}`)
        .eq('target_role', targetRole)
        .maybeSingle();

      if (existing) {
        await supabaseClient.from('skill_gaps').update(payload).eq('id', existing.id);
      } else {
        await supabaseClient.from('skill_gaps').insert([payload]);
      }
    } catch (e) {}

    res.json({
      success: true,
      message: 'Skill gap analysis generated successfully.',
      skillGap: generatedGap
    });
  } catch (err) {
    next(err);
  }
};

exports.getRecommendedJobs = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const supabaseClient = getSupabaseForUser(req);
    const context = await getCandidateContext(supabaseClient, userId);

    const hasResumeAnalysis = Boolean(
      context.resume_analysis &&
      (context.resume_analysis.id || context.resume_analysis.overall_score !== undefined)
    );

    if (!hasResumeAnalysis) {
      return res.json({
        success: true,
        hasResumeAnalysis: false,
        recommendations: []
      });
    }

    const nowMs = Date.now();
    const dbJobs = (context.jobs || []).filter((j) => {
      if (j.is_active === false || j.is_published === false) return false;
      const st = String(j.status || '').toLowerCase().trim();
      if (st && st !== 'published') return false;
      if (!j.expires_at) return true;
      const expMs = new Date(j.expires_at).getTime();
      return Number.isNaN(expMs) || expMs > nowMs;
    });

    let jobsToScore = [...dbJobs];
    try {
      const aggregated = await jobAggregatorService.getAggregatedJobs();
      const dbComposite = new Set(
        dbJobs.map((j) =>
          [
            jobAggregatorService.normalizeString(j.company || j.company_name),
            jobAggregatorService.normalizeString(j.title),
            jobAggregatorService.normalizeString(j.location),
            jobAggregatorService.normalizeString(j.application_url || '')
          ].join('::')
        )
      );
      const externalUnique = (aggregated.jobs || []).filter((j) => {
        const key = [
          jobAggregatorService.normalizeString(j.company),
          jobAggregatorService.normalizeString(j.title),
          jobAggregatorService.normalizeString(j.location),
          jobAggregatorService.normalizeString(j.application_url || '')
        ].join('::');
        return !dbComposite.has(key);
      });
      jobsToScore = [...dbJobs, ...externalUnique];
    } catch (aggErr) {
      console.warn('Recommendation aggregator notice:', aggErr.message);
    }

    const candidateData = {
      ...context.profile,
      profile: context.profile,
      skills: context.skills,
      resume_analysis: context.resume_analysis,
      projects: context.profile?.projects || context.resume_analysis?.projects || [],
      education: context.profile?.education || context.resume_analysis?.education || []
    };

    const scoredJobs = jobsToScore.map((job) => {
      const match = jobMatchingService.calculateMatch(candidateData, job);
      return {
        ...job,
        source: job.source || 'CareerAI Direct',
        isImported: Boolean(job.external_id || (job.source && job.source !== 'CareerAI Direct' && job.source !== 'Manual')),
        matchPercentage: match.match_score,
        matchedSkills: match.matched_skills,
        missingSkills: match.missing_skills,
        whyItMatches: match.why_it_matches || [match.match_reason],
        fresherFriendly: Boolean(match.fresher_friendly)
      };
    });

    scoredJobs.sort((a, b) => b.matchPercentage - a.matchPercentage);
    const topMatches = scoredJobs.slice(0, 6);

    res.json({
      success: true,
      hasResumeAnalysis: true,
      recommendations: topMatches
    });
  } catch (err) {
    next(err);
  }
};

exports.getRecommendedCareers = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const context = await getCandidateContext(supabaseClient, userId);

    if (!context.hasResumeAnalysis) {
      return res.json({
        success: true,
        hasResumeAnalysis: false,
        careerRoles: [],
        candidateSummary: null,
        message: 'Upload and analyze your resume first to unlock personalized career role matching and preparation timelines.'
      });
    }

    const { data: dbCareerRoles, error: rolesError } = await supabaseClient
      .from('career_roles')
      .select('*');

    if (rolesError) {
      console.error('Error reading career_roles:', rolesError.message);
    }

    const hasDbRoles = !rolesError && Array.isArray(dbCareerRoles) && dbCareerRoles.length > 0;
    const careerRoles = hasDbRoles ? dbCareerRoles : careerMatchService.CANONICAL_CAREER_ROLES;
    const trackSource = hasDbRoles ? 'database' : 'catalog';

    const { evaluatedRoles, candidateSummary } = careerMatchService.evaluateCareerRoles(context, careerRoles);

    res.json({
      success: true,
      hasResumeAnalysis: true,
      trackSource,
      candidateSummary,
      careerRoles: evaluatedRoles
    });
  } catch (err) {
    next(err);
  }
};

