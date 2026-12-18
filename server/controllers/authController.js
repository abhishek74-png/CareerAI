const { createUserClient } = require('../config/supabaseUserClient');

exports.register = async (req, res, next) => {
  res.status(400).json({ success: false, message: 'Please use Supabase Auth on the client to register.' });
};

exports.login = async (req, res, next) => {
  res.status(400).json({ success: false, message: 'Please use Supabase Auth on the client to login.' });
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
    const { role: _ignoredRole, id: _ignoredId, user_id: _ignoredUserId, ...safeBody } = req.body || {};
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
    const { role: _ignoredRole, id: _ignoredId, user_id: _ignoredUserId, ...safeBody } = req.body || {};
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
