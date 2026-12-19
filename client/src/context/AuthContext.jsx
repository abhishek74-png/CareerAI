import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getInitialSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          if (session.access_token) {
            localStorage.setItem('career_ai_token', session.access_token);
          }
          await loadUserProfile(session.user);
        } else {
          setUser(null);
          localStorage.removeItem('career_ai_active_user');
          localStorage.removeItem('career_ai_token');
        }
      } catch (err) {
        console.warn('Error fetching Supabase auth session:', err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    getInitialSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        if (session.access_token) {
          localStorage.setItem('career_ai_token', session.access_token);
        }
        await loadUserProfile(session.user);
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        localStorage.removeItem('career_ai_active_user');
        localStorage.removeItem('career_ai_token');
      }
      setLoading(false);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const clearClientSession = async () => {
    await supabase.auth.signOut().catch(() => {});
    localStorage.removeItem('career_ai_active_user');
    localStorage.removeItem('career_ai_token');
    setUser(null);
  };

  // Load verified user profile strictly from public.profiles (never trusts user_metadata.role)
  const loadUserProfile = async (authUser) => {
    if (!authUser || !authUser.id) {
      setUser(null);
      return null;
    }
    try {
      let profile = null;
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', authUser.id)
          .maybeSingle();

        if (!error && data) {
          profile = data;
        } else if (!error && !data) {
          const fallbackName = authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Candidate';
          const { data: createdProfile, error: createErr } = await supabase
            .from('profiles')
            .insert([
              {
                user_id: authUser.id,
                full_name: fallbackName,
                email: authUser.email || '',
                role: 'candidate'
              }
            ])
            .select()
            .maybeSingle();

          if (!createErr && createdProfile) {
            profile = createdProfile;
          }
        }
      } catch (dbErr) {
        console.warn('Supabase profiles query notice:', dbErr?.message || dbErr);
      }

      if (profile?.is_active === false) {
        await clearClientSession();
        return { isInactive: true };
      }

      const activeUser = {
        ...profile,
        id: profile?.id || authUser.id,
        user_id: authUser.id,
        email: authUser.email,
        full_name: profile?.full_name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
        role: profile?.role === 'admin' ? 'admin' : 'candidate',
        is_active: profile?.is_active !== false,
        resume_score: profile?.resume_score || 0,
        experience_level: profile?.experience_level || 'Fresh Graduate',
        skills: profile?.preferred_technologies || []
      };

      setUser(activeUser);
      localStorage.setItem('career_ai_active_user', JSON.stringify(activeUser));
      return activeUser;
    } catch (err) {
      console.warn('Error loading user profile:', err);
      return null;
    }
  };

  // Sign In with strict role portal validation (supports optional admin invite redemption after email confirm)
  const login = async (email, password, options = {}) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: String(email || '').trim(),
        password
      });

      if (error) {
        return { success: false, error: error.message || 'Invalid email or password.' };
      }

      if (data?.session?.access_token) {
        localStorage.setItem('career_ai_token', data.session.access_token);
      }

      if (data?.user) {
        if (options.requiredRole === 'admin' && options.inviteCode && String(options.inviteCode).trim()) {
          try {
            await api.post('/auth/admin/redeem-invite', {
              inviteCode: String(options.inviteCode).trim()
            });
          } catch (redeemErr) {
            await clearClientSession();
            return {
              success: false,
              error: redeemErr?.response?.data?.message || 'Invalid or expired administrator invitation code.'
            };
          }
        }

        const activeUser = await loadUserProfile(data.user);
        if (activeUser?.isInactive) {
          return {
            success: false,
            error: 'Your account has been deactivated by an administrator.'
          };
        }

        const verifiedRole = activeUser?.role || 'candidate';
        if (options.requiredRole && verifiedRole !== options.requiredRole) {
          await clearClientSession();
          return {
            success: false,
            error:
              options.requiredRole === 'admin'
                ? 'Access denied: Administrator privileges are required for the Admin Portal.'
                : 'Administrator accounts cannot sign in to the Candidate Portal. Please use /admin/login.'
          };
        }

        return { success: true, user: activeUser || data.user, role: verifiedRole };
      }

      return { success: false, error: 'Failed to authenticate user session.' };
    } catch (err) {
      console.error('Login exception:', err);
      return { success: false, error: 'Authentication failed. Please check your credentials.' };
    }
  };

  // Candidate-only registration (always assigns role='candidate')
  const register = async (email, password, full_name) => {
    try {
      const cleanEmail = String(email || '').trim();
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: String(full_name || '').trim()
          }
        }
      });

      if (error) {
        return { success: false, error: error.message || 'Registration failed.' };
      }

      const authUser = data?.user;
      const session = data?.session;

      if (!authUser) {
        return { success: false, error: 'Registration did not return a valid user record.' };
      }

      if (!session) {
        return {
          success: true,
          requiresEmailConfirmation: true,
          user: authUser,
          message: 'Account created! Please check your email inbox and confirm your address before signing in.'
        };
      }

      if (session.access_token) {
        localStorage.setItem('career_ai_token', session.access_token);
      }

      try {
        const { error: profErr } = await supabase
          .from('profiles')
          .insert([
            {
              user_id: authUser.id,
              full_name: String(full_name || '').trim() || cleanEmail.split('@')[0],
              email: cleanEmail,
              role: 'candidate'
            }
          ]);
        if (profErr && profErr.code !== '23505') {
          console.warn('Profile creation notice:', profErr.message);
        }
      } catch (e) {
        console.warn('Profile creation notice:', e);
      }

      const activeUser = await loadUserProfile(authUser);

      return { success: true, requiresEmailConfirmation: false, user: activeUser || authUser, role: 'candidate' };
    } catch (err) {
      return { success: false, error: err.message || 'Registration failed.' };
    }
  };

  // Invitation-gated Admin registration (pre-validates code on server before Auth signup)
  const registerAdmin = async ({ email, password, fullName, inviteCode }) => {
    try {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanCode = String(inviteCode || '').trim();
      const cleanName = String(fullName || '').trim();

      if (!cleanCode) {
        return { success: false, error: 'An Administrator Invitation Code is required.' };
      }

      // 1. Validate invitation code BEFORE creating auth user
      try {
        const verifyRes = await api.post('/auth/admin/verify-invite', {
          inviteCode: cleanCode,
          email: cleanEmail
        });
        if (!verifyRes.data?.valid) {
          return {
            success: false,
            error: verifyRes.data?.message || 'Invalid or expired administrator invitation code.'
          };
        }
      } catch (verifyErr) {
        return {
          success: false,
          error:
            verifyErr?.response?.data?.message ||
            'Administrator invitation verification failed. Unrestricted admin signup is not permitted.'
        };
      }

      // 2. Create Supabase Auth account
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: cleanName
          }
        }
      });

      if (error) {
        return { success: false, error: error.message || 'Admin registration failed.' };
      }

      const authUser = data?.user;
      const session = data?.session;

      if (!authUser) {
        return { success: false, error: 'Admin registration did not return a valid user record.' };
      }

      if (!session) {
        return {
          success: true,
          requiresEmailConfirmation: true,
          message:
            'Admin account created! Confirm your email address, then sign in at /admin/login with your invitation code to activate Administrator privileges.'
        };
      }

      if (session.access_token) {
        localStorage.setItem('career_ai_token', session.access_token);
      }

      // 3. Atomically redeem single-use invite code and authorize admin role in PostgreSQL
      try {
        await api.post('/auth/admin/redeem-invite', { inviteCode: cleanCode });
      } catch (redeemErr) {
        await clearClientSession();
        return {
          success: false,
          error: redeemErr?.response?.data?.message || 'Failed to authorize Administrator privileges.'
        };
      }

      const activeUser = await loadUserProfile(authUser);
      if (activeUser?.role !== 'admin') {
        await clearClientSession();
        return {
          success: false,
          error: 'Account created, but administrator role verification did not succeed. Please contact an existing administrator.'
        };
      }

      return { success: true, requiresEmailConfirmation: false, user: activeUser, role: 'admin' };
    } catch (err) {
      return { success: false, error: err.message || 'Admin registration failed.' };
    }
  };

  // Password reset email via Supabase Auth
  const requestPasswordReset = async (email, portal = 'candidate') => {
    try {
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail) {
        return { success: false, error: 'Please enter your email address.' };
      }

      const redirectTo = `${window.location.origin}/reset-password?portal=${portal === 'admin' ? 'admin' : 'candidate'}`;
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (error) {
        return { success: false, error: error.message || 'Failed to send password reset email.' };
      }

      return {
        success: true,
        message: 'If an account exists for that email, a password reset link has been sent.'
      };
    } catch (err) {
      return { success: false, error: err.message || 'Password reset request failed.' };
    }
  };

  // Update password during recovery flow
  const updatePassword = async (newPassword) => {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { success: false, error: error.message || 'Failed to update password.' };
      }
      return { success: true, message: 'Password updated successfully. You can now sign in.' };
    } catch (err) {
      return { success: false, error: err.message || 'Failed to update password.' };
    }
  };

  // Logout
  const logout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Logout notice:', err);
    } finally {
      localStorage.removeItem('career_ai_active_user');
      localStorage.removeItem('career_ai_token');
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('career_ai_active_resume_') || key.startsWith('career_ai_resume_analysis_')) {
          localStorage.removeItem(key);
        }
      });
      setUser(null);
    }
  };

  const updateProfileState = (updatedFields) => {
    setUser((prev) => {
      const next = prev ? { ...prev, ...updatedFields } : null;
      if (next) {
        localStorage.setItem('career_ai_active_user', JSON.stringify(next));
      }
      return next;
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        registerAdmin,
        requestPasswordReset,
        updatePassword,
        logout,
        updateProfileState,
        fetchCurrentUser: loadUserProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
