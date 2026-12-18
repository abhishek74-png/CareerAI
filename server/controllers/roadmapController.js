const { createClient } = require('@supabase/supabase-js');
const defaultSupabase = require('../config/supabase');
const env = require('../config/env');
const aiService = require('../services/aiService');

// Secondary in-memory store for roadmaps per user
const userRoadmapsStore = new Map(); // Map<userId, Roadmap>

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

// Helper to format DB roadmap record into UI structure
function buildUIWeeksFromItems(items = []) {
  const weeksMap = new Map();
  items.forEach(item => {
    const wNum = item.week_number || 1;
    if (!weeksMap.has(wNum)) {
      weeksMap.set(wNum, {
        weekNumber: wNum,
        topic: item.topic || `Week ${wNum} Modules`,
        description: item.description?.split(':')[1]?.trim() || item.description || '',
        estimatedHours: item.estimated_hours || 10,
        priority: item.priority || 'High',
        items: []
      });
    }
    const weekObj = weeksMap.get(wNum);
    const titlePart = item.description?.includes(':') ? item.description.split(':')[0] : item.topic;
    const descPart = item.description?.includes(':') ? item.description.split(':').slice(1).join(':').trim() : item.description;

    weekObj.items.push({
      id: item.id,
      title: titlePart || item.topic,
      description: descPart || '',
      isCompleted: Boolean(item.is_completed)
    });
  });

  return Array.from(weeksMap.values());
}

// GET /api/learning-roadmaps or GET /api/roadmap or GET /api/learning-roadmaps/:id
exports.getRoadmap = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    let roadmapData = null;

    if (req.params.id) {
      // Check ownership if specific ID requested
      let isOwner = false;
      try {
        const { data: record } = await supabaseClient
          .from('learning_roadmaps')
          .select('profile_id')
          .eq('id', req.params.id)
          .maybeSingle();

        if (record) {
          if (record.profile_id === profileId || record.profile_id === userId) {
            isOwner = true;
          }
        }
      } catch (e) {}

      if (!isOwner) {
        const mem = userRoadmapsStore.get(userId);
        if (mem && String(mem.id) === String(req.params.id)) {
          isOwner = true;
        }
      }

      if (!isOwner) {
        return res.status(403).json({ success: false, message: 'Access denied to this learning roadmap.' });
      }
    }

    try {
      let query = supabaseClient.from('learning_roadmaps').select('*').order('created_at', { ascending: false });
      if (req.params.id) {
        query = query.eq('id', req.params.id);
      } else if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }

      const { data: roadmaps, error } = await query;
      if (!error && Array.isArray(roadmaps) && roadmaps.length > 0) {
        const roadmapRecord = roadmaps[0];
        const { data: items, error: itemsErr } = await supabaseClient
          .from('roadmap_items')
          .select('*')
          .eq('roadmap_id', roadmapRecord.id)
          .order('week_number', { ascending: true })
          .order('created_at', { ascending: true });

        if (!itemsErr && Array.isArray(items) && items.length > 0) {
          roadmapData = {
            id: roadmapRecord.id,
            title: roadmapRecord.title,
            description: roadmapRecord.description,
            targetRole: roadmapRecord.target_role,
            durationWeeks: roadmapRecord.duration_weeks,
            weeks: buildUIWeeksFromItems(items)
          };
        }
      }
    } catch (e) {}

    if (!roadmapData) {
      roadmapData = userRoadmapsStore.get(userId);
    }

    if (!roadmapData) {
      // Auto-generate roadmap for candidate target role
      const context = await getCandidateContext(supabaseClient, userId);
      const targetRole = context.preferred_roles[0] || 'Full Stack Developer';
      const generated = await aiService.generateLearningRoadmap(context, targetRole);
      
      // Save newly generated roadmap
      roadmapData = {
        ...generated,
        id: generated.id || 'rm-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7)
      };
      userRoadmapsStore.set(userId, roadmapData);

      // Save to Supabase asynchronously
      try {
        const { data: newRoadmap } = await supabaseClient
          .from('learning_roadmaps')
          .insert([{
            profile_id: profileId || userId,
            target_role: targetRole,
            title: generated.title || `4-Week ${targetRole} Roadmap`,
            description: generated.description || `Action plan to master ${targetRole}`,
            duration_weeks: generated.durationWeeks || 4
          }])
          .select()
          .maybeSingle();

        if (newRoadmap) {
          roadmapData.id = newRoadmap.id;
          const itemRows = [];
          (generated.weeks || []).forEach(w => {
            (w.items || []).forEach(item => {
              itemRows.push({
                roadmap_id: newRoadmap.id,
                week_number: w.weekNumber,
                topic: w.topic,
                description: `${item.title}: ${item.description || ''}`,
                resources: [],
                estimated_hours: w.estimatedHours || 10,
                priority: w.priority || 'High',
                is_completed: Boolean(item.isCompleted)
              });
            });
          });

          if (itemRows.length > 0) {
            const { data: insertedItems } = await supabaseClient.from('roadmap_items').insert(itemRows).select();
            if (Array.isArray(insertedItems)) {
              roadmapData.weeks = buildUIWeeksFromItems(insertedItems);
            }
          }
        }
      } catch (e) {}
    }

    res.json({
      success: true,
      roadmap: roadmapData
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/learning-roadmaps or POST /api/roadmap/generate
exports.generateRoadmap = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { targetRole = 'Full Stack Developer' } = req.body;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);
    const context = await getCandidateContext(supabaseClient, userId);

    const generated = await aiService.generateLearningRoadmap(context, targetRole);
    let roadmapData = generated;

    try {
      // Clean up previous roadmaps for this profile
      const { data: existing } = await supabaseClient
        .from('learning_roadmaps')
        .select('id')
        .or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);

      if (Array.isArray(existing) && existing.length > 0) {
        const ids = existing.map(r => r.id);
        await supabaseClient.from('roadmap_items').delete().in('roadmap_id', ids);
        await supabaseClient.from('learning_roadmaps').delete().in('id', ids);
      }

      // Insert new roadmap
      const { data: newRoadmap } = await supabaseClient
        .from('learning_roadmaps')
        .insert([{
          profile_id: profileId || userId,
          target_role: targetRole,
          title: generated.title || `4-Week ${targetRole} Fast-Track Roadmap`,
          description: generated.description || `Personalized step-by-step path to master ${targetRole}.`,
          duration_weeks: generated.durationWeeks || 4
        }])
        .select()
        .maybeSingle();

      if (newRoadmap) {
        roadmapData.id = newRoadmap.id;
        const itemRows = [];
        (generated.weeks || []).forEach(w => {
          (w.items || []).forEach(item => {
            itemRows.push({
              roadmap_id: newRoadmap.id,
              week_number: w.weekNumber,
              topic: w.topic,
              description: `${item.title}: ${item.description || ''}`,
              resources: [],
              estimated_hours: w.estimatedHours || 10,
              priority: w.priority || 'High',
              is_completed: Boolean(item.isCompleted)
            });
          });
        });

        if (itemRows.length > 0) {
          const { data: insertedItems } = await supabaseClient.from('roadmap_items').insert(itemRows).select();
          if (Array.isArray(insertedItems) && insertedItems.length > 0) {
            roadmapData.weeks = buildUIWeeksFromItems(insertedItems);
          }
        }
      }
    } catch (e) {}

    userRoadmapsStore.set(userId, roadmapData);

    res.json({
      success: true,
      message: 'Personalized learning roadmap generated successfully.',
      roadmap: roadmapData
    });
  } catch (err) {
    next(err);
  }
};

