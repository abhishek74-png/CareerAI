const crypto = require('crypto');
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

function resolveJobLifecycle(body = {}, isUpdate = false) {
  const rawStatus = String(body.status || body.action || '').trim().toLowerCase();
  if (rawStatus === 'published' || rawStatus === 'publish') {
    return { status: 'published', is_published: true, is_active: true };
  }
  if (rawStatus === 'draft') {
    return { status: 'draft', is_published: false, is_active: false };
  }
  if (rawStatus === 'unpublished' || rawStatus === 'unpublish') {
    return { status: 'unpublished', is_published: false, is_active: false };
  }
  if (rawStatus === 'closed' || rawStatus === 'close') {
    return { status: 'closed', is_published: true, is_active: false };
  }

  const hasPublishedFlag = typeof body.is_published === 'boolean';
  const hasActiveFlag = typeof body.is_active === 'boolean';
  const is_published = hasPublishedFlag ? body.is_published : (hasActiveFlag ? body.is_active : true);
  // Draft/unpublished jobs must never stay is_active=true so RLS and fallbacks hide them reliably
  const is_active = !is_published ? false : (hasActiveFlag ? body.is_active : true);
  const status = !is_published ? (isUpdate ? 'unpublished' : 'draft') : (is_active ? 'published' : 'closed');

  return { status, is_published, is_active };
}

function normalizeAdminJobRow(job, appCount = undefined) {
  if (!job) return job;
  const rawStatus = job.status ? String(job.status).toLowerCase().trim() : '';
  let status = rawStatus;
  if (!['draft', 'published', 'unpublished', 'closed'].includes(status)) {
    if (job.is_published === false) status = 'unpublished';
    else if (job.is_active === false) status = 'closed';
    else status = 'published';
  }
  const is_published = status === 'published' || status === 'closed'
    ? (job.is_published !== undefined ? Boolean(job.is_published) : true)
    : false;
  const is_active = status === 'published' && job.is_active !== false;

  return {
    ...job,
    status,
    is_published,
    is_active,
    ...(typeof appCount === 'number' ? { applications_count: appCount } : {})
  };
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
  const category = String(body.category || 'Engineering').trim() || 'Engineering';
  const experience_required = String(body.experience_required || body.experience_level || '0-2 years').trim();
  const salary_range = String(body.salary_range || '').trim() || null;
  const education_required = String(body.education_required || '').trim() || null;
  const responsibilities = String(body.responsibilities || '').trim() || null;
  const company_logo = String(body.company_logo || '').trim() || null;
  const application_url = normalizeOptionalUrl(body.application_url);

  const posted_at = parseOptionalDate(body.posted_at, 'posted') || (isUpdate ? undefined : new Date().toISOString());
  const expires_at = parseOptionalDate(body.expires_at, 'expiry');

  if (posted_at && expires_at && new Date(expires_at).getTime() <= new Date(posted_at).getTime()) {
    throw new Error('Expiry date must be later than the posted date.');
  }

  const lifecycle = resolveJobLifecycle(body, isUpdate);
  const nowIso = new Date().toISOString();

  const basePayload = {
    title,
    company,
    company_logo,
    location,
    work_mode,
    employment_type,
    experience_required,
    salary_range,
    description,
    required_skills,
    preferred_skills,
    education_required,
    application_url,
    is_active: lifecycle.is_active
  };

  const fullPayload = {
    ...basePayload,
    category,
    responsibilities,
    status: lifecycle.status,
    is_published: lifecycle.is_published,
    source: String(body.source || 'CareerAI Direct').trim() || 'CareerAI Direct',
    last_synced_at: nowIso,
    updated_at: nowIso,
    ...(posted_at ? { posted_at } : {}),
    expires_at,
    ...(!isUpdate && userId ? { created_by: userId } : {})
  };

  return { fullPayload, basePayload, lifecycle };
}

