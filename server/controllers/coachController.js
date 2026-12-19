const { createUserClient } = require('../config/supabaseUserClient');
const { supabase: defaultSupabase } = require('../config/supabase');
const aiService = require('../services/aiService');

// Secondary in-memory store keyed strictly by userId (with session owner tracking)
const userSessionsStore = new Map(); // Map<userId, Array<Session>>
const sessionMessagesStore = new Map(); // Map<sessionId, { ownerId: string, messages: Array<Message> }>

function getSupabaseForUser(req) {
  return req.accessToken ? createUserClient(req.accessToken) : defaultSupabase;
}

// Fetch candidate profile ID for foreign key reference
async function getProfileId(supabaseClient, userId) {
  if (!userId) return null;
  try {
    const { data: profile } = await supabaseClient.from('profiles').select('id').eq('user_id', userId).maybeSingle();
    return profile?.id || userId;
  } catch (e) {
    return userId;
  }
}

// Gather authentic candidate context (never injects fake skills or fake qualifications)
async function getCandidateContext(supabaseClient, userId) {
  if (!userId) {
    return {
      profile: {},
      skills: [],
      user_skills: [],
      resume_analysis: {},
      hasResumeAnalysis: false,
      experience_level: 'Not specified',
      preferred_roles: [],
      preferred_locations: [],
      education: [],
      projects: [],
      experience: [],
      applications: []
    };
  }

  try {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    const profileId = profile?.id;

    const [skillsRes, analysisRes, eduRes, projRes, expRes, appRes] = await Promise.allSettled([
      profileId ? supabaseClient.from('user_skills').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      supabaseClient.from('resume_analysis').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle(),
      profileId ? supabaseClient.from('education').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('projects').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId ? supabaseClient.from('experience').select('*').eq('profile_id', profileId) : Promise.resolve({ data: [] }),
      profileId
        ? supabaseClient.from('applications').select('*').or(`user_id.eq.${userId},profile_id.eq.${profileId}`)
        : supabaseClient.from('applications').select('*').eq('user_id', userId)
    ]);

    const userSkills = skillsRes.status === 'fulfilled' && skillsRes.value?.data ? skillsRes.value.data : [];
    const resumeAnalysis = analysisRes.status === 'fulfilled' && analysisRes.value?.data ? analysisRes.value.data : null;
    const educationRows = eduRes.status === 'fulfilled' && eduRes.value?.data ? eduRes.value.data : [];
    const projectRows = projRes.status === 'fulfilled' && projRes.value?.data ? projRes.value.data : [];
    const experienceRows = expRes.status === 'fulfilled' && expRes.value?.data ? expRes.value.data : [];
    const applications = appRes.status === 'fulfilled' && appRes.value?.data ? appRes.value.data : [];

    const hasResumeAnalysis = Boolean(
      resumeAnalysis &&
      (resumeAnalysis.id || resumeAnalysis.overall_score !== undefined)
    );

    const profileSkills = Array.isArray(profile?.preferred_technologies)
      ? profile.preferred_technologies
      : (Array.isArray(profile?.skills) ? profile.skills : []);
    const userSkillsList = userSkills.map(s => s.skill_name || s.name).filter(Boolean);
    const resumeTechSkills = Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : [];
    const resumeAllSkills = Array.isArray(resumeAnalysis?.skills) ? resumeAnalysis.skills : [];
    const combinedSkills = [...new Set([...profileSkills, ...userSkillsList, ...resumeTechSkills, ...resumeAllSkills].filter(Boolean))];

    const resumeProjects = Array.isArray(resumeAnalysis?.projects) ? resumeAnalysis.projects : [];
    const resumeEducation = Array.isArray(resumeAnalysis?.education) ? resumeAnalysis.education : [];
    const resumeExperience = Array.isArray(resumeAnalysis?.experience) ? resumeAnalysis.experience : [];

    return {
      profile: profile || {},
      skills: combinedSkills,
      user_skills: userSkills,
      resume_analysis: resumeAnalysis || {},
      hasResumeAnalysis,
      experience_level: profile?.experience_level || 'Not specified',
      preferred_roles: Array.isArray(profile?.preferred_roles) ? profile.preferred_roles : [],
      preferred_locations: Array.isArray(profile?.preferred_locations) ? profile.preferred_locations : [],
      education: educationRows.length > 0 ? educationRows : resumeEducation,
      projects: projectRows.length > 0 ? projectRows : resumeProjects,
      experience: experienceRows.length > 0 ? experienceRows : resumeExperience,
      applications
    };
  } catch (err) {
    console.warn('Notice assembling candidate context:', err);
    return {
      profile: {},
      skills: [],
      user_skills: [],
      resume_analysis: {},
      hasResumeAnalysis: false,
      preferred_roles: [],
      preferred_locations: [],
      education: [],
      projects: [],
      experience: [],
      applications: []
    };
  }
}

