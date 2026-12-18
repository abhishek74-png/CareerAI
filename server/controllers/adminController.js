const { createUserClient } = require('../config/supabaseUserClient');
const { supabase } = require('../config/supabase');
const env = require('../config/env');
const jobAggregatorService = require('../services/jobAggregatorService');

function getAdminClient(req) {
  return createUserClient(req.accessToken);
}

function getSyncClient(req) {
  if (
    env.SUPABASE_SERVICE_ROLE_KEY &&
    !env.SUPABASE_SERVICE_ROLE_KEY.includes('mock') &&
    !env.SUPABASE_SERVICE_ROLE_KEY.includes('your_')
  ) {
    return supabase;
  }
  return createUserClient(req.accessToken);
}

function normalizeSkillsList(value) {
  if (Array.isArray(value)) {
    return [...new Set(value.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  if (typeof value === 'string') {
    return [...new Set(value.split(',').map((s) => s.trim()).filter(Boolean))];
  }
  return [];
}

function normalizeOptionalUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Application URL must start with http:// or https://');
    }
    return parsed.toString();
  } catch (err) {
    throw new Error('Application URL must be a valid http:// or https:// URL.');
  }
}

function parseOptionalDate(val, label) {
  if (val === undefined || val === null || String(val).trim() === '') return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid ${label} date.`);
  }
  return parsed.toISOString();
}

function validateAndBuildJobPayloads(body = {}, userId = null, isUpdate = false) {
  const title = String(body.title || '').trim();
  const company = String(body.company || body.company_name || '').trim();
  const location = String(body.location || '').trim();
  const description = String(body.description || '').trim();
  const required_skills = normalizeSkillsList(body.required_skills);
  const preferred_skills = normalizeSkillsList(body.preferred_skills);

  if (!title) throw new Error('Job title is required.');
  if (!company) throw new Error('Company name is required.');
  if (!location) throw new Error('Location is required.');
  if (!description) throw new Error('Job description is required.');
  if (required_skills.length === 0) throw new Error('At least one required skill must be provided.');

  const work_mode = String(body.work_mode || body.remote || 'Remote').trim();
  const employment_type = String(body.employment_type || body.job_type || 'Full-time').trim();
  const experience_required = String(body.experience_required || body.experience_level || '0-2 years').trim();
  const salary_range = String(body.salary_range || '').trim() || null;
  const education_required = String(body.education_required || '').trim() || null;
  const company_logo = String(body.company_logo || '').trim() || null;
  const application_url = normalizeOptionalUrl(body.application_url);

  const posted_at = parseOptionalDate(body.posted_at, 'posted') || (isUpdate ? undefined : new Date().toISOString());
  const expires_at = parseOptionalDate(body.expires_at, 'expiry');

  if (posted_at && expires_at && new Date(expires_at).getTime() <= new Date(posted_at).getTime()) {
    throw new Error('Expiry date must be later than the posted date.');
  }

  const is_active = body.is_active !== undefined ? Boolean(body.is_active) : true;
  const nowIso = new Date().toISOString();

  const basePayload = {
    title,
    company,
    company_name: company,
    company_logo,
    location,
    work_mode,
    remote: work_mode,
    employment_type,
    job_type: employment_type,
    experience_required,
    experience_level: experience_required,
    salary_range,
    description,
    required_skills,
    preferred_skills,
    education_required,
    application_url,
    is_active,
    updated_at: nowIso
  };

  const fullPayload = {
    ...basePayload,
    ...(posted_at ? { posted_at } : {}),
    expires_at,
    ...(!isUpdate && userId ? { created_by: userId } : {})
  };

  return { fullPayload, basePayload };
}

async function checkDuplicateJob(adminClient, { company, title, location, application_url }, excludeId = null) {
  const normCompany = String(company || '').trim().toLowerCase();
  const normTitle = String(title || '').trim().toLowerCase();
  const normLocation = String(location || '').trim().toLowerCase();
  const normUrl = String(application_url || '').trim().toLowerCase();

  let query = adminClient
    .from('jobs')
    .select('id, company, title, location, application_url')
    .ilike('company', company.trim())
    .ilike('title', title.trim())
    .ilike('location', location.trim());

  if (excludeId) {
    query = query.neq('id', excludeId);
  }

  const { data, error } = await query;
  if (error) throw error;

  const duplicate = (data || []).find((row) => {
    const rCompany = String(row.company || '').trim().toLowerCase();
    const rTitle = String(row.title || '').trim().toLowerCase();
    const rLocation = String(row.location || '').trim().toLowerCase();
    const rUrl = String(row.application_url || '').trim().toLowerCase();
    return (
      rCompany === normCompany &&
      rTitle === normTitle &&
      rLocation === normLocation &&
      rUrl === normUrl
    );
  });

  return duplicate || null;
}

exports.getAnalytics = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);

    const [profilesRes, analysesRes, jobsRes, applicationsRes, interviewsRes] = await Promise.allSettled([
      adminClient.from('profiles').select('*', { count: 'exact', head: true }),
      adminClient.from('resume_analysis').select('recommended_roles', { count: 'exact' }),
      adminClient.from('jobs').select('id, is_active, expires_at, required_skills'),
      adminClient.from('applications').select('*', { count: 'exact', head: true }),
      adminClient.from('interview_sessions').select('*', { count: 'exact', head: true })
    ]);

    const jobsList = jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value?.data) ? jobsRes.value.data : [];
    const nowMs = Date.now();
    const activeJobsCount = jobsList.filter(
      (j) => j.is_active !== false && (!j.expires_at || new Date(j.expires_at).getTime() > nowMs)
    ).length;

    const skillCounts = new Map();
    jobsList.forEach((job) => {
      if (Array.isArray(job.required_skills)) {
        job.required_skills.forEach((skill) => {
          const clean = String(skill || '').trim();
          if (clean) skillCounts.set(clean, (skillCounts.get(clean) || 0) + 1);
        });
      }
    });

    const topDemandedSkills = [...skillCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    const analysesList =
      analysesRes.status === 'fulfilled' && Array.isArray(analysesRes.value?.data)
        ? analysesRes.value.data
        : [];
    const roleCounts = new Map();
    analysesList.forEach((row) => {
      if (Array.isArray(row.recommended_roles)) {
        row.recommended_roles.forEach((role) => {
          const clean = String(role || '').trim();
          if (clean) roleCounts.set(clean, (roleCounts.get(clean) || 0) + 1);
        });
      }
    });
    const totalRoleMentions = [...roleCounts.values()].reduce((acc, n) => acc + n, 0);
    const mostRecommendedRoles = totalRoleMentions > 0
      ? [...roleCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([name, count]) => ({
            name,
            percentage: Math.round((count / totalRoleMentions) * 100)
          }))
      : [];

    const analytics = {
      totalUsers: profilesRes.status === 'fulfilled' ? profilesRes.value.count || 0 : 0,
      resumesAnalyzed: analysesRes.status === 'fulfilled' ? analysesRes.value.count || analysesList.length : 0,
      totalJobs: jobsList.length,
      activeJobs: activeJobsCount,
      applicationsSubmitted: applicationsRes.status === 'fulfilled' ? applicationsRes.value.count || 0 : 0,
      interviewsCompleted: interviewsRes.status === 'fulfilled' ? interviewsRes.value.count || 0 : 0,
      topDemandedSkills,
      mostRecommendedRoles
    };

    res.json({ success: true, analytics });
  } catch (err) {
    next(err);
  }
};

exports.getUsers = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { data, error } = await adminClient.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
    if (error) throw error;

    res.json({ success: true, count: data?.length || 0, users: data || [] });
  } catch (err) {
    next(err);
  }
};

exports.getAdminJobs = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { data, error } = await adminClient
      .from('jobs')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const jobs = (data || []).sort((a, b) => {
      const aTime = new Date(a.posted_at || a.created_at || 0).getTime();
      const bTime = new Date(b.posted_at || b.created_at || 0).getTime();
      return bTime - aTime;
    });

    res.json({ success: true, count: jobs.length, jobs });
  } catch (err) {
    next(err);
  }
};

exports.createJob = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    let payloads;
    try {
      payloads = validateAndBuildJobPayloads(req.body, req.user?.id, false);
    } catch (validationErr) {
      return res.status(400).json({ success: false, message: validationErr.message });
    }

    const duplicate = await checkDuplicateJob(adminClient, payloads.fullPayload);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate job detected: a listing with the same company, title, location, and application URL already exists.'
      });
    }

    let { data, error } = await adminClient.from('jobs').insert([payloads.fullPayload]).select().single();

    if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('column'))) {
      const retry = await adminClient.from('jobs').insert([payloads.basePayload]).select().single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'Duplicate job detected: a listing with the same company, title, location, and application URL already exists.'
        });
      }
      return res.status(400).json({ success: false, message: error.message || 'Failed to create job.' });
    }

    res.status(201).json({
      success: true,
      message: 'Job posting created successfully.',
      job: data
    });
  } catch (err) {
    next(err);
  }
};

exports.updateJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);

    let payloads;
    try {
      payloads = validateAndBuildJobPayloads(req.body, req.user?.id, true);
    } catch (validationErr) {
      return res.status(400).json({ success: false, message: validationErr.message });
    }

    const duplicate = await checkDuplicateJob(adminClient, payloads.fullPayload, id);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate job detected: another listing with the same company, title, location, and application URL already exists.'
      });
    }

    let { data, error } = await adminClient
      .from('jobs')
      .update(payloads.fullPayload)
      .eq('id', id)
      .select()
      .single();

    if (error && (error.code === '42703' || error.code === 'PGRST204' || error.message?.includes('column'))) {
      const retry = await adminClient
        .from('jobs')
        .update(payloads.basePayload)
        .eq('id', id)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'Duplicate job detected: another listing with the same company, title, location, and application URL already exists.'
        });
      }
      return res.status(400).json({ success: false, message: error.message || 'Job posting not found or failed to update.' });
    }

    res.json({
      success: true,
      message: 'Job posting updated successfully.',
      job: data
    });
  } catch (err) {
    next(err);
  }
};

exports.toggleJobStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    if (typeof is_active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'is_active boolean flag is required.' });
    }

    const adminClient = getAdminClient(req);
    const { data, error } = await adminClient
      .from('jobs')
      .update({ is_active, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      return res.status(400).json({ success: false, message: error?.message || 'Failed to update job status.' });
    }

    res.json({
      success: true,
      message: is_active ? 'Job listing activated.' : 'Job listing deactivated.',
      job: data
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteJob = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);

    const { error } = await adminClient.from('jobs').delete().eq('id', id);

    if (error) {
      return res.status(400).json({ success: false, message: error.message || 'Failed to delete job.' });
    }

    res.json({ success: true, message: 'Job posting deleted.' });
  } catch (err) {
    next(err);
  }
};

exports.syncExternalJobs = async (req, res, next) => {
  try {
    const syncClient = getSyncClient(req);
    const result = await jobAggregatorService.syncJobsToSupabase(syncClient, {
      forceRefresh: true,
      maxInsert: 150
    });

    res.json({
      success: true,
      message: `Synced external jobs: ${result.inserted} inserted, ${result.updated} refreshed.`,
      ...result,
      providers: jobAggregatorService.getProviderConfigStatus()
    });
  } catch (err) {
    next(err);
  }
};
