const { supabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSupabaseForUser(req) {
  return req.accessToken ? createUserClient(req.accessToken) : supabase;
}

function isMissingSchemaError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('does not exist')
  );
}

function normalizeSkillsArray(val) {
  if (Array.isArray(val)) {
    return [...new Set(val.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  if (typeof val === 'string') {
    return [...new Set(val.split(',').map((s) => s.trim()).filter(Boolean))];
  }
  return [];
}

function normalizeJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
    return val
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ summary: text }));
  }
  return [];
}

async function getProfileId(supabaseClient, userId) {
  if (!userId) return null;
  try {
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    return profile?.id || null;
  } catch {
    return null;
  }
}

exports.getApplications = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    let query = supabaseClient.from('applications').select('*').order('created_at', { ascending: false });
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }

    let { data, error } = await query;
    if (error && isMissingSchemaError(error) && profileId) {
      const retryApps = await supabaseClient
        .from('applications')
        .select('*')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false });
      data = retryApps.data;
      error = retryApps.error;
    }
    if (error) {
      console.error('Error fetching applications from Supabase:', error.message);
      throw error;
    }

    const apps = data || [];

    // Best-effort enrich with candidate's own AI evaluations, interviews, and reschedule requests
    let evalMap = new Map();
    let interviewsMap = new Map();
    let rescheduleMap = new Map();

    try {
      const [evalsRes, interviewsRes, reschedulesRes] = await Promise.allSettled([
        supabaseClient
          .from('application_ai_evaluations')
          .select('application_id, overall_score, technical_skills_match, experience_match, education_match, project_relevance, ai_recommendation, missing_skills, strengths, weaknesses, evaluated_at')
          .eq('candidate_id', userId),
        supabaseClient
          .from('interviews')
          .select('*')
          .eq('candidate_id', userId)
          .order('interview_date', { ascending: true }),
        supabaseClient
          .from('interview_reschedule_requests')
          .select('*')
          .eq('candidate_id', userId)
          .order('created_at', { ascending: false })
      ]);

      if (evalsRes.status === 'fulfilled' && !evalsRes.value?.error && Array.isArray(evalsRes.value.data)) {
        evalsRes.value.data.forEach((ev) => evalMap.set(ev.application_id, ev));
      }
      if (interviewsRes.status === 'fulfilled' && !interviewsRes.value?.error && Array.isArray(interviewsRes.value.data)) {
        interviewsRes.value.data.forEach((iv) => {
          const list = interviewsMap.get(iv.application_id) || [];
          list.push(iv);
          interviewsMap.set(iv.application_id, list);
        });
      }
      if (reschedulesRes.status === 'fulfilled' && !reschedulesRes.value?.error && Array.isArray(reschedulesRes.value.data)) {
        reschedulesRes.value.data.forEach((rr) => {
          const list = rescheduleMap.get(rr.interview_id) || [];
          list.push(rr);
          rescheduleMap.set(rr.interview_id, list);
        });
      }
    } catch {}

    const enrichedApps = apps.map((app) => {
      const appInterviews = (interviewsMap.get(app.id) || []).map((iv) => ({
        ...iv,
        rescheduleRequests: rescheduleMap.get(iv.id) || []
      }));
      return {
        ...app,
        aiEvaluation: evalMap.get(app.id) || null,
        interviews: appInterviews
      };
    });

    const stats = {
      total: apps.length,
      saved: apps.filter((a) => a.status === 'Saved').length,
      applied: apps.filter((a) => a.status === 'Applied').length,
      underReview: apps.filter((a) => ['Under Review', 'AI Evaluated', 'Screening'].includes(a.status)).length,
      shortlisted: apps.filter((a) => a.status === 'Shortlisted').length,
      interview: apps.filter((a) => ['Interview', 'Interview Scheduled', 'Interview Completed'].includes(a.status)).length,
      offer: apps.filter((a) => ['Offer', 'Selected'].includes(a.status)).length,
      rejected: apps.filter((a) => a.status === 'Rejected').length,
      responseRate:
        apps.length > 0
          ? `${Math.round(
              (apps.filter((a) =>
                ['Under Review', 'AI Evaluated', 'Shortlisted', 'Screening', 'Interview', 'Interview Scheduled', 'Interview Completed', 'Offer', 'Selected'].includes(a.status)
              ).length /
                apps.length) *
                100
            )}%`
          : '0%'
    };

    res.json({
      success: true,
      applications: enrichedApps,
      stats
    });
  } catch (err) {
    next(err);
  }
};