async function executeJobMutationWithColumnFallback(runMutation, payload) {
  let current = { ...payload };
  let lastResult = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    lastResult = await runMutation(current);
    const err = lastResult?.error;
    if (!err) return lastResult;

    const msg = String(err.message || '');
    const code = String(err.code || '');
    const isSchemaErr = code === '42703' || code === 'PGRST204' || msg.toLowerCase().includes('column');
    if (!isSchemaErr) return lastResult;

    const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
    const pgMatch = msg.match(/column "([^"]+)"(?: of relation "[^"]+")? does not exist/i);
    const missingCol = pgrstMatch?.[1] || pgMatch?.[1] || null;

    if (missingCol && Object.prototype.hasOwnProperty.call(current, missingCol)) {
      delete current[missingCol];
      continue;
    }
    break;
  }

  return lastResult;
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

    const [profilesRes, analysesRes, jobsRes, applicationsRes, interviewsRes, scheduledInterviewsRes] = await Promise.allSettled([
      adminClient.from('profiles').select('id, role, is_active'),
      adminClient.from('resume_analysis').select('recommended_roles', { count: 'exact' }),
      adminClient.from('jobs').select('id, title, company, location, category, work_mode, is_active, is_published, expires_at, required_skills'),
      adminClient.from('applications').select('id, status, job_id, job_title, company, full_name, email, applied_at, applied_date, created_at').order('created_at', { ascending: false }),
      adminClient.from('interview_sessions').select('*', { count: 'exact', head: true }),
      adminClient.from('interviews').select('id, status, interview_date')
    ]);

    let profilesList = profilesRes.status === 'fulfilled' && Array.isArray(profilesRes.value?.data)
      ? profilesRes.value.data
      : [];

    if (profilesRes.status === 'fulfilled' && profilesRes.value?.error && /is_active|column/i.test(profilesRes.value.error.message)) {
      const retryProf = await adminClient.from('profiles').select('id, role');
      if (Array.isArray(retryProf.data)) profilesList = retryProf.data;
    }

    const candidatesCount = profilesList.filter((p) => (p.role || 'candidate') !== 'admin').length;
    const adminsCount = profilesList.filter((p) => p.role === 'admin').length;
    const suspendedCount = profilesList.filter((p) => p.is_active === false).length;

    let jobsList = jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value?.data) ? jobsRes.value.data : [];
    if (jobsRes.status === 'fulfilled' && jobsRes.value?.error && /category|is_published|column/i.test(jobsRes.value.error.message)) {
      const retryJobs = await adminClient.from('jobs').select('id, title, company, location, work_mode, is_active, expires_at, required_skills');
      if (Array.isArray(retryJobs.data)) jobsList = retryJobs.data;
    }

    const nowMs = Date.now();
    const activeJobsCount = jobsList.filter(
      (j) => j.is_active !== false && j.is_published !== false && (!j.expires_at || new Date(j.expires_at).getTime() > nowMs)
    ).length;

    const skillCounts = new Map();
    const categoryCounts = new Map();
    const locationCounts = new Map();
    jobsList.forEach((job) => {
      if (Array.isArray(job.required_skills)) {
        job.required_skills.forEach((skill) => {
          const clean = String(skill || '').trim();
          if (clean) skillCounts.set(clean, (skillCounts.get(clean) || 0) + 1);
        });
      }
      const cat = String(job.category || 'Engineering').trim();
      categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
      const loc = String(job.location || '').trim();
      if (loc) locationCounts.set(loc, (locationCounts.get(loc) || 0) + 1);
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

    // Application Statistics
    const appsList =
      applicationsRes.status === 'fulfilled' && Array.isArray(applicationsRes.value?.data)
        ? applicationsRes.value.data
        : [];
    const statusMap = new Map();
    const appliedRoleMap = new Map();
    appsList.forEach((app) => {
      const st = String(app.status || 'Applied').trim();
      statusMap.set(st, (statusMap.get(st) || 0) + 1);
      if (app.job_title) {
        const key = `${app.job_title}${app.company ? ` @ ${app.company}` : ''}`;
        appliedRoleMap.set(key, (appliedRoleMap.get(key) || 0) + 1);
      }
    });

    const applicationStats = {
      total: appsList.length,
      byStatus: [...statusMap.entries()].map(([status, count]) => ({ status, count })),
      topAppliedJobs: [...appliedRoleMap.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([label, count]) => ({ label, count }))
    };

    const scheduledList =
      scheduledInterviewsRes.status === 'fulfilled' && Array.isArray(scheduledInterviewsRes.value?.data)
        ? scheduledInterviewsRes.value.data
        : [];
    const todayStr = new Date().toISOString().slice(0, 10);
    const upcomingInterviewsCount = scheduledList.filter(
      (i) => ['Scheduled', 'Rescheduled', 'Reschedule Requested'].includes(i.status) && (!i.interview_date || String(i.interview_date) >= todayStr)
    ).length;
    const pendingApplicationsCount = appsList.filter((a) =>
      ['Applied', 'Under Review', 'AI Evaluated', 'Screening'].includes(a.status)
    ).length;
    const shortlistedCandidatesCount = appsList.filter((a) => a.status === 'Shortlisted').length;
    const recentApplications = appsList.slice(0, 6);

    const analytics = {
      totalUsers: candidatesCount || profilesList.length,
      totalAccounts: profilesList.length,
      candidatesCount,
      adminsCount,
      suspendedCount,
      resumesAnalyzed: analysesRes.status === 'fulfilled' ? analysesRes.value.count || analysesList.length : 0,
      totalJobs: jobsList.length,
      activeJobs: activeJobsCount,
      inactiveJobs: Math.max(0, jobsList.length - activeJobsCount),
      applicationsSubmitted: appsList.length,
      pendingApplications: pendingApplicationsCount,
      shortlistedCandidates: shortlistedCandidatesCount,
      upcomingInterviews: upcomingInterviewsCount,
      recentApplications,
      interviewsCompleted: interviewsRes.status === 'fulfilled' ? interviewsRes.value.count || 0 : 0,
      topDemandedSkills,
      mostRecommendedRoles,
      applicationStats,
      jobCategories: [...categoryCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
      topLocations: [...locationCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count }))
    };

    res.json({ success: true, analytics });
  } catch (err) {
    next(err);
  }
};

