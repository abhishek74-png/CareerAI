import { supabase } from './supabase';

export const profileService = {
  // Fetch full profile data for a user
  async getFullProfile(userId) {
    try {
      let profile = null;
      try {
        const { data, error: profileErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        if (!profileErr && data) {
          profile = data;
        } else if (profileErr) {
          console.warn('Supabase profiles query notice:', profileErr.message);
        }
      } catch (e) {}

      if (!profile) {
        // Check local storage fallback
        const cachedKey = 'career_ai_profile_' + userId;
        const cachedStr = localStorage.getItem(cachedKey);
        const cachedData = cachedStr ? JSON.parse(cachedStr) : null;
        return {
          profile: cachedData || null,
          education: cachedData?.education || [],
          userSkills: cachedData?.userSkills || [],
          projects: cachedData?.projects || [],
          experience: cachedData?.experience || []
        };
      }

      const profileId = profile.id;

      const [eduRes, skillsRes, projRes, expRes] = await Promise.allSettled([
        supabase.from('education').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
        supabase.from('user_skills').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
        supabase.from('projects').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
        supabase.from('experience').select('*').eq('profile_id', profileId).order('created_at', { ascending: false })
      ]);

      return {
        profile,
        education: eduRes.status === 'fulfilled' && eduRes.value?.data ? eduRes.value.data : [],
        userSkills: skillsRes.status === 'fulfilled' && skillsRes.value?.data ? skillsRes.value.data : [],
        projects: projRes.status === 'fulfilled' && projRes.value?.data ? projRes.value.data : [],
        experience: expRes.status === 'fulfilled' && expRes.value?.data ? expRes.value.data : []
      };
    } catch (err) {
      console.warn('Unexpected notice in getFullProfile:', err);
      return null;
    }
  },

  // Update main profile data
  async updateProfile(userId, profileData) {
    try {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', userId)
        .maybeSingle();

      const { role: _ignoredRole, is_active: _ignoredActive, id: _ignoredId, user_id: _ignoredUid, ...safeInput } = profileData || {};
      const payload = {
        full_name: safeInput.full_name,
        email: safeInput.email,
        phone: safeInput.phone,
        location: safeInput.location,
        headline: safeInput.headline || '',
        bio: safeInput.bio || '',
        github_url: safeInput.github_url || '',
        linkedin_url: safeInput.linkedin_url || '',
        portfolio_url: safeInput.portfolio_url || '',
        preferred_roles: safeInput.preferred_roles || [],
        preferred_locations: safeInput.preferred_locations || [],
        work_preference: safeInput.work_preference || 'Remote',
        experience_level: safeInput.experience_level || 'Fresh Graduate',
        preferred_technologies: safeInput.preferred_technologies || [],
        profile_completion: safeInput.profile_completion || 85,
        updated_at: new Date().toISOString()
      };

      if (existing) {
        const { data, error } = await supabase
          .from('profiles')
          .update(payload)
          .eq('user_id', userId)
          .select()
          .maybeSingle();

        if (error) throw error;
        if (data) return { success: true, profile: data };
      } else {
        const { data, error } = await supabase
          .from('profiles')
          .insert([{ user_id: userId, role: 'candidate', ...payload }])
          .select()
          .maybeSingle();

        if (error) throw error;
        if (data) return { success: true, profile: data };
      }
    } catch (err) {
      console.warn('Supabase profile update warning:', err?.message || err);
      // Fallback local persistence
      try {
        localStorage.setItem('career_ai_profile_' + userId, JSON.stringify(profileData));
      } catch (e) {}
      return { success: true, profile: profileData, offline: true };
    }

    return { success: true, profile: profileData };
  },

  // Education CRUD
  async addEducation(profileId, eduData) {
    try {
      const payload = {
        profile_id: profileId,
        degree: eduData.degree,
        institution: eduData.institution,
        field_of_study: eduData.field_of_study || '',
        start_date: eduData.start_date || '',
        end_date: eduData.end_date || '',
        graduation_year: eduData.graduation_year ? parseInt(eduData.graduation_year) : null,
        grade_gpa: eduData.grade_gpa || '',
        description: eduData.description || ''
      };

      const { data, error } = await supabase
        .from('education')
        .insert([payload])
        .select()
        .maybeSingle();

      if (!error && data) return { success: true, data };
      if (error) console.warn('Supabase addEducation error:', error.message);
    } catch (err) {
      console.warn('Education insert exception:', err);
    }
    const fallback = { id: 'edu-' + Date.now(), ...eduData };
    return { success: true, data: fallback };
  },

  async deleteEducation(eduId) {
    try {
      const { error } = await supabase.from('education').delete().eq('id', eduId);
      if (error) console.warn('Supabase deleteEducation error:', error.message);
    } catch (err) {}
    return { success: true };
  },

  // Skills CRUD
  async addSkill(profileId, skillData) {
    try {
      const skillName = skillData.skill_name || skillData.name;
      const proficiency = skillData.proficiency || 'Intermediate';
      const category = skillData.category || 'Technical';

      // 1. Optionally insert into master skills table
      try {
        await supabase
          .from('skills')
          .insert([{ name: skillName, category, demand_level: 'High' }])
          .select()
          .maybeSingle();
      } catch (e) {}

      // 2. Insert into user_skills junction table
      const { data, error } = await supabase
        .from('user_skills')
        .insert([{
          profile_id: profileId,
          skill_name: skillName,
          proficiency,
          category
        }])
        .select()
        .maybeSingle();

      if (!error && data) return { success: true, data };
      if (error) console.warn('Supabase addSkill error:', error.message);
    } catch (err) {
      console.warn('Skill insert exception:', err);
    }

    const fallback = { id: 'skill-' + Date.now(), skill_name: skillData.skill_name || skillData.name, proficiency: skillData.proficiency || 'Intermediate' };
    return { success: true, data: fallback };
  },

  async deleteSkill(skillId) {
    try {
      const { error } = await supabase.from('user_skills').delete().eq('id', skillId);
      if (error) console.warn('Supabase deleteSkill error:', error.message);
    } catch (err) {}
    return { success: true };
  },

  // Projects CRUD
  async addProject(profileId, projectData) {
    try {
      const techArray = Array.isArray(projectData.technologies)
        ? projectData.technologies
        : (projectData.technologies || '').split(',').map(s => s.trim()).filter(Boolean);

      const payload = {
        profile_id: profileId,
        title: projectData.title,
        description: projectData.description || '',
        technologies: techArray,
        repo_url: projectData.github_url || projectData.repo_url || '',
        live_url: projectData.project_url || projectData.live_url || ''
      };

      const { data, error } = await supabase
        .from('projects')
        .insert([payload])
        .select()
        .maybeSingle();

      if (!error && data) return { success: true, data };
      if (error) console.warn('Supabase addProject error:', error.message);
    } catch (err) {
      console.warn('Project insert exception:', err);
    }

    const fallback = { id: 'proj-' + Date.now(), ...projectData, technologies: Array.isArray(projectData.technologies) ? projectData.technologies : (projectData.technologies || '').split(',') };
    return { success: true, data: fallback };
  },

  async deleteProject(projectId) {
    try {
      const { error } = await supabase.from('projects').delete().eq('id', projectId);
      if (error) console.warn('Supabase deleteProject error:', error.message);
    } catch (err) {}
    return { success: true };
  },

  // Experience CRUD
  async addExperience(profileId, expData) {
    try {
      const techArray = Array.isArray(expData.technologies)
        ? expData.technologies
        : (expData.technologies || '').split(',').map(s => s.trim()).filter(Boolean);

      const payload = {
        profile_id: profileId,
        company: expData.company,
        role: expData.position || expData.role,
        start_date: expData.start_date || '',
        end_date: expData.end_date || '',
        duration: expData.duration || `${expData.start_date || ''} - ${expData.end_date || 'Present'}`,
        description: expData.description || '',
        skills_used: techArray
      };

      const { data, error } = await supabase
        .from('experience')
        .insert([payload])
        .select()
        .maybeSingle();

      if (!error && data) return { success: true, data };
      if (error) console.warn('Supabase addExperience error:', error.message);
    } catch (err) {
      console.warn('Experience insert exception:', err);
    }

    const fallback = { id: 'exp-' + Date.now(), ...expData, role: expData.position || expData.role };
    return { success: true, data: fallback };
  },

  async deleteExperience(expId) {
    try {
      const { error } = await supabase.from('experience').delete().eq('id', expId);
      if (error) console.warn('Supabase deleteExperience error:', error.message);
    } catch (err) {}
    return { success: true };
  }
};

export default profileService;