// PUT /api/learning-roadmaps/:id/items/:itemId or PUT /api/roadmap/toggle-item
exports.toggleItemCompleted = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const itemId = req.params.itemId || req.body.itemId;
    const isCompleted = req.body.isCompleted !== undefined ? req.body.isCompleted : true;

    if (!itemId) {
      return res.status(400).json({ success: false, message: 'Item ID is required.' });
    }

    const supabaseClient = getSupabaseForUser(req);

    try {
      await supabaseClient
        .from('roadmap_items')
        .update({ is_completed: Boolean(isCompleted) })
        .eq('id', itemId);
    } catch (e) {}

    // Update in-memory store
    const memRoadmap = userRoadmapsStore.get(userId);
    if (memRoadmap && memRoadmap.weeks) {
      memRoadmap.weeks.forEach(w => {
        if (Array.isArray(w.items)) {
          w.items.forEach(item => {
            if (String(item.id) === String(itemId)) {
              item.isCompleted = Boolean(isCompleted);
            }
          });
        }
      });
      userRoadmapsStore.set(userId, memRoadmap);
    }

    res.json({
      success: true,
      message: 'Roadmap item completion status updated.',
      itemId,
      isCompleted: Boolean(isCompleted),
      roadmap: memRoadmap
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/learning-roadmaps/:id or DELETE /api/roadmap/:id
exports.deleteRoadmap = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const { id } = req.params;
    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    try {
      await supabaseClient.from('roadmap_items').delete().eq('roadmap_id', id);
      let query = supabaseClient.from('learning_roadmaps').delete().eq('id', id);
      if (profileId && profileId !== userId) {
        query = query.or(`profile_id.eq.${profileId},profile_id.eq.${userId}`);
      } else {
        query = query.eq('profile_id', profileId || userId);
      }
      await query;
    } catch (e) {}

    userRoadmapsStore.delete(userId);

    res.json({
      success: true,
      message: 'Roadmap deleted successfully.'
    });
  } catch (err) {
    next(err);
  }
};