exports.getUsers = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { role, search } = req.query;

    const [profilesRes, resumesRes, appsRes] = await Promise.allSettled([
      adminClient.from('profiles').select('*').order('created_at', { ascending: false }).limit(200),
      adminClient.from('resumes').select('id, user_id, profile_id'),
      adminClient.from('applications').select('id, user_id, profile_id, status')
    ]);

    if (profilesRes.status === 'rejected' || profilesRes.value?.error) {
      throw profilesRes.reason || profilesRes.value.error;
    }

    const resumesList = resumesRes.status === 'fulfilled' && Array.isArray(resumesRes.value?.data) ? resumesRes.value.data : [];
    const appsList = appsRes.status === 'fulfilled' && Array.isArray(appsRes.value?.data) ? appsRes.value.data : [];

    let users = (profilesRes.value.data || []).map((u) => {
      const resumesCount = resumesList.filter((r) => r.user_id === u.user_id || r.profile_id === u.id).length;
      const applicationsCount = appsList.filter((a) => a.user_id === u.user_id || a.profile_id === u.id).length;
      return {
        ...u,
        role: u.role || 'candidate',
        is_active: u.is_active !== false,
        resumesCount,
        applicationsCount
      };
    });

    if (role && role !== 'all') {
      users = users.filter((u) => (u.role || 'candidate').toLowerCase() === String(role).toLowerCase());
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      users = users.filter(
        (u) =>
          (u.full_name && u.full_name.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          (u.location && u.location.toLowerCase().includes(q))
      );
    }

    res.json({ success: true, count: users.length, users });
  } catch (err) {
    next(err);
  }
};

exports.toggleCandidateStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    if (typeof is_active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'is_active boolean flag is required.' });
    }

    const adminClient = getAdminClient(req);
    const { data: target, error: findErr } = await adminClient
      .from('profiles')
      .select('id, user_id, role, full_name')
      .eq('id', id)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!target) {
      return res.status(404).json({ success: false, message: 'User profile not found.' });
    }
    if (target.user_id === req.user.id || target.role === 'admin') {
      return res.status(400).json({ success: false, message: 'Administrator accounts cannot be suspended from this panel.' });
    }

    const { data, error } = await adminClient
      .from('profiles')
      .update({ is_active, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      if (/is_active|column/i.test(error.message)) {
        return res.status(400).json({
          success: false,
          message: 'Please run Migration 17 (17_role_separation_and_admin_rls.sql) to enable candidate account activation toggling.'
        });
      }
      return res.status(400).json({ success: false, message: error.message || 'Failed to update candidate status.' });
    }

    res.json({
      success: true,
      message: is_active ? 'Candidate account activated.' : 'Candidate account suspended.',
      user: data
    });
  } catch (err) {
    next(err);
  }
};

