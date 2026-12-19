const { createUserClient } = require('../config/supabaseUserClient');
const aiService = require('../services/aiService');
const resumeParserService = require('../services/resumeParserService');

const ALLOWED_APPLICATION_STATUSES = [
  'Applied',
  'Under Review',
  'AI Evaluated',
  'Shortlisted',
  'Rejected',
  'Interview Scheduled',
  'Interview Completed',
  'Selected'
];

const INTERVIEW_ROUNDS = [
  'HR Interview',
  'Technical Interview',
  'Managerial Interview',
  'Final Interview'
];

const INTERVIEW_FINAL_RESULTS = ['Pending', 'Pass', 'Strong Hire', 'Hold', 'Reject'];

function getUserClient(req) {
  return createUserClient(req.accessToken);
}

function isMissingTableOrColumn(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42P01' || code === '42703' || code === 'PGRST204' || msg.includes('does not exist') || msg.includes('column');
}

async function createNotification(client, { userId, applicationId = null, interviewId = null, type, title, message, metadata = {} }) {
  if (!userId || !title || !message) return null;
  try {
    const { data, error } = await client
      .from('interview_notifications')
      .insert([{
        user_id: userId,
        application_id: applicationId,
        interview_id: interviewId,
        type: type || 'application_status',
        title,
        message,
        metadata,
        is_read: false
      }])
      .select()
      .maybeSingle();

    if (error && !isMissingTableOrColumn(error)) {
      console.warn('Notice creating notification:', error.message);
    }
    return data || null;
  } catch (e) {
    console.warn('Exception creating notification:', e.message);
    return null;
  }
}

async function resolveCandidateUserId(client, application) {
  if (application?.user_id) return application.user_id;
  if (application?.profile_id) {
    const { data } = await client.from('profiles').select('user_id').eq('id', application.profile_id).maybeSingle();
    if (data?.user_id) return data.user_id;
  }
  return null;
}

// ============================================================================
// ADMIN: APPLICATION MANAGEMENT
// ============================================================================