exports.createApplication = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const body = req.body || {};
    const {
      job_id,
      job_title,
      company,
      applied_date,
      notes,
      job_url,
      full_name,
      email,
      phone,
      current_location,
      education,
      college_university,
      graduation_year,
      skills,
      work_experience,
      projects,
      portfolio_url,
      github_url,
      linkedin_url,
      resume_id,
      resume_path,
      resume_file_name,
      isDetailedApplication
    } = body;

    if (!job_title || !company) {
      return res.status(400).json({ success: false, message: 'Job title and company name are required.' });
    }

    const safeJobId = UUID_REGEX.test(String(job_id || '')) ? job_id : null;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // If applying to a specific published CareerAI job, verify it is active & published (and validate applicant details)
    let resolvedTitle = String(job_title).trim();
    let resolvedCompany = String(company).trim();
    if (safeJobId) {
      let { data: jobRow, error: jobErr } = await supabaseClient
        .from('jobs')
        .select('id, title, company, is_active, is_published, status, expires_at')
        .eq('id', safeJobId)
        .maybeSingle();

      if (jobErr && isMissingSchemaError(jobErr)) {
        const retryJob = await supabaseClient
          .from('jobs')
          .select('id, title, company, is_active, expires_at')
          .eq('id', safeJobId)
          .maybeSingle();
        jobRow = retryJob.data;
        jobErr = retryJob.error;
      }

      if (jobErr && !isMissingSchemaError(jobErr)) throw jobErr;

      if (!jobRow) {
        return res.status(404).json({ success: false, message: 'This job listing is closed, unpublished, or no longer available.' });
      }

      const st = String(jobRow.status || '').toLowerCase().trim();
      if (jobRow.is_active === false || jobRow.is_published === false || (st && st !== 'published')) {
        return res.status(400).json({ success: false, message: 'This job position is closed or unpublished.' });
      }
      if (jobRow.expires_at && new Date(jobRow.expires_at).getTime() <= Date.now()) {
        return res.status(400).json({ success: false, message: 'The application deadline for this job has passed.' });
      }
      resolvedTitle = jobRow.title || resolvedTitle;
      resolvedCompany = jobRow.company || jobRow.company_name || resolvedCompany;
    }

    // Validate required applicant fields when submitting a full recruitment application
    if (isDetailedApplication) {
      if (!String(full_name || '').trim()) {
        return res.status(400).json({ success: false, message: 'Full name is required.' });
      }
      if (!String(email || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        return res.status(400).json({ success: false, message: 'A valid email address is required.' });
      }
      if (!String(phone || '').trim()) {
        return res.status(400).json({ success: false, message: 'Phone number is required.' });
      }
      if (!String(current_location || '').trim()) {
        return res.status(400).json({ success: false, message: 'Current location is required.' });
      }
      if (!resume_id && !resume_path) {
        return res.status(400).json({ success: false, message: 'Please upload or select a PDF/DOCX resume.' });
      }
    }

    // Enforce strict resume ownership when resume_id or resume_path is supplied
    let verifiedResumeId = null;
    let verifiedResumePath = null;
    let verifiedResumeFileName = resume_file_name ? String(resume_file_name).trim() : null;

    if (resume_id) {
      if (!UUID_REGEX.test(String(resume_id))) {
        return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
      }
      const { data: ownedResume, error: resErr } = await supabaseClient
        .from('resumes')
        .select('id, user_id, file_path, file_name')
        .eq('id', resume_id)
        .eq('user_id', userId)
        .maybeSingle();

      if (resErr || !ownedResume) {
        return res.status(403).json({ success: false, message: 'Unauthorized or missing resume selected.' });
      }
      verifiedResumeId = ownedResume.id;
      verifiedResumePath = ownedResume.file_path || null;
      verifiedResumeFileName = verifiedResumeFileName || ownedResume.file_name || null;
    } else if (resume_path) {
      const cleanPath = String(resume_path).trim();
      if (!cleanPath.startsWith(`${userId}/`)) {
        return res.status(403).json({ success: false, message: 'Unauthorized resume storage path.' });
      }
      verifiedResumePath = cleanPath;
    }

    // Prevent duplicate applications for this candidate
    let dupQuery = supabaseClient.from('applications').select('id, job_id, job_title, company');
    if (profileId) {
      dupQuery = dupQuery.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      dupQuery = dupQuery.eq('user_id', userId);
    }
    let { data: userApps, error: fetchErr } = await dupQuery;
    if (fetchErr && isMissingSchemaError(fetchErr) && profileId) {
      const retryDup = await supabaseClient
        .from('applications')
        .select('id, job_id, job_title, company')
        .eq('profile_id', profileId);
      userApps = retryDup.data;
      fetchErr = retryDup.error;
    }
    if (fetchErr) throw fetchErr;

    const existingDup = (userApps || []).find((app) => {
      if (safeJobId && app.job_id && String(app.job_id) === String(safeJobId)) return true;
      if (!safeJobId && app.job_title && app.company) {
        return (
          app.job_title.toLowerCase().trim() === resolvedTitle.toLowerCase().trim() &&
          app.company.toLowerCase().trim() === resolvedCompany.toLowerCase().trim()
        );
      }
      return false;
    });

    if (existingDup) {
      return res.status(409).json({
        success: false,
        message: 'You have already applied for this job position.',
        isApplied: true,
        application: existingDup
      });
    }

    // Candidates always start at 'Applied' (or 'Saved' only for external wishlist tracking without job_id)
    const initialStatus = !safeJobId && body.status === 'Saved' ? 'Saved' : 'Applied';
    const nowIso = new Date().toISOString();

    const basePayload = {
      user_id: userId,
      profile_id: profileId,
      job_id: safeJobId,
      job_title: resolvedTitle,
      company: resolvedCompany,
      status: initialStatus,
      applied_date: applied_date || nowIso.split('T')[0],
      notes: String(notes || '').trim(),
      job_url: String(job_url || '').trim()
    };

    const fullPayload = {
      ...basePayload,
      full_name: full_name ? String(full_name).trim() : null,
      email: email ? String(email).trim() : req.user?.email || null,
      phone: phone ? String(phone).trim() : null,
      current_location: current_location ? String(current_location).trim() : null,
      education: normalizeJsonArray(education),
      college_university: college_university ? String(college_university).trim() : null,
      graduation_year: graduation_year ? String(graduation_year).trim() : null,
      skills: normalizeSkillsArray(skills),
      work_experience: normalizeJsonArray(work_experience),
      projects: normalizeJsonArray(projects),
      portfolio_url: portfolio_url ? String(portfolio_url).trim() : null,
      github_url: github_url ? String(github_url).trim() : null,
      linkedin_url: linkedin_url ? String(linkedin_url).trim() : null,
      resume_id: verifiedResumeId,
      resume_path: verifiedResumePath,
      resume_file_name: verifiedResumeFileName,
      status_history: [
        {
          status: initialStatus,
          changed_at: nowIso,
          note: 'Application submitted by candidate.'
        }
      ],
      applied_at: nowIso,
      updated_at: nowIso
    };

    let { data: newApp, error: insertErr } = await supabaseClient
      .from('applications')
      .insert([fullPayload])
      .select()
      .single();

    if (insertErr && isMissingSchemaError(insertErr)) {
      let retry = await supabaseClient
        .from('applications')
        .insert([basePayload])
        .select()
        .single();
      if (retry.error && isMissingSchemaError(retry.error)) {
        const { user_id: _omittedUserId, ...legacyBase } = basePayload;
        retry = await supabaseClient
          .from('applications')
          .insert([legacyBase])
          .select()
          .single();
      }
      newApp = retry.data;
      insertErr = retry.error;
    }

    if (insertErr) {
      if (insertErr.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'You have already applied for this job position.',
          isApplied: true
        });
      }
      console.error('Error inserting application into Supabase:', insertErr.message);
      throw insertErr;
    }

    res.status(201).json({
      success: true,
      message: 'Application submitted successfully.',
      application: newApp
    });
  } catch (err) {
    next(err);
  }
};

