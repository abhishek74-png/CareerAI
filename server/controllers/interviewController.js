const { createClient } = require('@supabase/supabase-js');
const defaultSupabase = require('../config/supabase');
const env = require('../config/env');
const aiService = require('../services/aiService');

// Secondary in-memory store for interview sessions per user
const userSessionsStore = new Map(); // Map<userId, Map<sessionId, Session>>

function getSupabaseForUser(req) {
  const token = req.headers.authorization?.split(' ')[1] || req.user?.token;
  if (token && env.SUPABASE_URL && env.SUPABASE_ANON_KEY && !env.SUPABASE_URL.includes('mock')) {
    try {
      return createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } }
      });
    } catch (e) {
      return defaultSupabase;
    }
  }
  return defaultSupabase;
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
      profile: { full_name: 'Candidate' },
      skills: ['React', 'Node.js', 'JavaScript', 'PostgreSQL', 'Tailwind CSS'],
      resume_analysis: { missing_skills: ['Docker', 'AWS', 'TypeScript'] },
      experience_level: 'Fresh Graduate',
      preferred_roles: ['Full Stack Developer', 'Frontend Developer']
    };
  }

  try {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    const profileId = profile?.id;

    const [skillsRes, analysisRes, eduRes, projRes, expRes] = await Promise.allSettled([
      profileId ? supabaseClient.from('user_skills').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      supabaseClient.from('resume_analysis').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      profileId ? supabaseClient.from('education').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('projects').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('experience').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] })
    ]);

    const userSkills = skillsRes.status === 'fulfilled' && skillsRes.value?.data ? skillsRes.value.data : [];
    const resumeAnalysis = analysisRes.status === 'fulfilled' && analysisRes.value?.data ? analysisRes.value.data : null;
    const education = eduRes.status === 'fulfilled' && eduRes.value?.data ? eduRes.value.data : [];
    const projects = projRes.status === 'fulfilled' && projRes.value?.data ? projRes.value.data : [];
    const experience = expRes.status === 'fulfilled' && expRes.value?.data ? expRes.value.data : [];

    const profileSkills = profile?.preferred_technologies || profile?.skills || [];
    const userSkillsList = userSkills.map(s => s.skill_name || s.name).filter(Boolean);
    const resumeSkillsList = Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : [];
    const combinedSkills = [...new Set([...profileSkills, ...userSkillsList, ...resumeSkillsList])];

    return {
      profile: profile || {},
      skills: combinedSkills.length > 0 ? combinedSkills : ['React', 'Node.js', 'JavaScript', 'PostgreSQL'],
      user_skills: userSkills,
      resume_analysis: resumeAnalysis || {},
      experience_level: profile?.experience_level || 'Fresh Graduate',
      preferred_roles: profile?.preferred_roles || ['Full Stack Developer', 'Frontend Developer'],
      education,
      projects,
      experience
    };
  } catch (err) {
    console.warn('Notice assembling candidate context:', err);
    return {
      profile: { full_name: 'Candidate' },
      skills: ['React', 'Node.js', 'JavaScript', 'PostgreSQL']
    };
  }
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
    let sessions = [];

    try {
      let query = supabaseClient.from('interview_sessions').select('*').order('created_at', { ascending: false });
      if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        sessions = data.map(s => ({
          id: s.id,
          role: s.target_role,
          targetRole: s.target_role,
          technology: s.technology,
          interviewType: s.interview_type,
          difficulty: s.difficulty || 'Intermediate',
          overallScore: s.overall_score || 0,
          status: s.status,
          createdAt: s.created_at
        }));
      }
    } catch (e) {}

    if (sessions.length === 0) {
      const memMap = userSessionsStore.get(userId);
      if (memMap) {
        sessions = Array.from(memMap.values());
      }
    }

    res.json({
      success: true,
      sessions,
      history: sessions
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
      const { data: sRecord, error: sErr } = await supabaseClient
        .from('interview_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (sRecord) {
        // Ownership check
        if (sRecord.profile_id !== profileId && sRecord.profile_id !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }

        const { data: qRecords } = await supabaseClient
          .from('interview_questions')
          .select('*')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true });

        sessionData = {
          id: sRecord.id,
          role: sRecord.target_role,
          targetRole: sRecord.target_role,
          technology: sRecord.technology,
          interviewType: sRecord.interview_type,
          difficulty: sRecord.difficulty || 'Intermediate',
          overallScore: sRecord.overall_score || 0,
          status: sRecord.status,
          summaryFeedback: sRecord.summary_feedback,
          createdAt: sRecord.created_at,
          questions: (qRecords || []).map(q => ({
            id: q.id,
            questionText: q.question_text,
            category: q.category,
            difficulty: q.difficulty,
            expectedKeyPoints: q.expected_key_points || [],
            userAnswer: q.user_answer,
            score: q.score,
            evaluation: q.feedback ? (typeof q.feedback === 'string' && q.feedback.startsWith('{') ? JSON.parse(q.feedback) : { score: q.score, idealAnswer: q.ideal_answer }) : null
          }))
        };
      }
    } catch (e) {}

    if (!sessionData) {
      const memMap = userSessionsStore.get(userId);
      if (memMap && memMap.has(sessionId)) {
        sessionData = memMap.get(sessionId);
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

    const { targetRole, role, technology = 'React', difficulty = 'Intermediate', interviewType = 'Technical', questionCount = 5 } = req.body;
    const finalRole = targetRole || role || 'Full Stack Developer';
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    const context = await getCandidateContext(supabaseClient, userId);

    const generated = await aiService.generateInterviewQuestions(finalRole, technology, difficulty, interviewType, context, questionCount);

    const sPayload = {
      profile_id: profileId || userId,
      target_role: finalRole,
      technology,
      interview_type: interviewType,
      difficulty,
      overall_score: 0.0,
      status: 'In Progress'
    };

    let sessionRecord = null;
    let questionsData = [];

    try {
      const { data: sData, error: sErr } = await supabaseClient
        .from('interview_sessions')
        .insert([sPayload])
        .select()
        .maybeSingle();

      if (!sErr && sData) {
        sessionRecord = sData;

        const qRows = (generated.questions || []).map(q => ({
          session_id: sData.id,
          question_text: q.questionText,
          category: q.category || technology,
          difficulty: q.difficulty || difficulty,
          expected_key_points: q.expectedKeyPoints || []
        }));

        if (qRows.length > 0) {
          const { data: qInserted } = await supabaseClient.from('interview_questions').insert(qRows).select();
          if (Array.isArray(qInserted) && qInserted.length > 0) {
            questionsData = qInserted.map(q => ({
              id: q.id,
              questionText: q.question_text,
              category: q.category,
              difficulty: q.difficulty,
              expectedKeyPoints: q.expected_key_points || []
            }));
          }
        }
      }
    } catch (e) {}

    if (!sessionRecord) {
      sessionRecord = {
        id: 'session-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        created_at: new Date().toISOString(),
        ...sPayload
      };
      questionsData = (generated.questions || []).map((q, idx) => ({
        id: 'q-' + Date.now() + '-' + idx,
        questionText: q.questionText,
        category: q.category || technology,
        difficulty: q.difficulty || difficulty,
        expectedKeyPoints: q.expectedKeyPoints || []
      }));
    }

    const formattedSession = {
      id: sessionRecord.id,
      role: finalRole,
      targetRole: finalRole,
      technology,
      interviewType,
      difficulty,
      overallScore: 0,
      status: 'In Progress',
      questions: questionsData,
      createdAt: sessionRecord.created_at || new Date().toISOString()
    };

    // Save to user memory store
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
    const { questionId, questionText, userAnswer, role } = req.body;

    if (!userAnswer || (!questionText && !questionId)) {
      return res.status(400).json({ success: false, message: 'Question and answer are required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    const context = await getCandidateContext(supabaseClient, userId);

    // Verify session ownership if sessionId provided
    if (sessionId) {
      try {
        const { data: sCheck } = await supabaseClient
          .from('interview_sessions')
          .select('profile_id')
          .eq('id', sessionId)
          .maybeSingle();

        if (sCheck && sCheck.profile_id !== profileId && sCheck.profile_id !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }
      } catch (e) {}
    }

    const qText = questionText || 'Technical Question';
    const evaluation = await aiService.evaluateInterviewAnswer(qText, userAnswer, role || 'Software Developer', context);

    // Persist answer in Supabase DB if questionId or sessionId available
    try {
      if (questionId) {
        await supabaseClient
          .from('interview_questions')
          .update({
            user_answer: userAnswer,
            score: evaluation.score,
            feedback: JSON.stringify(evaluation),
            ideal_answer: evaluation.idealAnswer
          })
          .eq('id', questionId);
      }
    } catch (e) {}

    // Update memory store
    if (sessionId) {
      const memMap = userSessionsStore.get(userId);
      if (memMap && memMap.has(sessionId)) {
        const memSession = memMap.get(sessionId);
        if (!memSession.answers) memSession.answers = [];
        memSession.answers.push({ questionId, questionText: qText, userAnswer, evaluation });
        memMap.set(sessionId, memSession);
      }
    }

    res.json({
      success: true,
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
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    if (sessionId) {
      try {
        const { data: sCheck } = await supabaseClient
          .from('interview_sessions')
          .select('profile_id')
          .eq('id', sessionId)
          .maybeSingle();

        if (sCheck && sCheck.profile_id !== profileId && sCheck.profile_id !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
        }
      } catch (e) {}
    }

    let avgScore = 8.4;
    let scoresList = [];

    if (sessionId) {
      try {
        const { data: qData } = await supabaseClient
          .from('interview_questions')
          .select('score')
          .eq('session_id', sessionId);

        if (Array.isArray(qData)) {
          scoresList = qData.map(q => Number(q.score)).filter(s => !isNaN(s) && s > 0);
        }
      } catch (e) {}
    }

    if (scoresList.length > 0) {
      avgScore = Number((scoresList.reduce((a, b) => a + b, 0) / scoresList.length).toFixed(1));
    }

    const reportCard = {
      overallScore: avgScore,
      technicalScore: Number(Math.min(10, avgScore + 0.2).toFixed(1)),
      communicationScore: Number(Math.max(5, avgScore - 0.1).toFixed(1)),
      confidenceScore: Number(avgScore.toFixed(1)),
      strongAreas: ['Core Concepts', 'Structured Problem Solving', 'Clear Terminology'],
      weakAreas: ['Edge Case Error Handling', 'Performance Optimization under Load'],
      summaryFeedback: `Interview completed with an overall score of ${avgScore}/10. Keep building full-stack projects to strengthen technical edge case explanations.`
    };

    if (sessionId) {
      try {
        await supabaseClient
          .from('interview_sessions')
          .update({
            status: 'Completed',
            overall_score: avgScore,
            technical_score: reportCard.technicalScore,
            communication_score: reportCard.communicationScore,
            confidence_score: reportCard.confidenceScore,
            summary_feedback: reportCard.summaryFeedback,
            strong_areas: reportCard.strongAreas,
            weak_areas: reportCard.weakAreas
          })
          .eq('id', sessionId);
      } catch (e) {}

      const memMap = userSessionsStore.get(userId);
      if (memMap && memMap.has(sessionId)) {
        const memS = memMap.get(sessionId);
        memS.status = 'Completed';
        memS.overallScore = avgScore;
        memS.reportCard = reportCard;
        memMap.set(sessionId, memS);
      }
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

    try {
      const { data: sCheck } = await supabaseClient
        .from('interview_sessions')
        .select('profile_id')
        .eq('id', sessionId)
        .maybeSingle();

      if (sCheck && sCheck.profile_id !== profileId && sCheck.profile_id !== userId) {
        return res.status(403).json({ success: false, message: 'Access denied to this interview session.' });
      }

      await supabaseClient.from('interview_questions').delete().eq('session_id', sessionId);
      let query = supabaseClient.from('interview_sessions').delete().eq('id', sessionId);
      if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }
      await query;
    } catch (e) {}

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