// GET /sessions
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
      let query = supabaseClient.from('career_chat_sessions').select('*').order('created_at', { ascending: false });
      if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        sessions = data;
      } else {
        sessions = userSessionsStore.get(userId) || [];
      }
    } catch (e) {
      sessions = userSessionsStore.get(userId) || [];
    }

    res.json({
      success: true,
      sessions
    });
  } catch (err) {
    next(err);
  }
};

// POST /sessions
exports.createSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { title = 'Career Guidance' } = req.body;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    const payload = {
      profile_id: profileId || userId,
      title: (title || 'Career Guidance').trim()
    };

    let session = null;
    try {
      const { data, error } = await supabaseClient
        .from('career_chat_sessions')
        .insert([payload])
        .select()
        .maybeSingle();

      if (!error && data) {
        session = data;
      }
    } catch (e) {}

    if (!session) {
      session = {
        id: 'session-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        created_at: new Date().toISOString(),
        ...payload
      };
    }

    // Save in user memory store backup
    const list = userSessionsStore.get(userId) || [];
    list.unshift(session);
    userSessionsStore.set(userId, list);

    res.status(201).json({
      success: true,
      session
    });
  } catch (err) {
    next(err);
  }
};

// GET /sessions/:sessionId/messages
exports.getSessionMessages = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Verify session ownership
    let sessionBelongsToUser = false;
    try {
      const { data: session } = await supabaseClient
        .from('career_chat_sessions')
        .select('profile_id')
        .eq('id', sessionId)
        .maybeSingle();

      if (session) {
        if (session.profile_id === profileId || session.profile_id === userId) {
          sessionBelongsToUser = true;
        }
      } else {
        const memorySessions = userSessionsStore.get(userId) || [];
        if (memorySessions.some(s => String(s.id) === String(sessionId))) {
          sessionBelongsToUser = true;
        }
      }
    } catch (e) {}

    if (!sessionBelongsToUser) {
      const memorySessions = userSessionsStore.get(userId) || [];
      sessionBelongsToUser = memorySessions.some(s => String(s.id) === String(sessionId));
    }

    if (!sessionBelongsToUser) {
      return res.status(403).json({ success: false, message: 'Access denied to this chat session.' });
    }

    let messages = [];
    try {
      const { data, error } = await supabaseClient
        .from('career_chat_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      if (!error && Array.isArray(data)) {
        messages = data;
      } else {
        const mem = sessionMessagesStore.get(sessionId);
        messages = mem && mem.ownerId === userId ? mem.messages : [];
      }
    } catch (e) {
      const mem = sessionMessagesStore.get(sessionId);
      messages = mem && mem.ownerId === userId ? mem.messages : [];
    }

    res.json({
      success: true,
      messages
    });
  } catch (err) {
    next(err);
  }
};

