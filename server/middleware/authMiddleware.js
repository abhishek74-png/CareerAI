const { supabase } = require('../config/supabase');
const { createUserClient } = require('../config/supabaseUserClient');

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
    req.user = {
      ...user,
      id: user.id,
      email: user.email,
      role: user.app_metadata?.role || 'candidate'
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
    const { data: profile, error } = await userClient
      .from('profiles')
      .select('role')
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (error) {
      console.error('Admin verification profile query failed:', error.message);
      return res.status(500).json({
        success: false,
        message: 'Failed to verify administrator permissions.'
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

module.exports = { authMiddleware, adminMiddleware };