exports.getPlatformContent = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const [rolesRes, skillsRes, jobsRes] = await Promise.allSettled([
      adminClient.from('career_roles').select('*').order('title', { ascending: true }),
      adminClient.from('skills').select('*').order('name', { ascending: true }),
      adminClient.from('jobs').select('id, category, location, work_mode, is_active')
    ]);

    const careerRoles = rolesRes.status === 'fulfilled' && Array.isArray(rolesRes.value?.data) ? rolesRes.value.data : [];
    const skills = skillsRes.status === 'fulfilled' && Array.isArray(skillsRes.value?.data) ? skillsRes.value.data : [];

    let jobsList = jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value?.data) ? jobsRes.value.data : [];
    if (jobsRes.status === 'fulfilled' && jobsRes.value?.error && /category|column/i.test(jobsRes.value.error.message)) {
      const retryJobs = await adminClient.from('jobs').select('id, location, work_mode, is_active');
      if (Array.isArray(retryJobs.data)) jobsList = retryJobs.data;
    }

    const catCounts = new Map();
    const locCounts = new Map();
    jobsList.forEach((j) => {
      const cat = String(j.category || 'Engineering').trim();
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
      const loc = String(j.location || '').trim();
      if (loc) locCounts.set(loc, (locCounts.get(loc) || 0) + 1);
    });

    res.json({
      success: true,
      careerRoles,
      skills,
      jobCategories: [...catCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
      jobLocations: [...locCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }))
    });
  } catch (err) {
    next(err);
  }
};

exports.createCareerRole = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { title, category, description, avg_salary, growth_rate, required_skills, recommended_projects } = req.body || {};
    if (!title || !category) {
      return res.status(400).json({ success: false, message: 'Role title and category are required.' });
    }
    const reqSkills = normalizeSkillsList(required_skills);
    if (reqSkills.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one required skill is needed.' });
    }
    const recProjects = Array.isArray(recommended_projects)
      ? recommended_projects.map((p) => String(p || '').trim()).filter(Boolean)
      : String(recommended_projects || '').split('\n').map((p) => p.trim()).filter(Boolean);

    const { data, error } = await adminClient
      .from('career_roles')
      .insert([{
        title: String(title).trim(),
        category: String(category).trim(),
        description: String(description || '').trim() || null,
        avg_salary: String(avg_salary || '').trim() || null,
        growth_rate: String(growth_rate || '').trim() || null,
        required_skills: reqSkills,
        recommended_projects: recProjects
      }])
      .select()
      .single();

    if (error) {
      return res.status(error.code === '23505' ? 409 : 400).json({ success: false, message: error.message });
    }
    res.status(201).json({ success: true, message: 'Career role track created.', careerRole: data });
  } catch (err) {
    next(err);
  }
};

exports.updateCareerRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);
    const { title, category, description, avg_salary, growth_rate, required_skills, recommended_projects } = req.body || {};
    if (!title || !category) {
      return res.status(400).json({ success: false, message: 'Role title and category are required.' });
    }
    const reqSkills = normalizeSkillsList(required_skills);
    const recProjects = Array.isArray(recommended_projects)
      ? recommended_projects.map((p) => String(p || '').trim()).filter(Boolean)
      : String(recommended_projects || '').split('\n').map((p) => p.trim()).filter(Boolean);

    const { data, error } = await adminClient
      .from('career_roles')
      .update({
        title: String(title).trim(),
        category: String(category).trim(),
        description: String(description || '').trim() || null,
        avg_salary: String(avg_salary || '').trim() || null,
        growth_rate: String(growth_rate || '').trim() || null,
        required_skills: reqSkills,
        recommended_projects: recProjects
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.json({ success: true, message: 'Career role track updated.', careerRole: data });
  } catch (err) {
    next(err);
  }
};