exports.getAdminApplications = async (req, res, next) => {
  try {
    const adminClient = getUserClient(req);
    const { jobId, status, search, dateFrom, dateTo } = req.query;

    let query = adminClient.from('applications').select('*').order('created_at', { ascending: false });
    if (jobId && jobId !== 'all') query = query.eq('job_id', jobId);
    if (status && status !== 'all') query = query.eq('status', status);
    if (dateFrom) query = query.gte('created_at', `${dateFrom}T00:00:00.000Z`);
    if (dateTo) query = query.lte('created_at', `${dateTo}T23:59:59.999Z`);

    const [appsRes, evalsRes, interviewsRes, profilesRes] = await Promise.allSettled([
      query,
      adminClient.from('application_ai_evaluations').select('*'),
      adminClient.from('interviews').select('*').order('interview_date', { ascending: true }),
      adminClient.from('profiles').select('id, user_id, full_name, email, phone, location, experience_level, resume_score')
    ]);

    if (appsRes.status === 'rejected' || appsRes.value?.error) {
      throw appsRes.reason || appsRes.value.error;
    }

    const rawApps = appsRes.value.data || [];
    const evalsList = evalsRes.status === 'fulfilled' && !evalsRes.value?.error ? (evalsRes.value.data || []) : [];
    const interviewsList = interviewsRes.status === 'fulfilled' && !interviewsRes.value?.error ? (interviewsRes.value.data || []) : [];
    const profilesList = profilesRes.status === 'fulfilled' && !profilesRes.value?.error ? (profilesRes.value.data || []) : [];

    const evalMap = new Map(evalsList.map((e) => [e.application_id, e]));
    const profileByUser = new Map(profilesList.map((p) => [p.user_id, p]));
    const profileById = new Map(profilesList.map((p) => [p.id, p]));

    const interviewMap = new Map();
    interviewsList.forEach((iv) => {
      const list = interviewMap.get(iv.application_id) || [];
      list.push(iv);
      interviewMap.set(iv.application_id, list);
    });

    let enriched = rawApps.map((app) => {
      const linkedProf = (app.user_id && profileByUser.get(app.user_id)) || (app.profile_id && profileById.get(app.profile_id)) || null;
      return {
        ...app,
        candidate_name: app.full_name || linkedProf?.full_name || 'Candidate',
        candidate_email: app.email || linkedProf?.email || '',
        candidate_phone: app.phone || linkedProf?.phone || '',
        candidate_location: app.current_location || linkedProf?.location || '',
        candidate_profile: linkedProf,
        aiEvaluation: evalMap.get(app.id) || null,
        interviews: interviewMap.get(app.id) || []
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      enriched = enriched.filter((a) =>
        a.candidate_name.toLowerCase().includes(q) ||
        a.candidate_email.toLowerCase().includes(q) ||
        String(a.job_title || '').toLowerCase().includes(q) ||
        String(a.company || '').toLowerCase().includes(q)
      );
    }

    res.json({
      success: true,
      count: enriched.length,
      applications: enriched
    });
  } catch (err) {
    next(err);
  }
};

exports.getAdminApplicationById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getUserClient(req);

    const { data: app, error: appErr } = await adminClient
      .from('applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (appErr) throw appErr;
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    const candidateUserId = await resolveCandidateUserId(adminClient, app);

    const [jobRes, profileRes, resumeRes, evalRes, interviewsRes, analysisRes] = await Promise.allSettled([
      app.job_id ? adminClient.from('jobs').select('*').eq('id', app.job_id).maybeSingle() : Promise.resolve({ data: null }),
      candidateUserId ? adminClient.from('profiles').select('*').eq('user_id', candidateUserId).maybeSingle() : Promise.resolve({ data: null }),
      app.resume_id
        ? adminClient.from('resumes').select('*').eq('id', app.resume_id).maybeSingle()
        : candidateUserId
          ? adminClient.from('resumes').select('*').eq('user_id', candidateUserId).order('uploaded_at', { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null }),
      adminClient.from('application_ai_evaluations').select('*').eq('application_id', id).maybeSingle(),
      adminClient.from('interviews').select('*').eq('application_id', id).order('created_at', { ascending: true }),
      candidateUserId ? adminClient.from('resume_analysis').select('*').eq('user_id', candidateUserId).order('updated_at', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null })
    ]);

    res.json({
      success: true,
      application: {
        ...app,
        job: jobRes.status === 'fulfilled' ? jobRes.value?.data || null : null,
        candidateProfile: profileRes.status === 'fulfilled' ? profileRes.value?.data || null : null,
        resume: resumeRes.status === 'fulfilled' ? resumeRes.value?.data || null : null,
        resumeAnalysis: analysisRes.status === 'fulfilled' ? analysisRes.value?.data || null : null,
        aiEvaluation: evalRes.status === 'fulfilled' && !evalRes.value?.error ? evalRes.value?.data || null : null,
        interviews: interviewsRes.status === 'fulfilled' && !interviewsRes.value?.error ? interviewsRes.value?.data || [] : []
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.updateAdminApplicationStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, admin_notes } = req.body || {};
    const adminClient = getUserClient(req);

    const { data: existing, error: fetchErr } = await adminClient
      .from('applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    if (status && !ALLOWED_APPLICATION_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${ALLOWED_APPLICATION_STATUSES.join(', ')}`
      });
    }

    const nowIso = new Date().toISOString();
    const prevHistory = Array.isArray(existing.status_history) ? existing.status_history : [];
    const nextHistory =
      status && status !== existing.status
        ? [
            ...prevHistory,
            {
              status,
              changed_at: nowIso,
              changed_by: req.user?.id || null,
              note: admin_notes ? String(admin_notes).trim() : `Status updated to ${status}`
            }
          ]
        : prevHistory;

    const fullUpdate = {
      ...(status ? { status } : {}),
      ...(admin_notes !== undefined ? { admin_notes: String(admin_notes || '').trim() } : {}),
      status_history: nextHistory,
      updated_at: nowIso
    };

    let { data: updated, error: updErr } = await adminClient
      .from('applications')
      .update(fullUpdate)
      .eq('id', id)
      .select()
      .single();

    if (updErr && isMissingTableOrColumn(updErr)) {
      const retry = await adminClient
        .from('applications')
        .update({
          ...(status ? { status } : {}),
          ...(admin_notes !== undefined ? { notes: String(admin_notes || '').trim() } : {})
        })
        .eq('id', id)
        .select()
        .single();
      updated = retry.data;
      updErr = retry.error;
    }

    if (updErr) throw updErr;

    if (status && status !== existing.status) {
      const candidateUserId = await resolveCandidateUserId(adminClient, existing);
      await createNotification(adminClient, {
        userId: candidateUserId,
        applicationId: id,
        type: 'application_status',
        title: `Application Status Updated: ${status}`,
        message: `Your application for ${existing.job_title} at ${existing.company} is now "${status}".`,
        metadata: {
          jobTitle: existing.job_title,
          company: existing.company,
          status
        }
      });
    }

    res.json({
      success: true,
      message: 'Application status updated successfully.',
      application: updated
    });
  } catch (err) {
    next(err);
  }
};

