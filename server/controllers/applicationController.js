const { supabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');

function getSupabaseForUser(req) {
  return req.accessToken ? createUserClient(req.accessToken) : supabase;
}

// Helper to fetch profile ID for candidate
async function getProfileId(supabaseClient, userId) {
  if (!userId) return null;
  try {
    const { data: profile } = await supabaseClient.from('profiles').select('id').eq('user_id', userId).maybeSingle();
    return profile?.id || null;
  } catch (e) {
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
    let apps = [];

    let query = supabaseClient.from('applications').select('*').order('created_at', { ascending: false });
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error fetching applications from Supabase:', error.message);
      throw error;
    }
    apps = data || [];

    const stats = {
      total: apps.length,
      saved: apps.filter(a => a.status === 'Saved').length,
      applied: apps.filter(a => a.status === 'Applied').length,
      screening: apps.filter(a => a.status === 'Screening').length,
      interview: apps.filter(a => a.status === 'Interview').length,
      offer: apps.filter(a => a.status === 'Offer').length,
      rejected: apps.filter(a => a.status === 'Rejected').length,
      responseRate: apps.length > 0 
        ? `${Math.round(((apps.filter(a => ['Screening', 'Interview', 'Offer'].includes(a.status)).length) / apps.length) * 100)}%` 
        : '0%'
    };

    res.json({
      success: true,
      applications: apps,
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

    const { job_id, job_title, company, status = 'Applied', applied_date, interview_date, notes, job_url } = req.body;
    if (!job_title || !company) {
      return res.status(400).json({ success: false, message: 'Job title and company name are required.' });
    }

    const supabaseClient = getSupabaseForUser(req);
    const profileId = await getProfileId(supabaseClient, userId);

    // Fetch current applications for THIS user strictly to check duplicate
    let query = supabaseClient.from('applications').select('*');
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    const { data: userApps, error: fetchErr } = await query;
    if (fetchErr) {
      console.error('Error checking existing applications:', fetchErr.message);
      throw fetchErr;
    }

    const isDuplicate = (userApps || []).some(app => {
      if (job_id && app.job_id && String(app.job_id) === String(job_id)) return true;
      if (app.job_title && app.company) {
        return app.job_title.toLowerCase().trim() === job_title.toLowerCase().trim() &&
               app.company.toLowerCase().trim() === company.toLowerCase().trim();
      }
      return false;
    });

    if (isDuplicate) {
      return res.status(409).json({
        success: false,
        message: 'You have already applied for this job position.',
        isApplied: true,
        application: (userApps || []).find(app => String(app.job_id) === String(job_id)) || userApps[0]
      });
    }

    const payload = {
      user_id: userId,
      profile_id: profileId,
      job_id: job_id || null,
      job_title: job_title.trim(),
      company: company.trim(),
      status: status || 'Applied',
      applied_date: applied_date || new Date().toISOString().split('T')[0],
      interview_date: interview_date || null,
      notes: notes || '',
      job_url: job_url || ''
    };

    const { data: newApp, error: insertErr } = await supabaseClient
      .from('applications')
      .insert([payload])
      .select()
      .single();

    if (insertErr) {
      console.error('Error inserting application into Supabase:', insertErr.message);
      throw insertErr;
    }

    res.status(201).json({
      success: true,
      message: 'Application tracked successfully.',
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

    let query = supabaseClient.from('applications').update(req.body).eq('id', id);
    if (profileId) {
      query = query.or(`user_id.eq.${userId},profile_id.eq.${profileId}`);
    } else {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error) {
      console.error('Error updating application in Supabase:', error.message);
      throw error;
    }

    res.json({
      success: true,
      message: 'Application updated.'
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

