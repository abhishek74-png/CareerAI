const { supabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');

async function loadVerifiedProfileRole(userClient, userId) {
  let { data, error } = await userClient
    .from('profiles')
    .select('id, role, is_active')
    .eq('user_id', userId)
    .maybeSingle();

  // Graceful fallback if Migration 17 is_active column has not been added yet
  if (error && /is_active|column/i.test(error.message)) {
    const retry = await userClient
      .from('profiles')
      .select('id, role')
      .eq('user_id', userId)
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }

  return { profile: data, error };
}

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please sign in before performing this action.'
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication token is missing.'
    });
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user?.id) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired authentication session. Please sign in again.'
      });
    }

    const user = data.user;
    const userClient = createUserClient(token);
    const { profile, error: profError } = await loadVerifiedProfileRole(userClient, user.id);

    if (profError) {
      console.warn('Notice verifying user profile role:', profError.message);
    }

    if (profile?.is_active === false) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated by an administrator.'
      });
    }

    const verifiedRole =
      profile?.role === 'admin' || user.app_metadata?.role === 'admin'
        ? 'admin'
        : 'candidate';

    req.user = {
      ...user,
      id: user.id,
      profileId: profile?.id || null,
      email: user.email,
      role: verifiedRole
    };
    req.accessToken = token;
    next();
  } catch (err) {
    console.error('Supabase auth verification error:', err.message);
    return res.status(401).json({
      success: false,
      message: 'Authentication verification failed. Please sign in again.'
    });
  }
};

const adminMiddleware = async (req, res, next) => {
  try {
    if (!req.user?.id || !req.accessToken) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    const userClient = createUserClient(req.accessToken);
    const { profile, error } = await loadVerifiedProfileRole(userClient, req.user.id);

    if (error) {
      console.error('Admin verification profile query failed:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Failed to verify administrator permissions.'
      });
    }

    if (profile?.is_active === false) {
      return res.status(403).json({
        success: false,
        message: 'Administrator account is inactive.'
      });
    }

    const isAdmin =
      profile?.role === 'admin' ||
      req.user.app_metadata?.role === 'admin';

    if (isAdmin) {
      req.user.role = 'admin';
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Forbidden. Admin privileges required.'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to verify administrator permissions.'
    });
  }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user?.id) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Forbidden. Requires one of: ${allowedRoles.join(', ')}.`
    });
  }
  return next();
};

module.exports = { authMiddleware, adminMiddleware, requireRole };