exports.updateApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Fetch existing application to verify ownership and prevent candidate status tampering on published jobs
    let fetchQ = supabaseClient.from('applications').select('*').eq('id', id);
    if (profileId) {
      fetchQ = fetchQ.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      fetchQ = fetchQ.eq('user_id', userId);
    }
    const { data: existingApp, error: fetchErr } = await fetchQ.maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!existingApp) {
      return res.status(404).json({ success: false, message: 'Application not found or access denied.' });
    }

    const { notes, job_url, status } = req.body || {};
    const safeUpdate = {
      ...(notes !== undefined ? { notes: String(notes || '').trim() } : {}),
      ...(job_url !== undefined ? { job_url: String(job_url || '').trim() } : {})
    };

    // Only allow candidates to self-edit tracking status on manual/external tracker items (job_id === null)
    if (!existingApp.job_id && status && ['Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Rejected'].includes(status)) {
      safeUpdate.status = status;
    }

    if (Object.keys(safeUpdate).length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can update official recruitment application status.'
      });
    }

    let query = supabaseClient.from('applications').update(safeUpdate).eq('id', id);
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    const { data: updated, error } = await query.select().maybeSingle();
    if (error) throw error;

    res.json({
      success: true,
      message: 'Application updated.',
      application: updated
    });
  } catch (err) {
    next(err);
  }
};

exports.deleteApplication = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    let query = supabaseClient.from('applications').delete().eq('id', id);
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) {
      console.error('Error deleting application from Supabase:', error.message);
      throw error;
    }

    res.json({ success: true, message: 'Application deleted.' });
  } catch (err) {
    next(err);
  }
};