// POST /sessions/:sessionId/messages
exports.createSessionMessage = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { message, messages: inputMessages } = req.body;
    const text = message || (inputMessages && inputMessages.length ? inputMessages[inputMessages.length - 1].message : '') || '';

    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Message content is required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Verify session ownership
    let sessionRecord = null;
    try {
      const { data } = await supabaseClient
        .from('career_chat_sessions')
        .select('*')
        .eq('id', sessionId)
        .maybeSingle();

      if (data && (data.profile_id === profileId || data.profile_id === userId)) {
        sessionRecord = data;
      }
    } catch (e) {}

    if (!sessionRecord) {
      const memorySessions = userSessionsStore.get(userId) || [];
      sessionRecord = memorySessions.find(s => String(s.id) === String(sessionId));
    }

    if (!sessionRecord) {
      return res.status(403).json({ success: false, message: 'Access denied or chat session not found.' });
    }

    // Save user message to database
    const userMsgPayload = {
      session_id: sessionId,
      sender: 'user',
      message: text.trim(),
      created_at: new Date().toISOString()
    };

    let userMsg = null;
    try {
      const { data, error } = await supabaseClient
        .from('career_chat_messages')
        .insert([userMsgPayload])
        .select()
        .maybeSingle();

      if (!error && data) userMsg = data;
    } catch (e) {}

    if (!userMsg) {
      userMsg = { id: 'msg-' + Date.now() + '-user', ...userMsgPayload };
    }

    const existingMem = sessionMessagesStore.get(sessionId);
    const memoryMsgs = existingMem && existingMem.ownerId === userId ? [...existingMem.messages] : [];
    memoryMsgs.push(userMsg);

    // Get chat history for AI context
    let history = [];
    try {
      const { data } = await supabaseClient
        .from('career_chat_messages')
        .select('*')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true });

      if (Array.isArray(data) && data.length > 0) {
        history = data;
      } else {
        history = memoryMsgs;
      }
    } catch (e) {
      history = memoryMsgs;
    }

    // Gather authentic candidate context
    const context = await getCandidateContext(supabaseClient, userId);

    // Generate structured Groq AI response (errors propagate clearly to client with retry)
    const aiReplyObj = await aiService.chatWithCareerCoach(history, context);
    const aiText = aiReplyObj.message;
    const aiMetadata = aiReplyObj.structured ? { structured: aiReplyObj.structured } : null;

    // Save AI message & structured metadata to database
    const aiMsgPayload = {
      session_id: sessionId,
      sender: 'ai',
      message: aiText,
      metadata: aiMetadata,
      created_at: new Date().toISOString()
    };

    let aiMsg = null;
    try {
      const { data, error } = await supabaseClient
        .from('career_chat_messages')
        .insert([aiMsgPayload])
        .select()
        .maybeSingle();

      if (!error && data) aiMsg = data;
    } catch (e) {}

    if (!aiMsg) {
      aiMsg = { id: 'msg-' + Date.now() + '-ai', ...aiMsgPayload };
    }

    memoryMsgs.push(aiMsg);
    sessionMessagesStore.set(sessionId, { ownerId: userId, messages: memoryMsgs });

    // Update session title if default
    if (sessionRecord.title === 'Career Guidance' || sessionRecord.title === 'New Chat') {
      const newTitle = text.trim().length > 30 ? text.trim().substring(0, 30) + '...' : text.trim();
      try {
        await supabaseClient.from('career_chat_sessions').update({ title: newTitle }).eq('id', sessionId);
      } catch (e) {}
      sessionRecord.title = newTitle;
    }

    res.status(201).json({
      success: true,
      userMessage: userMsg,
      reply: aiMsg
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /sessions/:sessionId
exports.deleteSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Verify ownership before deleting messages or session
    let ownedInDb = false;
    try {
      const { data: session } = await supabaseClient
        .from('career_chat_sessions')
        .select('id, profile_id')
        .eq('id', sessionId)
        .maybeSingle();

      if (session) {
        if (session.profile_id !== profileId && session.profile_id !== userId) {
          return res.status(403).json({ success: false, message: 'Access denied to delete this chat session.' });
        }
        ownedInDb = true;
      }
    } catch (e) {}

    const memSessions = userSessionsStore.get(userId) || [];
    const ownedInMem = memSessions.some(s => String(s.id) === String(sessionId));

    if (!ownedInDb && !ownedInMem) {
      return res.status(404).json({ success: false, message: 'Chat session not found or access denied.' });
    }

    if (ownedInDb) {
      try {
        await supabaseClient.from('career_chat_messages').delete().eq('session_id', sessionId);
        let query = supabaseClient.from('career_chat_sessions').delete().eq('id', sessionId);
        if (profileId && profileId !== userId) {
          query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
        } else {
          query = query.eq('profile_id', profileId || userId);
        }
        await query;
      } catch (e) {}
    }

    userSessionsStore.set(userId, memSessions.filter(s => String(s.id) !== String(sessionId)));
    const memEntry = sessionMessagesStore.get(sessionId);
    if (!memEntry || memEntry.ownerId === userId) {
      sessionMessagesStore.delete(sessionId);
    }

    res.json({
      success: true,
      message: 'Chat session deleted successfully.'
    });
  } catch (err) {
    next(err);
  }
};

// Legacy single-endpoint fallback
exports.chatWithCoach = async (req, res, next) => {
  try {
    const { messages } = req.body;
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const supabaseClient = getSupabaseForUser(req);
    const context = await getCandidateContext(supabaseClient, userId);

    const aiReplyObj = await aiService.chatWithCareerCoach(messages || [], context);

    res.json({
      success: true,
      reply: {
        id: 'msg-' + Date.now(),
        sender: 'ai',
        message: aiReplyObj.message,
        metadata: aiReplyObj.structured ? { structured: aiReplyObj.structured } : null,
        timestamp: new Date().toISOString()
      }
    });
  } catch (err) {
    next(err);
  }
};

