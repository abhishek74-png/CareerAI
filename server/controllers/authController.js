const { createClient } = require('@supabase/supabase-js');
const env = require('../config/env');
const { createUserClient } = require('../config/supabaseUserClient');

function getAnonClient() {
  return createClient(
    env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );
}

exports.register = async (req, res, next) => {
  res.status(400).json({ success: false, message: 'Please use Supabase Auth on the client to register.' });
};

exports.login = async (req, res, next) => {
  res.status(400).json({ success: false, message: 'Please use Supabase Auth on the client to login.' });
};

exports.verifyAdminInvite = async (req, res, next) => {
  try {
    const inviteCode = String(req.body?.inviteCode || '').trim();
    const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : null;

    if (!inviteCode || inviteCode.length < 6) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: 'A valid administrator invitation code is required.'
      });
    }

    const anonClient = getAnonClient();
    const { data, error } = await anonClient.rpc('verify_admin_invite_code', {
      p_code: inviteCode,
      p_email: email
    });

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('could not find the function') || msg.includes('does not exist') || error.code === '42883') {
        return res.status(503).json({
          success: false,
          valid: false,
          message: 'Admin invitation verification is not initialized in Supabase yet. Run migration 19_admin_invitations_and_auth_isolation.sql first.'
        });
      }
      return res.status(400).json({
        success: false,
        valid: false,
        message: error.message || 'Unable to verify invitation code.'
      });
    }

    if (!data?.valid) {
      return res.status(403).json({
        success: false,
        valid: false,
        message: data?.reason || 'Invalid or expired administrator invitation code.'
      });
    }

    return res.json({
      success: true,
      valid: true,
      message: data.reason || 'Valid administrator invitation code.'
    });
  } catch (err) {
    next(err);
  }
};

exports.redeemAdminInvite = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId || !req.accessToken) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const inviteCode = String(req.body?.inviteCode || '').trim();
    if (!inviteCode || inviteCode.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'A valid administrator invitation code is required.'
      });
    }

    const userClient = createUserClient(req.accessToken);
    const { data, error } = await userClient.rpc('redeem_admin_invitation', {
      p_code: inviteCode
    });

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('could not find the function') || msg.includes('does not exist') || error.code === '42883') {
        return res.status(503).json({
          success: false,
          message: 'Admin invitation system is not initialized in Supabase yet. Run migration 19_admin_invitations_and_auth_isolation.sql first.'
        });
      }
      return res.status(403).json({
        success: false,
        message: error.message || 'Invalid or unauthorized administrator invitation.'
      });
    }

    return res.json({
      success: true,
      message: 'Administrator access authorized successfully.',
      profile: data
    });
  } catch (err) {
    next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required.' });

    const supabase = createUserClient(req.accessToken);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;

    res.json({ success: true, profile: data || { id: userId, email: req.user.email } });
  } catch (err) {
    next(err);
  }
};

exports.updateProfile = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required.' });

    const supabase = createUserClient(req.accessToken);
    const { role: _ignoredRole, is_active: _ignoredActive, id: _ignoredId, user_id: _ignoredUserId, ...safeBody } = req.body || {};
    const payload = {
      ...safeBody,
      updated_at: new Date().toISOString()
    };

    const { data: existing } = await supabase.from('profiles').select('id').eq('user_id', userId).single();

    let result;
    if (existing) {
      result = await supabase.from('profiles').update(payload).eq('user_id', userId).select().single();
    } else {
      result = await supabase.from('profiles').insert([{ user_id: userId, role: 'candidate', ...payload }]).select().single();
    }

    if (result.error) throw result.error;

    res.json({
      success: true,
      message: 'Profile updated successfully.',
      profile: result.data
    });
  } catch (err) {
    next(err);
  }
};

exports.completeOnboarding = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: 'Authentication required.' });

    const supabase = createUserClient(req.accessToken);
    const { role: _ignoredRole, is_active: _ignoredActive, id: _ignoredId, user_id: _ignoredUserId, ...safeBody } = req.body || {};
    const payload = {
      ...safeBody,
      profile_completion: 100,
      updated_at: new Date().toISOString()
    };

    const { data: existing } = await supabase.from('profiles').select('id').eq('user_id', userId).single();

    let result;
    if (existing) {
      result = await supabase.from('profiles').update(payload).eq('user_id', userId).select().single();
    } else {
      result = await supabase.from('profiles').insert([{ user_id: userId, role: 'candidate', ...payload }]).select().single();
    }

    if (result.error) throw result.error;

    res.json({
      success: true,
      message: 'Onboarding completed successfully!',
      profile: result.data
    });
  } catch (err) {
    next(err);
  }
};
