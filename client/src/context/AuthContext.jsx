import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch initial session from Supabase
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

    // Listen to Supabase auth state changes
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

  // Helper to load user profile from Supabase profiles table
  const loadUserProfile = async (authUser) => {
    if (!authUser || !authUser.id) {
      setUser(null);
      return;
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
          // Ensure authenticated new users always have a profiles row anchored to auth.uid()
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

      const activeUser = {
        ...profile,
        id: profile?.id || authUser.id,
        user_id: authUser.id,
        email: authUser.email,
        full_name: profile?.full_name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
        role: profile?.role || 'candidate',
        resume_score: profile?.resume_score || 0,
        experience_level: profile?.experience_level || 'Fresh Graduate',
        skills: profile?.preferred_technologies || []
      };

      setUser(activeUser);
      localStorage.setItem('career_ai_active_user', JSON.stringify(activeUser));
    } catch (err) {
      console.warn('Error loading user profile:', err);
    }
  };

  // Login with Supabase Auth
  const login = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        return { success: false, error: error.message || 'Invalid email or password.' };
      }

      if (data?.session?.access_token) {
        localStorage.setItem('career_ai_token', data.session.access_token);
      }

      if (data?.user) {
        await loadUserProfile(data.user);
        return { success: true, user: data.user };
      }

      return { success: false, error: 'Failed to authenticate user session.' };
    } catch (err) {
      console.error('Login exception:', err);
      return { success: false, error: 'Authentication failed. Please check your credentials.' };
    }
  };

  // Register with Supabase Auth (new accounts always default to candidate)
  const register = async (email, password, full_name) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name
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

      // If email confirmation is required, Supabase returns user without an active session.
      // Do not attempt RLS-protected inserts or authenticate UI until session exists.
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
              full_name: full_name || email.split('@')[0],
              email: email,
              role: 'candidate'
            }
          ]);
        if (profErr && profErr.code !== '23505') {
          console.warn('Profile creation notice:', profErr.message);
        }
      } catch (e) {
        console.warn('Profile creation notice:', e);
      }

      await loadUserProfile(authUser);

      return { success: true, requiresEmailConfirmation: false, user: authUser };
    } catch (err) {
      return { success: false, error: err.message || 'Registration failed.' };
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
    setUser(prev => {
      const next = prev ? { ...prev, ...updatedFields } : null;
      if (next) {
        localStorage.setItem('career_ai_active_user', JSON.stringify(next));
      }
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfileState, fetchCurrentUser: loadUserProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

