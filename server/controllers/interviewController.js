const { supabase: defaultSupabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');
const aiService = require('../services/aiService');

// Secondary in-memory store per authenticated user (used only if DB schema/table is unavailable)
const userSessionsStore = new Map(); // Map<userId, Map<sessionId, Session>>

function getSupabaseForUser(req) {
  const token = req.accessToken || req.headers?.authorization?.split(' ')[1] || req.user?.token;
  if (token) {
    return createUserClient(token);
  }
  return defaultSupabase;
}

function isMissingColumnError(error) {
  if (!error) return false;
  const msg = String(error.message || error.details || '').toLowerCase();
  const code = String(error.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') && (msg.includes('does not exist') || msg.includes('could not find'))
  );
}

function safeJsonParse(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  if (typeof val === 'string' && val.trim().startsWith('{')) {
    try {
      return JSON.parse(val);
    } catch {
      return null;
    }
  }
  return null;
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

async function getCandidateContext(supabaseClient, userId) {
  if (!userId) {
    return {
      profile: {},
      skills: [],
      resume_analysis: null,
      hasResumeAnalysis: false,
      raw_resume_text: '',
      experience_level: 'Fresher',
      preferred_roles: [],
      education: [],
      projects: [],
      experience: []
    };
  }

  try {
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    const profileId = profile?.id;

    const [skillsRes, analysisRes, resumeRes, eduRes, projRes, expRes] = await Promise.allSettled([
      profileId ? supabaseClient.from('user_skills').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      supabaseClient.from('resume_analysis').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      supabaseClient.from('resumes').select('id, title, raw_text, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      profileId ? supabaseClient.from('education').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('projects').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('experience').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] })
    ]);

    const userSkills = skillsRes.status === 'fulfilled' && Array.isArray(skillsRes.value?.data) ? skillsRes.value.data : [];
    const resumeAnalysis = analysisRes.status === 'fulfilled' && analysisRes.value?.data ? analysisRes.value.data : null;
    const latestResume = resumeRes.status === 'fulfilled' && resumeRes.value?.data ? resumeRes.value.data : null;
    const education = eduRes.status === 'fulfilled' && Array.isArray(eduRes.value?.data) ? eduRes.value.data : [];
    const projects = projRes.status === 'fulfilled' && Array.isArray(projRes.value?.data) ? projRes.value.data : [];
    const experience = expRes.status === 'fulfilled' && Array.isArray(expRes.value?.data) ? expRes.value.data : [];

    const profileSkills = Array.isArray(profile?.preferred_technologies)
      ? profile.preferred_technologies
      : Array.isArray(profile?.skills)
        ? profile.skills
        : [];
    const userSkillsList = userSkills.map((s) => s.skill_name || s.name).filter(Boolean);
    const resumeSkillsList = Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : [];
    const combinedSkills = [...new Set([...profileSkills, ...userSkillsList, ...resumeSkillsList])];

    return {
      profile: profile || {},
      skills: combinedSkills,
      user_skills: userSkills,
      resume_analysis: resumeAnalysis || {},
      hasResumeAnalysis: Boolean(resumeAnalysis),
      raw_resume_text: latestResume?.raw_text || '',
      experience_level: profile?.experience_level || 'Fresher',
      preferred_roles: Array.isArray(profile?.preferred_roles) ? profile.preferred_roles : [],
      education: education.length > 0 ? education : (Array.isArray(resumeAnalysis?.education) ? resumeAnalysis.education : []),
      projects: projects.length > 0 ? projects : (Array.isArray(resumeAnalysis?.projects) ? resumeAnalysis.projects : []),
      experience: experience.length > 0 ? experience : (Array.isArray(resumeAnalysis?.experience) ? resumeAnalysis.experience : [])
    };
  } catch (err) {
    console.warn('Notice assembling interview candidate context:', err.message);
    return {
      profile: {},
      skills: [],
      resume_analysis: {},
      hasResumeAnalysis: false,
      raw_resume_text: '',
      experience_level: 'Fresher',
      preferred_roles: [],
      education: [],
      projects: [],
      experience: []
    };
  }
}

function isOwnedByUser(record, profileId, userId) {
  if (!record) return false;
  if (record.user_id && record.user_id === userId) return true;
  if (record.profile_id && (record.profile_id === profileId || record.profile_id === userId)) return true;
  return false;
}

function findMemorySessionOwner(sessionId) {
  for (const [ownerId, memMap] of userSessionsStore.entries()) {
    if (memMap && memMap.has(sessionId)) {
      return { ownerId, session: memMap.get(sessionId) };
    }
  }
  return null;
}

function normalizeQuestionRow(q, idx) {
  const parsedFeedback = safeJsonParse(q.feedback);
  const meta = q.metadata && typeof q.metadata === 'object' ? q.metadata : parsedFeedback?.questionMeta || {};
  const evaluation = parsedFeedback
    ? parsedFeedback.evaluation || (parsedFeedback.score !== undefined ? parsedFeedback : null)
    : q.score !== null && q.score !== undefined
      ? {
          score: Number(q.score),
          correctPoints: [],
          missingPoints: [],
          constructiveFeedback: '',
          improvedSampleAnswer: q.ideal_answer || '',
          ideal_answer: q.ideal_answer || ''
        }
      : null;

  return {
    id: q.id,
    questionOrder: Number(q.question_order || meta.questionOrder || idx + 1),
    questionType: q.question_type || meta.questionType || 'Technical',
    question: q.question_text,
    questionText: q.question_text,
    category: q.category || 'Technical',
    difficulty: q.difficulty || 'Medium',
    projectRef: meta.projectRef || null,
    expectedKeyPoints: Array.isArray(q.expected_key_points) ? q.expected_key_points : [],
    expected_answer_points: Array.isArray(q.expected_key_points) ? q.expected_key_points : [],
    codingProblem: meta.codingProblem || null,
    userAnswer: q.user_answer || null,
    user_answer: q.user_answer || null,
    score: q.score !== null && q.score !== undefined ? Number(q.score) : null,
    attemptCount: Number(q.attempt_count ?? meta.attemptCount ?? (q.user_answer ? 1 : 0)),
    evaluation,
    ai_evaluation: evaluation
  };
}

function formatSessionSummary(s) {
  const reportMeta = safeJsonParse(s.report_metadata) || {};
  return {
    id: s.id,
    role: s.target_role,
    targetRole: s.target_role,
    technology: s.technology,
    experienceLevel: s.experience_level || reportMeta.experienceLevel || 'Fresher',
    interviewType: s.interview_type || 'Technical',
    difficulty: s.difficulty || 'Medium',
    questionCount: Number(s.question_count || reportMeta.totalQuestions || 0),
    overallScore: Number(s.overall_score || 0),
    technicalScore: Number(s.technical_score || 0),
    communicationScore: Number(s.communication_score || 0),
    problemSolvingScore: Number(s.problem_solving_score ?? reportMeta.problemSolvingScore ?? 0),
    projectScore: s.project_score !== null && s.project_score !== undefined
      ? Number(s.project_score)
      : (reportMeta.projectScore ?? null),
    readinessAssessment: s.readiness_assessment || reportMeta.readinessAssessment?.level || null,
    status: s.status || 'In Progress',
    createdAt: s.created_at
  };
}

function buildPerformanceTrends(sessions = []) {
  const completed = sessions
    .filter((s) => s.status === 'Completed' && Number(s.overallScore) > 0)
    .slice()
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  if (completed.length === 0) {
    return {
      totalSessions: sessions.length,
      completedCount: 0,
      averageScore: 0,
      bestScore: 0,
      latestScore: 0,
      scoreDelta: 0,
      series: []
    };
  }

  const scores = completed.map((s) => Number(s.overallScore));
  const avg = Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1));
  const best = Math.max(...scores);
  const latest = scores[scores.length - 1];
  const prev = scores.length > 1 ? scores[scores.length - 2] : latest;
  const delta = Number((latest - prev).toFixed(1));

  return {
    totalSessions: sessions.length,
    completedCount: completed.length,
    averageScore: avg,
    bestScore: best,
    latestScore: latest,
    scoreDelta: delta,
    series: completed.slice(-8).map((s) => ({
      id: s.id,
      date: s.createdAt,
      role: s.role || s.targetRole,
      type: s.interviewType,
      score: Number(s.overallScore)
    }))
  };
}

// GET /api/interview or GET /api/interview/history
exports.getSessions = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    let dbSessions = [];
    let dbErrored = false;

    try {
      let query = supabaseClient
        .from('interview_sessions')
        .select('*')
        .order('created_at', { ascending: false });

      if (profileId && profileId !== userId) {
        query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
      } else {
        query = query.or(`user_id.eq.${userId},profile_id.eq.${userId}`);
      }

      const { data, error } = await query;
      if (error) {
        if (isMissingColumnError(error)) {
          let fallbackQuery = supabaseClient
            .from('interview_sessions')
            .select('*')
            .eq('profile_id', profileId || userId)
            .order('created_at', { ascending: false });
          const fbRes = await fallbackQuery;
          if (!fbRes.error && Array.isArray(fbRes.data)) {
            dbSessions = fbRes.data.map(formatSessionSummary);
          } else {
            dbErrored = true;
          }
        } else {
          dbErrored = true;
          console.warn('Supabase getSessions error:', error.message);
        }
      } else if (Array.isArray(data)) {
        dbSessions = data.map(formatSessionSummary);
      }
    } catch (e) {
      dbErrored = true;
      console.warn('Exception loading interview_sessions:', e.message);
    }

    const memMap = userSessionsStore.get(userId);
    const memSessions = memMap ? Array.from(memMap.values()).map((m) => ({
      id: m.id,
      role: m.targetRole || m.role,
      targetRole: m.targetRole || m.role,
      technology: m.technology,
      experienceLevel: m.experienceLevel || 'Fresher',
      interviewType: m.interviewType,
      difficulty: m.difficulty,
      questionCount: m.questions?.length || m.questionCount || 0,
      overallScore: Number(m.overallScore || 0),
      technicalScore: Number(m.reportCard?.technicalScore || 0),
      communicationScore: Number(m.reportCard?.communicationScore || 0),
      problemSolvingScore: Number(m.reportCard?.problemSolvingScore || 0),
      projectScore: m.reportCard?.projectScore ?? null,
      readinessAssessment: m.reportCard?.readinessAssessment?.level || null,
      status: m.status,
      createdAt: m.createdAt
    })) : [];

    // Prefer DB sessions; include memory-only fallback sessions not in DB
    const seenIds = new Set(dbSessions.map((s) => s.id));
    const sessions = [
      ...dbSessions,
      ...memSessions.filter((m) => !seenIds.has(m.id))
    ];

    const trends = buildPerformanceTrends(sessions);

    res.json({
      success: true,
      sessions,
      history: sessions,
      trends,
      warning: dbErrored && sessions.length === 0 ? 'Unable to reach interview history storage right now.' : undefined
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/interview/:sessionId
exports.getSessionById = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    let sessionData = null;

    try {
      const { data: sRecord } = await supabaseClient
        .from('interview_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (sRecord) {
        if (!isOwnedByUser(sRecord, profileId, userId)) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }

        const { data: qRecords } = await supabaseClient
          .from('interview_questions')
          .select('*')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });

        const questions = (qRecords || [])
          .map((q, idx) => normalizeQuestionRow(q, idx))
          .sort((a, b) => a.questionOrder - b.questionOrder);

        const summary = formatSessionSummary(sRecord);
        const reportMeta = safeJsonParse(sRecord.report_metadata) || {};
        const improvementPlan = safeJsonParse(sRecord.improvement_plan) || reportMeta.improvementPlan || [];

        const reportCard = sRecord.status === 'Completed'
          ? {
              overallScore: summary.overallScore,
              technicalScore: summary.technicalScore,
              communicationScore: summary.communicationScore,
              problemSolvingScore: summary.problemSolvingScore,
              projectScore: summary.projectScore,
              confidenceScore: Number(sRecord.confidence_score || summary.communicationScore),
              answeredCount: questions.filter((q) => q.score !== null).length,
              totalQuestions: questions.length,
              strongAreas: Array.isArray(sRecord.strong_areas) ? sRecord.strong_areas : [],
              weakAreas: Array.isArray(sRecord.weak_areas) ? sRecord.weak_areas : [],
              incorrectQuestions: Array.isArray(reportMeta.incorrectQuestions)
                ? reportMeta.incorrectQuestions
                : questions.filter((q) => q.score === null || q.score < 6).map((q) => ({
                    questionId: q.id,
                    questionOrder: q.questionOrder,
                    questionType: q.questionType,
                    questionText: q.questionText,
                    score: q.score ?? 0,
                    userAnswer: q.userAnswer || '(Not answered)',
                    missingPoints: q.evaluation?.missingPoints || [],
                    improvedSampleAnswer: q.evaluation?.improvedSampleAnswer || ''
                  })),
              improvementPlan: Array.isArray(improvementPlan) ? improvementPlan : [],
              readinessAssessment: reportMeta.readinessAssessment || (
                sRecord.readiness_assessment
                  ? { level: sRecord.readiness_assessment, summary: sRecord.summary_feedback || '' }
                  : null
              ),
              summaryFeedback: sRecord.summary_feedback || ''
            }
          : null;

        sessionData = {
          ...summary,
          summaryFeedback: sRecord.summary_feedback,
          reportCard,
          questions
        };
      }
    } catch (e) {
      console.warn('Notice fetching session from DB:', e.message);
    }

    if (!sessionData) {
      const memMatch = findMemorySessionOwner(sessionId);
      if (memMatch) {
        if (memMatch.ownerId !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }
        sessionData = memMatch.session;
      }
    }

    if (!sessionData) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    res.json({
      success: true,
      session: sessionData
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/interview/generate or POST /api/interview/start
exports.generateSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const {
      targetRole,
      role,
      experienceLevel,
      technology = 'React.js',
      difficulty = 'Medium',
      interviewType = 'Technical',
      questionCount = 5
    } = req.body;

    const finalRole = String(targetRole || role || 'Full Stack Developer').trim();
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    const context = await getCandidateContext(supabaseClient, userId);
    const finalExperience = String(experienceLevel || context.experience_level || 'Fresher').trim();
    const boundedCount = Math.min(10, Math.max(1, Number(questionCount) || 5));

    const generated = await aiService.generateInterviewQuestions({
      role: finalRole,
      experienceLevel: finalExperience,
      technology,
      difficulty,
      interviewType,
      questionCount: boundedCount,
      context
    });

    const fullSessionPayload = {
      user_id: userId,
      profile_id: profileId || userId,
      target_role: finalRole,
      technology,
      experience_level: finalExperience,
      interview_type: interviewType,
      difficulty,
      question_count: generated.questions.length,
      overall_score: 0.0,
      status: 'In Progress'
    };

    const legacySessionPayload = {
      profile_id: profileId || userId,
      target_role: finalRole,
      technology,
      interview_type: interviewType,
      overall_score: 0.0,
      status: 'In Progress'
    };

    let sessionRecord = null;
    let questionsData = [];

    try {
      let sRes = await supabaseClient
        .from('interview_sessions')
        .insert([fullSessionPayload])
        .select()
        .maybeSingle();

      if (sRes.error && isMissingColumnError(sRes.error)) {
        sRes = await supabaseClient
          .from('interview_sessions')
          .insert([legacySessionPayload])
          .select()
          .maybeSingle();
      }

      if (!sRes.error && sRes.data) {
        sessionRecord = sRes.data;

        const fullQuestionRows = generated.questions.map((q, idx) => ({
          session_id: sRes.data.id,
          question_order: q.questionOrder || idx + 1,
          question_type: q.questionType || 'Technical',
          question_text: q.questionText,
          category: q.category || technology,
          difficulty: q.difficulty || difficulty,
          expected_key_points: q.expectedKeyPoints || [],
          metadata: {
            questionOrder: q.questionOrder || idx + 1,
            questionType: q.questionType || 'Technical',
            projectRef: q.projectRef || null,
            codingProblem: q.codingProblem || null
          },
          feedback: JSON.stringify({
            questionMeta: {
              questionOrder: q.questionOrder || idx + 1,
              questionType: q.questionType || 'Technical',
              projectRef: q.projectRef || null,
              codingProblem: q.codingProblem || null
            }
          })
        }));

        let qRes = await supabaseClient.from('interview_questions').insert(fullQuestionRows).select();

        if (qRes.error && isMissingColumnError(qRes.error)) {
          const legacyQuestionRows = generated.questions.map((q, idx) => ({
            session_id: sRes.data.id,
            question_text: q.questionText,
            category: q.category || technology,
            difficulty: q.difficulty || difficulty,
            expected_key_points: q.expectedKeyPoints || [],
            feedback: JSON.stringify({
              questionMeta: {
                questionOrder: q.questionOrder || idx + 1,
                questionType: q.questionType || 'Technical',
                projectRef: q.projectRef || null,
                codingProblem: q.codingProblem || null
              }
            })
          }));
          qRes = await supabaseClient.from('interview_questions').insert(legacyQuestionRows).select();
        }

        if (!qRes.error && Array.isArray(qRes.data) && qRes.data.length > 0) {
          questionsData = qRes.data
            .map((q, idx) => normalizeQuestionRow(q, idx))
            .sort((a, b) => a.questionOrder - b.questionOrder);
        }
      } else if (sRes.error) {
        console.warn('Supabase interview_sessions insert notice:', sRes.error.message);
      }
    } catch (e) {
      console.warn('Exception inserting interview session:', e.message);
    }

    if (!sessionRecord) {
      sessionRecord = {
        id: 'session-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        created_at: new Date().toISOString(),
        ...fullSessionPayload
      };
      questionsData = generated.questions.map((q, idx) => ({
        id: 'q-' + Date.now() + '-' + (idx + 1),
        questionOrder: q.questionOrder || idx + 1,
        questionType: q.questionType || 'Technical',
        question: q.questionText,
        questionText: q.questionText,
        category: q.category || technology,
        difficulty: q.difficulty || difficulty,
        projectRef: q.projectRef || null,
        expectedKeyPoints: q.expectedKeyPoints || [],
        expected_answer_points: q.expectedKeyPoints || [],
        codingProblem: q.codingProblem || null,
        userAnswer: null,
        user_answer: null,
        score: null,
        attemptCount: 0,
        evaluation: null
      }));
    }

    const formattedSession = {
      id: sessionRecord.id,
      role: finalRole,
      targetRole: finalRole,
      technology,
      experienceLevel: finalExperience,
      interviewType,
      difficulty,
      questionCount: questionsData.length,
      overallScore: 0,
      status: 'In Progress',
      hasResumeContext: context.hasResumeAnalysis || context.projects.length > 0 || context.skills.length > 0,
      questions: questionsData,
      createdAt: sessionRecord.created_at || new Date().toISOString()
    };

    let memMap = userSessionsStore.get(userId);
    if (!memMap) {
      memMap = new Map();
      userSessionsStore.set(userId, memMap);
    }
    memMap.set(formattedSession.id, formattedSession);

    res.status(201).json({
      success: true,
      sessionId: formattedSession.id,
      session: formattedSession
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/interview/:sessionId/answer or POST /api/interview/evaluate
exports.evaluateAnswer = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const sessionId = req.params.sessionId || req.body.sessionId;
    const {
      questionId,
      questionText,
      userAnswer,
      role,
      technology,
      experienceLevel,
      questionType,
      expectedKeyPoints,
      codingProblem
    } = req.body;

    if (!String(userAnswer || '').trim() || (!questionText && !questionId)) {
      return res.status(400).json({ success: false, message: 'Question and answer are required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Ownership verification against DB and memory store
    let sessionMeta = null;
    if (sessionId) {
      try {
        const { data: sCheck } = await supabaseClient
          .from('interview_sessions')
          .select('*')
          .eq('id', sessionId)
          .maybeSingle();

        if (sCheck) {
          if (!isOwnedByUser(sCheck, profileId, userId)) {
            return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
          }
          sessionMeta = formatSessionSummary(sCheck);
        }
      } catch (e) {}

      const memMatch = findMemorySessionOwner(sessionId);
      if (memMatch) {
        if (memMatch.ownerId !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }
        if (!sessionMeta) sessionMeta = memMatch.session;
      }
    }

    // Lookup authoritative question details from DB or memory store
    let resolvedQuestion = null;
    if (questionId) {
      try {
        const { data: qRec } = await supabaseClient
          .from('interview_questions')
          .select('*')
          .eq('id', questionId)
          .maybeSingle();
        if (qRec) {
          resolvedQuestion = normalizeQuestionRow(qRec, 0);
        }
      } catch {}

      if (!resolvedQuestion && sessionId) {
        const memMap = userSessionsStore.get(userId);
        const memSession = memMap?.get(sessionId);
        resolvedQuestion = memSession?.questions?.find((q) => q.id === questionId) || null;
      }
    }

    const qText = resolvedQuestion?.questionText || questionText;
    if (!qText) {
      return res.status(400).json({ success: false, message: 'Unable to locate question text for evaluation.' });
    }

    const qType = resolvedQuestion?.questionType || questionType || 'Technical';
    const qCoding = resolvedQuestion?.codingProblem || codingProblem || null;
    const qKeyPoints = resolvedQuestion?.expectedKeyPoints?.length ? resolvedQuestion.expectedKeyPoints : (expectedKeyPoints || []);
    const nextAttemptCount = Number(resolvedQuestion?.attemptCount || 0) + 1;

    const context = await getCandidateContext(supabaseClient, userId);

    const evaluation = await aiService.evaluateInterviewAnswer({
      questionText: qText,
      userAnswer: String(userAnswer).trim(),
      role: sessionMeta?.role || role || 'Software Developer',
      technology: sessionMeta?.technology || technology || '',
      experienceLevel: sessionMeta?.experienceLevel || experienceLevel || context.experience_level || 'Fresher',
      questionType: qType,
      expectedKeyPoints: qKeyPoints,
      codingProblem: qCoding,
      context
    });

    const persistedFeedback = JSON.stringify({
      evaluation,
      questionMeta: {
        questionOrder: resolvedQuestion?.questionOrder || 1,
        questionType: qType,
        projectRef: resolvedQuestion?.projectRef || null,
        codingProblem: qCoding,
        attemptCount: nextAttemptCount
      }
    });

    if (questionId) {
      try {
        let uRes = await supabaseClient
          .from('interview_questions')
          .update({
            user_answer: String(userAnswer).trim(),
            score: evaluation.score,
            feedback: persistedFeedback,
            ideal_answer: evaluation.improvedSampleAnswer || evaluation.ideal_answer,
            attempt_count: nextAttemptCount
          })
          .eq('id', questionId);

        if (uRes.error && isMissingColumnError(uRes.error)) {
          await supabaseClient
            .from('interview_questions')
            .update({
              user_answer: String(userAnswer).trim(),
              score: evaluation.score,
              feedback: persistedFeedback,
              ideal_answer: evaluation.improvedSampleAnswer || evaluation.ideal_answer
            })
            .eq('id', questionId);
        }
      } catch (e) {
        console.warn('Notice saving question answer:', e.message);
      }
    }

    if (sessionId) {
      const memMap = userSessionsStore.get(userId);
      if (memMap && memMap.has(sessionId)) {
        const memSession = memMap.get(sessionId);
        if (Array.isArray(memSession.questions)) {
          memSession.questions = memSession.questions.map((q) =>
            q.id === questionId || q.questionText === qText
              ? {
                  ...q,
                  userAnswer: String(userAnswer).trim(),
                  user_answer: String(userAnswer).trim(),
                  score: evaluation.score,
                  attemptCount: nextAttemptCount,
                  evaluation,
                  ai_evaluation: evaluation
                }
              : q
          );
        }
        memMap.set(sessionId, memSession);
      }
    }

    res.json({
      success: true,
      attemptCount: nextAttemptCount,
      evaluation
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/interview/:sessionId/finish or POST /api/interview/finish
exports.finishSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const sessionId = req.params.sessionId || req.body.sessionId;
    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'Interview session ID is required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    let sessionMeta = null;
    let questions = [];

    try {
      const { data: sCheck } = await supabaseClient
        .from('interview_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (sCheck) {
        if (!isOwnedByUser(sCheck, profileId, userId)) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }
        sessionMeta = formatSessionSummary(sCheck);

        const { data: qData } = await supabaseClient
          .from('interview_questions')
          .select('*')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });

        if (Array.isArray(qData)) {
          questions = qData
            .map((q, idx) => normalizeQuestionRow(q, idx))
            .sort((a, b) => a.questionOrder - b.questionOrder);
        }
      }
    } catch (e) {}

    const memMatch = findMemorySessionOwner(sessionId);
    if (memMatch) {
      if (memMatch.ownerId !== userId) {
        return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
      }
      if (!sessionMeta) sessionMeta = memMatch.session;
      if (questions.length === 0 && Array.isArray(memMatch.session.questions)) {
        questions = memMatch.session.questions;
      }
    }

    if (!sessionMeta) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    const answeredQs = questions.filter((q) => q.score !== null && q.score !== undefined);
    if (answeredQs.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Answer at least one question before generating your final interview report.'
      });
    }

    const reportCard = await aiService.generateInterviewFinalReport({
      role: sessionMeta.role || sessionMeta.targetRole,
      technology: sessionMeta.technology,
      experienceLevel: sessionMeta.experienceLevel || 'Fresher',
      interviewType: sessionMeta.interviewType,
      difficulty: sessionMeta.difficulty,
      questions
    });

    try {
      const fullUpdate = {
        status: 'Completed',
        overall_score: reportCard.overallScore,
        technical_score: reportCard.technicalScore,
        communication_score: reportCard.communicationScore,
        confidence_score: reportCard.confidenceScore,
        problem_solving_score: reportCard.problemSolvingScore,
        project_score: reportCard.projectScore,
        readiness_assessment: reportCard.readinessAssessment?.level || null,
        improvement_plan: reportCard.improvementPlan,
        report_metadata: {
          experienceLevel: sessionMeta.experienceLevel,
          totalQuestions: reportCard.totalQuestions,
          problemSolvingScore: reportCard.problemSolvingScore,
          projectScore: reportCard.projectScore,
          readinessAssessment: reportCard.readinessAssessment,
          incorrectQuestions: reportCard.incorrectQuestions,
          improvementPlan: reportCard.improvementPlan
        },
        summary_feedback: reportCard.summaryFeedback,
        strong_areas: reportCard.strongAreas,
        weak_areas: reportCard.weakAreas,
        updated_at: new Date().toISOString()
      };

      let uRes = await supabaseClient
        .from('interview_sessions')
        .update(fullUpdate)
        .eq('id', sessionId);

      if (uRes.error && isMissingColumnError(uRes.error)) {
        await supabaseClient
          .from('interview_sessions')
          .update({
            status: 'Completed',
            overall_score: reportCard.overallScore,
            technical_score: reportCard.technicalScore,
            communication_score: reportCard.communicationScore,
            confidence_score: reportCard.confidenceScore,
            summary_feedback: reportCard.summaryFeedback,
            strong_areas: reportCard.strongAreas,
            weak_areas: reportCard.weakAreas
          })
          .eq('id', sessionId);
      }
    } catch (e) {
      console.warn('Notice saving finished interview session:', e.message);
    }

    const memMap = userSessionsStore.get(userId);
    if (memMap && memMap.has(sessionId)) {
      const memS = memMap.get(sessionId);
      memS.status = 'Completed';
      memS.overallScore = reportCard.overallScore;
      memS.reportCard = reportCard;
      memMap.set(sessionId, memS);
    }

    res.json({
      success: true,
      reportCard
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/interview/:sessionId
exports.deleteSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { sessionId } = req.params;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    const memMatch = findMemorySessionOwner(sessionId);
    if (memMatch && memMatch.ownerId !== userId) {
      return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
    }

    try {
      const { data: sCheck } = await supabaseClient
        .from('interview_sessions')
        .select('profile_id, user_id')
        .eq('id', sessionId)
        .maybeSingle();

      if (sCheck && !isOwnedByUser(sCheck, profileId, userId)) {
        return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
      }

      await supabaseClient.from('interview_questions').delete().eq('session_id', sessionId);

      let query = supabaseClient.from('interview_sessions').delete().eq('id', sessionId);
      if (profileId && profileId !== userId) {
        query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
      } else {
        query = query.or(`user_id.eq.${userId},profile_id.eq.${userId}`);
      }
      const delRes = await query;
      if (delRes.error && isMissingColumnError(delRes.error)) {
        await supabaseClient
          .from('interview_sessions')
          .delete()
          .eq('id', sessionId)
          .eq('profile_id', profileId || userId);
      }
    } catch (e) {
      console.warn('Notice deleting interview session:', e.message);
    }

    const memMap = userSessionsStore.get(userId);
    if (memMap) {
      memMap.delete(sessionId);
    }

    res.json({
      success: true,
      message: 'Interview session deleted successfully.'
    });
  } catch (err) {
    next(err);
  }
};