exports.getAdminApplicationResumeUrl = async (req, res, next) => {
  try {
    const { id } = req.params;
    const adminClient = getUserClient(req);

    const { data: app, error: appErr } = await adminClient
      .from('applications')
      .select('id, user_id, profile_id, resume_id, resume_path, resume_file_name')
      .eq('id', id)
      .maybeSingle();

    if (appErr) throw appErr;
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }

    let storagePath = app.resume_path || null;
    let fileName = app.resume_file_name || 'candidate_resume.pdf';

    if (!storagePath && app.resume_id) {
      const { data: resRow } = await adminClient
        .from('resumes')
        .select('file_path, file_name')
        .eq('id', app.resume_id)
        .maybeSingle();
      if (resRow) {
        storagePath = resRow.file_path;
        fileName = resRow.file_name || fileName;
      }
    }

    if (!storagePath) {
      return res.status(404).json({ success: false, message: 'No resume file attached to this application.' });
    }

    const { data: signedData, error: signErr } = await adminClient.storage
      .from('resumes')
      .createSignedUrl(storagePath, 120, { download: fileName });

    if (signErr || !signedData?.signedUrl) {
      return res.status(403).json({
        success: false,
        message:
          signErr?.message ||
          'Unable to generate secure resume download link. Ensure migration 20_recruitment_and_interview_workflow.sql is applied.'
      });
    }

    res.json({
      success: true,
      signedUrl: signedData.signedUrl,
      fileName
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// ADMIN: AI CANDIDATE EVALUATION & COMPARISON
// ============================================================================

exports.evaluateApplicationWithAI = async (req, res, next) => {
  try {
    const { id } = req.params;
    const forceReevaluate = Boolean(req.body?.forceReevaluate);
    const adminClient = getUserClient(req);

    // Check existing evaluation unless admin explicitly requests re-evaluation
    if (!forceReevaluate) {
      const { data: existingEval, error: exErr } = await adminClient
        .from('application_ai_evaluations')
        .select('*')
        .eq('application_id', id)
        .maybeSingle();

      if (exErr && isMissingTableOrColumn(exErr)) {
        return res.status(503).json({
          success: false,
          message: 'AI evaluation table is missing. Run migration 20_recruitment_and_interview_workflow.sql first.'
        });
      }

      if (existingEval) {
        return res.json({
          success: true,
          cached: true,
          message: 'Existing AI evaluation loaded. Pass forceReevaluate to run a fresh evaluation.',
          evaluation: existingEval
        });
      }
    }

    const { data: app, error: appErr } = await adminClient
      .from('applications')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (appErr) throw appErr;
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    if (!app.job_id) {
      return res.status(400).json({ success: false, message: 'This application is not linked to a platform job posting.' });
    }

    const candidateUserId = await resolveCandidateUserId(adminClient, app);
    if (!candidateUserId) {
      return res.status(400).json({ success: false, message: 'Unable to resolve candidate user identity.' });
    }

    const [jobRes, profRes, resumeRes, analysisRes] = await Promise.allSettled([
      adminClient.from('jobs').select('*').eq('id', app.job_id).maybeSingle(),
      adminClient.from('profiles').select('*').eq('user_id', candidateUserId).maybeSingle(),
      app.resume_id
        ? adminClient.from('resumes').select('*').eq('id', app.resume_id).maybeSingle()
        : adminClient.from('resumes').select('*').eq('user_id', candidateUserId).order('uploaded_at', { ascending: false }).limit(1).maybeSingle(),
      adminClient.from('resume_analysis').select('*').eq('user_id', candidateUserId).order('updated_at', { ascending: false }).limit(1).maybeSingle()
    ]);

    const job = jobRes.status === 'fulfilled' ? jobRes.value?.data : null;
    if (!job) {
      return res.status(404).json({ success: false, message: 'Linked job posting was not found.' });
    }

    const profile = profRes.status === 'fulfilled' ? profRes.value?.data || {} : {};
    const resumeRow = resumeRes.status === 'fulfilled' ? resumeRes.value?.data || null : null;
    const resumeAnalysis = analysisRes.status === 'fulfilled' ? analysisRes.value?.data || null : null;

    let resumeText = String(resumeRow?.raw_text || '').trim();

    // If raw_text is empty and resume file exists in private Storage, download and extract it cleanly
    const storagePath = app.resume_path || resumeRow?.file_path;
    if (!resumeText && storagePath) {
      try {
        const { data: blobData, error: dlErr } = await adminClient.storage.from('resumes').download(storagePath);
        if (!dlErr && blobData) {
          const arrayBuf = await blobData.arrayBuffer();
          const buffer = Buffer.from(arrayBuf);
          const mimeType = resumeRow?.file_type || (storagePath.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf');
          resumeText = await resumeParserService.extractTextFromBuffer(buffer, mimeType);
        }
      } catch (parseErr) {
        console.warn('Notice extracting uploaded resume during AI evaluation:', parseErr.message);
      }
    }

    const aiReport = await aiService.evaluateCandidateForJob({
      application: app,
      job,
      resumeText,
      resumeAnalysis,
      profile
    });

    const nowIso = new Date().toISOString();
    const evalRowPayload = {
      application_id: app.id,
      job_id: job.id,
      candidate_id: candidateUserId,
      overall_score: aiReport.overallScore,
      technical_skills_match: aiReport.technicalSkillsMatch,
      experience_match: aiReport.experienceMatch,
      education_match: aiReport.educationMatch,
      project_relevance: aiReport.projectRelevance,
      ai_recommendation: aiReport.aiRecommendation,
      missing_skills: aiReport.missingSkills,
      strengths: aiReport.strengths,
      weaknesses: aiReport.weaknesses,
      relevant_experience_summary: aiReport.relevantExperienceSummary,
      report: aiReport,
      evaluated_by: req.user?.id,
      evaluated_at: nowIso,
      updated_at: nowIso
    };

    const { data: savedEval, error: saveErr } = await adminClient
      .from('application_ai_evaluations')
      .upsert([evalRowPayload], { onConflict: 'application_id' })
      .select()
      .single();

    if (saveErr) {
      if (isMissingTableOrColumn(saveErr)) {
        return res.status(503).json({
          success: false,
          message: 'AI evaluation table is missing. Run migration 20_recruitment_and_interview_workflow.sql first.'
        });
      }
      throw saveErr;
    }

    // Move Applied/Under Review -> AI Evaluated (never auto-reject, never overwrite Shortlisted/Interview statuses)
    if (['Applied', 'Under Review'].includes(app.status)) {
      const history = Array.isArray(app.status_history) ? app.status_history : [];
      await adminClient
        .from('applications')
        .update({
          status: 'AI Evaluated',
          status_history: [
            ...history,
            {
              status: 'AI Evaluated',
              changed_at: nowIso,
              changed_by: req.user?.id || null,
              note: `AI profile evaluation completed (${aiReport.overallScore}/100 - ${aiReport.aiRecommendation}).`
            }
          ],
          updated_at: nowIso
        })
        .eq('id', app.id);

      await createNotification(adminClient, {
        userId: candidateUserId,
        applicationId: app.id,
        type: 'application_status',
        title: `Application Status Updated: AI Evaluated`,
        message: `Your application for ${app.job_title} at ${app.company} has been reviewed and evaluated.`,
        metadata: { status: 'AI Evaluated', jobTitle: app.job_title, company: app.company }
      });
    }

    res.json({
      success: true,
      cached: false,
      message: 'AI candidate evaluation generated and saved.',
      evaluation: savedEval
    });
  } catch (err) {
    next(err);
  }
};

exports.compareCandidatesForJob = async (req, res, next) => {
  try {
    const { jobId } = req.params;
    const adminClient = getUserClient(req);

    const [jobRes, appsRes, evalsRes] = await Promise.all([
      adminClient.from('jobs').select('id, title, company, required_skills, experience_required').eq('id', jobId).maybeSingle(),
      adminClient.from('applications').select('*').eq('job_id', jobId).order('created_at', { ascending: false }),
      adminClient.from('application_ai_evaluations').select('*').eq('job_id', jobId)
    ]);

    if (jobRes.error) throw jobRes.error;
    if (!jobRes.data) {
      return res.status(404).json({ success: false, message: 'Job posting not found.' });
    }

    const evalMap = new Map((evalsRes.data || []).map((e) => [e.application_id, e]));
    const candidates = (appsRes.data || [])
      .map((app) => ({
        applicationId: app.id,
        fullName: app.full_name || 'Candidate',
        email: app.email || '',
        status: app.status,
        skills: app.skills || [],
        appliedAt: app.applied_at || app.created_at,
        evaluation: evalMap.get(app.id) || null
      }))
      .sort((a, b) => (b.evaluation?.overall_score ?? -1) - (a.evaluation?.overall_score ?? -1));

    res.json({
      success: true,
      job: jobRes.data,
      candidates
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// ADMIN: INTERVIEW SCHEDULING & RESCHEDULE REVIEW
// ============================================================================

exports.getAdminInterviews = async (req, res, next) => {
  try {
    const adminClient = getUserClient(req);

    const [interviewsRes, reschedulesRes, appsRes, jobsRes] = await Promise.allSettled([
      adminClient.from('interviews').select('*').order('interview_date', { ascending: true }),
      adminClient.from('interview_reschedule_requests').select('*').order('created_at', { ascending: false }),
      adminClient.from('applications').select('id, full_name, email, status, job_title, company'),
      adminClient.from('jobs').select('id, title, company')
    ]);

    if (interviewsRes.status === 'fulfilled' && interviewsRes.value?.error) {
      if (isMissingTableOrColumn(interviewsRes.value.error)) {
        return res.json({
          success: true,
          interviews: [],
          rescheduleRequests: [],
          migrationRequired: true
        });
      }
      throw interviewsRes.value.error;
    }

    const appsMap = new Map(((appsRes.status === 'fulfilled' && appsRes.value?.data) || []).map((a) => [a.id, a]));
    const jobsMap = new Map(((jobsRes.status === 'fulfilled' && jobsRes.value?.data) || []).map((j) => [j.id, j]));
    const reqsList = (reschedulesRes.status === 'fulfilled' && !reschedulesRes.value?.error && reschedulesRes.value?.data) || [];

    const reqByInterview = new Map();
    reqsList.forEach((r) => {
      const list = reqByInterview.get(r.interview_id) || [];
      list.push(r);
      reqByInterview.set(r.interview_id, list);
    });

    const interviews = (interviewsRes.value?.data || []).map((iv) => {
      const app = appsMap.get(iv.application_id) || {};
      const job = jobsMap.get(iv.job_id) || {};
      return {
        ...iv,
        candidate_name: app.full_name || 'Candidate',
        candidate_email: app.email || '',
        job_title: job.title || app.job_title || '',
        company: job.company || app.company || '',
        rescheduleRequests: reqByInterview.get(iv.id) || []
      };
    });

    res.json({
      success: true,
      interviews,
      rescheduleRequests: reqsList.map((r) => {
        const app = appsMap.get(r.application_id) || {};
        return {
          ...r,
          candidate_name: app.full_name || 'Candidate',
          candidate_email: app.email || '',
          job_title: app.job_title || '',
          company: app.company || ''
        };
      })
    });
  } catch (err) {
    next(err);
  }
};

exports.createInterview = async (req, res, next) => {
  try {
    const adminClient = getUserClient(req);
    const {
      application_id,
      round_name,
      interview_date,
      start_time,
      duration_minutes = 45,
      time_zone = 'Asia/Kolkata (IST)',
      interview_mode = 'Online',
      meeting_url,
      interview_location,
      interviewer_name,
      interviewer_email,
      instructions
    } = req.body || {};

    if (!application_id) {
      return res.status(400).json({ success: false, message: 'Application ID is required.' });
    }
    if (!round_name || !INTERVIEW_ROUNDS.includes(round_name)) {
      return res.status(400).json({ success: false, message: `Interview round must be one of: ${INTERVIEW_ROUNDS.join(', ')}` });
    }
    if (!interview_date || !start_time) {
      return res.status(400).json({ success: false, message: 'Interview date and start time are required.' });
    }
    if (!interviewer_name || !interviewer_email) {
      return res.status(400).json({ success: false, message: 'Interviewer name and email are required.' });
    }
    if (interview_mode === 'Online' && !String(meeting_url || '').trim()) {
      return res.status(400).json({ success: false, message: 'Meeting URL is required for Online interviews.' });
    }
    if (interview_mode === 'Offline' && !String(interview_location || '').trim()) {
      return res.status(400).json({ success: false, message: 'Interview venue/location is required for Offline interviews.' });
    }

    const { data: app, error: appErr } = await adminClient
      .from('applications')
      .select('*')
      .eq('id', application_id)
      .maybeSingle();

    if (appErr) throw appErr;
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found.' });
    }
    if (!app.job_id) {
      return res.status(400).json({ success: false, message: 'Application must be linked to a job posting.' });
    }
    if (!['Shortlisted', 'Interview Scheduled', 'Interview Completed'].includes(app.status)) {
      return res.status(400).json({
        success: false,
        message: 'Only shortlisted candidates can be scheduled for an interview. Shortlist this candidate first.'
      });
    }

    const candidateUserId = await resolveCandidateUserId(adminClient, app);
    if (!candidateUserId) {
      return res.status(400).json({ success: false, message: 'Candidate user account could not be resolved.' });
    }

    // Prevent duplicate active round for the same application
    const { data: dupRows } = await adminClient
      .from('interviews')
      .select('id, round_name, status')
      .eq('application_id', application_id)
      .ilike('round_name', round_name)
      .not('status', 'in', '(Cancelled,Completed)');

    if (Array.isArray(dupRows) && dupRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: `An active "${round_name}" interview is already scheduled for this application.`
      });
    }

    const nowIso = new Date().toISOString();
    const { data: interview, error: insErr } = await adminClient
      .from('interviews')
      .insert([{
        application_id,
        job_id: app.job_id,
        candidate_id: candidateUserId,
        scheduled_by: req.user?.id,
        round_name,
        interview_date,
        start_time: String(start_time).trim(),
        duration_minutes: Math.max(10, Math.min(240, Number(duration_minutes) || 45)),
        time_zone: String(time_zone).trim(),
        interview_mode,
        meeting_url: interview_mode === 'Online' ? String(meeting_url).trim() : null,
        interview_location: interview_mode === 'Offline' ? String(interview_location).trim() : null,
        interviewer_name: String(interviewer_name).trim(),
        interviewer_email: String(interviewer_email).trim(),
        instructions: String(instructions || '').trim() || null,
        status: 'Scheduled',
        final_result: 'Pending',
        updated_at: nowIso
      }])
      .select()
      .single();

    if (insErr) {
      if (insErr.code === '23505') {
        return res.status(409).json({ success: false, message: `Duplicate active "${round_name}" interview prevented.` });
      }
      throw insErr;
    }

    const prevHist = Array.isArray(app.status_history) ? app.status_history : [];
    await adminClient
      .from('applications')
      .update({
        status: 'Interview Scheduled',
        interview_date,
        status_history: [
          ...prevHist,
          {
            status: 'Interview Scheduled',
            changed_at: nowIso,
            changed_by: req.user?.id,
            note: `${round_name} scheduled on ${interview_date} at ${start_time} (${time_zone}).`
          }
        ],
        updated_at: nowIso
      })
      .eq('id', application_id);

    await createNotification(adminClient, {
      userId: candidateUserId,
      applicationId: application_id,
      interviewId: interview.id,
      type: 'interview_scheduled',
      title: `Interview Scheduled: ${round_name}`,
      message: `${app.job_title} at ${app.company} — ${interview_date} at ${start_time} (${time_zone}), ${interview_mode}.`,
      metadata: {
        jobTitle: app.job_title,
        company: app.company,
        roundName: round_name,
        interviewDate: interview_date,
        startTime: start_time,
        durationMinutes: interview.duration_minutes,
        timeZone: time_zone,
        interviewMode: interview_mode,
        meetingUrl: interview.meeting_url,
        interviewLocation: interview.interview_location,
        interviewerName: interview.interviewer_name,
        interviewerEmail: interview.interviewer_email,
        instructions: interview.instructions,
        status: 'Scheduled'
      }
    });

    res.status(201).json({
      success: true,
      message: 'Interview scheduled and candidate notified via in-app dashboard notification.',
      emailSent: false,
      notificationChannel: 'in_app_supabase',
      interview
    });
  } catch (err) {
    next(err);
  }
};

exports.updateInterview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const adminClient = getUserClient(req);

    const { data: existing, error: fetchErr } = await adminClient
      .from('interviews')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Interview not found.' });
    }

    const { data: app } = await adminClient
      .from('applications')
      .select('id, job_title, company, status, status_history')
      .eq('id', existing.application_id)
      .maybeSingle();

    const nowIso = new Date().toISOString();
    const nextStatus = body.status || existing.status;
    if (body.final_result && !INTERVIEW_FINAL_RESULTS.includes(body.final_result)) {
      return res.status(400).json({ success: false, message: `Invalid final_result. Allowed: ${INTERVIEW_FINAL_RESULTS.join(', ')}` });
    }

    const nextMode = body.interview_mode || existing.interview_mode;
    const nextMeetingUrl = body.meeting_url !== undefined ? String(body.meeting_url || '').trim() || null : existing.meeting_url;
    const nextLocation = body.interview_location !== undefined ? String(body.interview_location || '').trim() || null : existing.interview_location;

    const updatePayload = {
      round_name: body.round_name || existing.round_name,
      interview_date: body.interview_date || existing.interview_date,
      start_time: body.start_time || existing.start_time,
      duration_minutes: body.duration_minutes ? Number(body.duration_minutes) : existing.duration_minutes,
      time_zone: body.time_zone || existing.time_zone,
      interview_mode: nextMode,
      meeting_url: nextMode === 'Online' ? nextMeetingUrl : null,
      interview_location: nextMode === 'Offline' ? nextLocation : null,
      interviewer_name: body.interviewer_name || existing.interviewer_name,
      interviewer_email: body.interviewer_email || existing.interviewer_email,
      instructions: body.instructions !== undefined ? body.instructions : existing.instructions,
      status: nextStatus,
      feedback: body.feedback !== undefined ? body.feedback : existing.feedback,
      final_result: body.final_result || existing.final_result,
      updated_at: nowIso
    };

    const { data: updated, error: updErr } = await adminClient
      .from('interviews')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updErr) throw updErr;

    // Sync application status if interview completed or final decision recorded
    if (app) {
      let nextAppStatus = null;
      if (nextStatus === 'Completed' && ['Interview Scheduled', 'Shortlisted'].includes(app.status)) {
        nextAppStatus = 'Interview Completed';
      }
      if (updatePayload.final_result === 'Pass' || updatePayload.final_result === 'Strong Hire') {
        if (body.markSelected) nextAppStatus = 'Selected';
      } else if (updatePayload.final_result === 'Reject' && body.markRejected) {
        nextAppStatus = 'Rejected';
      }

      if (nextAppStatus && nextAppStatus !== app.status) {
        const prevHist = Array.isArray(app.status_history) ? app.status_history : [];
        await adminClient
          .from('applications')
          .update({
            status: nextAppStatus,
            interview_date: updatePayload.interview_date,
            status_history: [
              ...prevHist,
              { status: nextAppStatus, changed_at: nowIso, changed_by: req.user?.id, note: `Updated after ${updatePayload.round_name}.` }
            ],
            updated_at: nowIso
          })
          .eq('id', app.id);
      } else if (updatePayload.interview_date !== existing.interview_date) {
        await adminClient
          .from('applications')
          .update({ interview_date: updatePayload.interview_date, updated_at: nowIso })
          .eq('id', app.id);
      }
    }

    const notifType =
      nextStatus === 'Cancelled'
        ? 'interview_cancelled'
        : nextStatus === 'Completed'
          ? 'interview_completed'
          : 'interview_rescheduled';

    await createNotification(adminClient, {
      userId: existing.candidate_id,
      applicationId: existing.application_id,
      interviewId: existing.id,
      type: notifType,
      title: `Interview ${nextStatus}: ${updatePayload.round_name}`,
      message:
        nextStatus === 'Cancelled'
          ? `Your ${updatePayload.round_name} for ${app?.job_title || 'the role'} at ${app?.company || ''} has been cancelled.`
          : `Updated schedule for ${app?.job_title || 'the role'}: ${updatePayload.interview_date} at ${updatePayload.start_time} (${updatePayload.time_zone}).`,
      metadata: {
        jobTitle: app?.job_title,
        company: app?.company,
        roundName: updatePayload.round_name,
        interviewDate: updatePayload.interview_date,
        startTime: updatePayload.start_time,
        durationMinutes: updatePayload.duration_minutes,
        timeZone: updatePayload.time_zone,
        interviewMode: updatePayload.interview_mode,
        meetingUrl: updatePayload.meeting_url,
        interviewLocation: updatePayload.interview_location,
        interviewerName: updatePayload.interviewer_name,
        interviewerEmail: updatePayload.interviewer_email,
        instructions: updatePayload.instructions,
        status: nextStatus
      }
    });

    res.json({
      success: true,
      message: `Interview updated (${nextStatus}).`,
      interview: updated
    });
  } catch (err) {
    next(err);
  }
};

exports.reviewRescheduleRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { decision, admin_response_note } = req.body || {};
    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ success: false, message: 'Decision must be "Approved" or "Rejected".' });
    }

    const adminClient = getUserClient(req);
    const { data: reqRow, error: reqErr } = await adminClient
      .from('interview_reschedule_requests')
      .select('*')
      .eq('id', requestId)
      .maybeSingle();

    if (reqErr) throw reqErr;
    if (!reqRow) {
      return res.status(404).json({ success: false, message: 'Reschedule request not found.' });
    }
    if (reqRow.status !== 'Pending') {
      return res.status(400).json({ success: false, message: `This request has already been ${reqRow.status.toLowerCase()}.` });
    }

    const nowIso = new Date().toISOString();
    const { data: updatedReq, error: updReqErr } = await adminClient
      .from('interview_reschedule_requests')
      .update({
        status: decision,
        admin_response_note: String(admin_response_note || '').trim() || null,
        reviewed_by: req.user?.id,
        reviewed_at: nowIso,
        updated_at: nowIso
      })
      .eq('id', requestId)
      .select()
      .single();

    if (updReqErr) throw updReqErr;

    const { data: interview } = await adminClient.from('interviews').select('*').eq('id', reqRow.interview_id).maybeSingle();
    const { data: app } = await adminClient.from('applications').select('id, job_title, company').eq('id', reqRow.application_id).maybeSingle();

    let updatedInterview = interview;
    if (interview) {
      if (decision === 'Approved') {
        const { data: ivUpd } = await adminClient
          .from('interviews')
          .update({
            interview_date: reqRow.requested_date,
            start_time: reqRow.requested_time,
            time_zone: reqRow.requested_time_zone || interview.time_zone,
            status: 'Rescheduled',
            updated_at: nowIso
          })
          .eq('id', interview.id)
          .select()
          .single();
        if (ivUpd) updatedInterview = ivUpd;

        await adminClient
          .from('applications')
          .update({ interview_date: reqRow.requested_date, updated_at: nowIso })
          .eq('id', reqRow.application_id);
      } else {
        const { data: ivUpd } = await adminClient
          .from('interviews')
          .update({ status: 'Scheduled', updated_at: nowIso })
          .eq('id', interview.id)
          .select()
          .single();
        if (ivUpd) updatedInterview = ivUpd;
      }
    }

    await createNotification(adminClient, {
      userId: reqRow.candidate_id,
      applicationId: reqRow.application_id,
      interviewId: reqRow.interview_id,
      type: 'reschedule_decision',
      title: `Reschedule Request ${decision}`,
      message:
        decision === 'Approved'
          ? `Your reschedule request for ${app?.job_title || 'interview'} was approved. New time: ${reqRow.requested_date} at ${reqRow.requested_time}.`
          : `Your reschedule request for ${app?.job_title || 'interview'} was declined.${admin_response_note ? ` Note: ${admin_response_note}` : ''}`,
      metadata: {
        decision,
        jobTitle: app?.job_title,
        company: app?.company,
        interviewDate: updatedInterview?.interview_date,
        startTime: updatedInterview?.start_time,
        timeZone: updatedInterview?.time_zone,
        status: updatedInterview?.status
      }
    });

    res.json({
      success: true,
      message: `Reschedule request ${decision.toLowerCase()}.`,
      rescheduleRequest: updatedReq,
      interview: updatedInterview
    });
  } catch (err) {
    next(err);
  }
};