exports.deleteCareerRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);
    const { error } = await adminClient.from('career_roles').delete().eq('id', id);
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.json({ success: true, message: 'Career role track deleted.' });
  } catch (err) {
    next(err);
  }
};

exports.createSkill = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { name, category = 'Technical', demand_level = 'High' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Skill name is required.' });
    }
    const { data, error } = await adminClient
      .from('skills')
      .insert([{
        name: String(name).trim(),
        category: String(category).trim() || 'Technical',
        demand_level: String(demand_level).trim() || 'High'
      }])
      .select()
      .single();

    if (error) {
      return res.status(error.code === '23505' ? 409 : 400).json({ success: false, message: error.message });
    }
    res.status(201).json({ success: true, message: 'Skill added to catalog.', skill: data });
  } catch (err) {
    next(err);
  }
};

exports.deleteSkill = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);
    const { error } = await adminClient.from('skills').delete().eq('id', id);
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.json({ success: true, message: 'Skill deleted from catalog.' });
  } catch (err) {
    next(err);
  }
};

exports.renameJobTaxonomy = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { type, fromValue, toValue } = req.body || {};
    if (!['category', 'location'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Taxonomy type must be "category" or "location".' });
    }
    const fromTrim = String(fromValue || '').trim();
    const toTrim = String(toValue || '').trim();
    if (!fromTrim || !toTrim) {
      return res.status(400).json({ success: false, message: 'Both current value and new value are required.' });
    }

    const updatePayload = { [type]: toTrim, updated_at: new Date().toISOString() };
    const { data, error } = await adminClient
      .from('jobs')
      .update(updatePayload)
      .ilike(type, fromTrim)
      .select('id');

    if (error) {
      if (type === 'category' && /category|column/i.test(error.message)) {
        return res.status(400).json({
          success: false,
          message: 'Please run Migration 17 (17_role_separation_and_admin_rls.sql) to store job categories.'
        });
      }
      return res.status(400).json({ success: false, message: error.message });
    }

    res.json({
      success: true,
      message: `Updated ${data?.length || 0} job listing(s) from "${fromTrim}" to "${toTrim}".`,
      updatedCount: data?.length || 0
    });
  } catch (err) {
    next(err);
  }
};

exports.getAdminJobs = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const [jobsRes, appsRes] = await Promise.all([
      adminClient.from('jobs').select('*').order('created_at', { ascending: false }),
      adminClient.from('applications').select('id, job_id')
    ]);

    if (jobsRes.error) throw jobsRes.error;

    const appCountMap = new Map();
    if (!appsRes.error && Array.isArray(appsRes.data)) {
      appsRes.data.forEach((a) => {
        if (a.job_id) {
          appCountMap.set(a.job_id, (appCountMap.get(a.job_id) || 0) + 1);
        }
      });
    }

    const jobs = (jobsRes.data || [])
      .map((j) => normalizeAdminJobRow(j, appCountMap.get(j.id) || 0))
      .sort((a, b) => {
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

    let { data, error } = await executeJobMutationWithColumnFallback(
      (payload) => adminClient.from('jobs').insert([payload]).select().single(),
      payloads.fullPayload
    );

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'Duplicate job detected: a listing with the same company, title, location, and application URL already exists.'
        });
      }
      return res.status(400).json({ success: false, message: error.message || 'Failed to create job.' });
    }

    const normalizedJob = normalizeAdminJobRow({
      ...data,
      status: data?.status || payloads.lifecycle.status,
      is_published: data?.is_published !== undefined ? data.is_published : payloads.lifecycle.is_published
    }, 0);

    res.status(201).json({
      success: true,
      message: payloads.lifecycle.status === 'published'
        ? 'Job posting published and visible to candidates.'
        : 'Job posting saved as draft (hidden from candidates).',
      job: normalizedJob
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

    let { data, error } = await executeJobMutationWithColumnFallback(
      (payload) => adminClient.from('jobs').update(payload).eq('id', id).select().single(),
      payloads.fullPayload
    );

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'Duplicate job detected: another listing with the same company, title, location, and application URL already exists.'
        });
      }
      return res.status(400).json({ success: false, message: error.message || 'Job posting not found or failed to update.' });
    }

    const normalizedJob = normalizeAdminJobRow({
      ...data,
      status: data?.status || payloads.lifecycle.status,
      is_published: data?.is_published !== undefined ? data.is_published : payloads.lifecycle.is_published
    });

    res.json({
      success: true,
      message: 'Job posting updated successfully.',
      job: normalizedJob
    });
  } catch (err) {
    next(err);
  }
};