// ============================================================================
// CANDIDATE: RECRUITMENT INTERVIEWS, RESCHEDULES & NOTIFICATIONS
// ============================================================================

exports.getCandidateInterviews = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const userClient = getUserClient(req);

    const [ivRes, reqRes, appsRes] = await Promise.allSettled([
      userClient.from('interviews').select('*').eq('candidate_id', userId).order('interview_date', { ascending: true }),
      userClient.from('interview_reschedule_requests').select('*').eq('candidate_id', userId).order('created_at', { ascending: false }),
      userClient.from('applications').select('id, job_title, company, status').eq('user_id', userId)
    ]);

    if (ivRes.status === 'fulfilled' && ivRes.value?.error && isMissingTableOrColumn(ivRes.value.error)) {
      return res.json({ success: true, upcoming: [], previous: [], all: [], migrationRequired: true });
    }
    if (ivRes.status === 'rejected' || ivRes.value?.error) {
      throw ivRes.reason || ivRes.value.error;
    }

    const appsMap = new Map(((appsRes.status === 'fulfilled' && appsRes.value?.data) || []).map((a) => [a.id, a]));
    const reqByIv = new Map();
    ((reqRes.status === 'fulfilled' && !reqRes.value?.error && reqRes.value?.data) || []).forEach((r) => {
      const list = reqByIv.get(r.interview_id) || [];
      list.push(r);
      reqByIv.set(r.interview_id, list);
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const all = (ivRes.value?.data || []).map((iv) => {
      const app = appsMap.get(iv.application_id) || {};
      return {
        ...iv,
        job_title: app.job_title || 'Interview',
        company: app.company || '',
        rescheduleRequests: reqByIv.get(iv.id) || []
      };
    });

    const upcoming = all.filter(
      (iv) => !['Completed', 'Cancelled'].includes(iv.status) && (!iv.interview_date || String(iv.interview_date) >= todayStr)
    );
    const previous = all.filter((iv) => !upcoming.some((u) => u.id === iv.id));

    res.json({
      success: true,
      upcoming,
      previous,
      all
    });
  } catch (err) {
    next(err);
  }
};