exports.toggleJobStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, is_active, is_published } = req.body || {};
    if (!status && typeof is_active !== 'boolean' && typeof is_published !== 'boolean') {
      return res.status(400).json({ success: false, message: 'status, is_active, or is_published is required.' });
    }

    const lifecycle = resolveJobLifecycle({ status, is_active, is_published }, true);
    const adminClient = getAdminClient(req);
    const nowIso = new Date().toISOString();
    const fullUpdate = {
      status: lifecycle.status,
      is_published: lifecycle.is_published,
      is_active: lifecycle.is_active,
      last_synced_at: nowIso,
      updated_at: nowIso
    };

    let { data, error } = await executeJobMutationWithColumnFallback(
      (payload) => adminClient.from('jobs').update(payload).eq('id', id).select().single(),
      fullUpdate
    );

    if (error || !data) {
      return res.status(400).json({ success: false, message: error?.message || 'Failed to update job status.' });
    }

    const normalizedJob = normalizeAdminJobRow({
      ...data,
      status: data?.status || lifecycle.status,
      is_published: data?.is_published !== undefined ? data.is_published : lifecycle.is_published
    });

    const msgMap = {
      published: 'Job listing published & now visible in Candidate Job Discovery.',
      draft: 'Job listing saved as draft (hidden from candidates).',
      unpublished: 'Job listing unpublished & removed from Candidate Job Discovery.',
      closed: 'Job listing closed & removed from active Candidate Job Discovery.'
    };

    res.json({
      success: true,
      message: msgMap[lifecycle.status] || 'Job status updated.',
      job: normalizedJob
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

exports.getAdminInvitations = async (req, res, next) => {
  try {
    const adminClient = getAdminClient(req);
    const { data, error } = await adminClient
      .from('admin_invitations')
      .select('id, invited_email, created_by, used_by, used_at, expires_at, is_revoked, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (error.code === '42P01' || String(error.message || '').toLowerCase().includes('does not exist')) {
        return res.json({
          success: true,
          invitations: [],
          migrationRequired: true,
          message: 'Run migration 19_admin_invitations_and_auth_isolation.sql to enable Admin Invitations.'
        });
      }
      throw error;
    }

    res.json({
      success: true,
      invitations: data || []
    });
  } catch (err) {
    next(err);
  }
};

exports.createAdminInvitation = async (req, res, next) => {
  try {
    const invitedEmail = req.body?.invitedEmail ? String(req.body.invitedEmail).trim().toLowerCase() : null;
    const expiresHours = Math.min(720, Math.max(1, Number(req.body?.expiresHours) || 48));

    // Generate cryptographically random single-use invitation code (returned once, only hash stored)
    const rawHex = crypto.randomBytes(8).toString('hex').toUpperCase();
    const generatedCode = `CAI-${rawHex.slice(0, 4)}-${rawHex.slice(4, 8)}-${rawHex.slice(8, 12)}-${rawHex.slice(12, 16)}`;

    const adminClient = getAdminClient(req);
    const { data, error } = await adminClient.rpc('create_admin_invitation', {
      p_code: generatedCode,
      p_invited_email: invitedEmail,
      p_expires_hours: expiresHours
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message || 'Failed to generate administrator invitation.'
      });
    }

    res.status(201).json({
      success: true,
      inviteCode: generatedCode,
      invitation: data
    });
  } catch (err) {
    next(err);
  }
};

exports.revokeAdminInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getAdminClient(req);
    const { error } = await adminClient
      .from('admin_invitations')
      .update({ is_revoked: true })
      .eq('id', id)
      .is('used_at', null);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message || 'Failed to revoke administrator invitation.'
      });
    }

    res.json({
      success: true,
      message: 'Administrator invitation revoked.'
    });
  } catch (err) {
    next(err);
  }
};