exports.requestInterviewReschedule = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const { interviewId } = req.params;
    const { requested_date, requested_time, requested_time_zone, reason } = req.body || {};

    if (!requested_date || !requested_time || !String(reason || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'Requested date, time, and reason are all required.'
      });
    }

    const userClient = getUserClient(req);
    const { data: interview, error: ivErr } = await userClient
      .from('interviews')
      .select('*')
      .eq('id', interviewId)
      .eq('candidate_id', userId)
      .maybeSingle();

    if (ivErr) throw ivErr;
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found or access denied.' });
    }
    if (['Cancelled', 'Completed'].includes(interview.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot request reschedule for a ${interview.status.toLowerCase()} interview.`
      });
    }

    const { data: pending } = await userClient
      .from('interview_reschedule_requests')
      .select('id')
      .eq('interview_id', interviewId)
      .eq('status', 'Pending');

    if (Array.isArray(pending) && pending.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'You already have a pending reschedule request for this interview awaiting admin approval.'
      });
    }

    const { data: reqRow, error: insErr } = await userClient
      .from('interview_reschedule_requests')
      .insert([{
        interview_id: interviewId,
        application_id: interview.application_id,
        candidate_id: userId,
        requested_date,
        requested_time: String(requested_time).trim(),
        requested_time_zone: String(requested_time_zone || interview.time_zone).trim(),
        reason: String(reason).trim(),
        status: 'Pending'
      }])
      .select()
      .single();

    if (insErr) throw insErr;

    // Do NOT modify interview_date/start_time until admin explicitly approves!
    res.status(201).json({
      success: true,
      message: 'Reschedule request submitted. An administrator must approve it before the interview time changes.',
      rescheduleRequest: reqRow
    });
  } catch (err) {
    next(err);
  }
};

exports.getCandidateNotifications = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const userClient = getUserClient(req);

    const { data, error } = await userClient
      .from('interview_notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingTableOrColumn(error)) {
        return res.json({ success: true, notifications: [], unreadCount: 0, migrationRequired: true });
      }
      throw error;
    }

    const notifications = data || [];
    const unreadCount = notifications.filter((n) => !n.is_read).length;

    res.json({
      success: true,
      notifications,
      unreadCount
    });
  } catch (err) {
    next(err);
  }
};

exports.markNotificationRead = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;
    const userClient = getUserClient(req);

    let query = userClient
      .from('interview_notifications')
      .update({ is_read: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId);

    if (id !== 'all') {
      query = query.eq('id', id);
    }

    const { error } = await query;
    if (error) throw error;

    res.json({
      success: true,
      message: id === 'all' ? 'All notifications marked as read.' : 'Notification marked as read.'
    });
  } catch (err) {
    next(err);
  }
};
