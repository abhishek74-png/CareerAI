import { supabase } from './supabase';
import api from './api';
import { normalizeResumeAnalysis, hasValidAnalysisScores } from '../utils/normalizeAnalysis';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx'];

const isUUID = (str) =>
  typeof str === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

async function resolveAuthenticatedAuthUser() {
  const { data: { session }, error: sessionErr } = await supabase.auth.getSession();
  if (!sessionErr && session?.user?.id && session?.access_token) {
    return { user: session.user, accessToken: session.access_token };
  }

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (!userErr && user?.id) {
    return { user, accessToken: session?.access_token || null };
  }

  return { user: null, accessToken: null };
}

export const resumeService = {
  // Validate resume file before upload
  validateFile(file) {
    if (!file) {
      return { valid: false, error: 'No file selected. Please choose a resume file.' };
    }

    if (file.size === 0) {
      return { valid: false, error: 'The selected file is empty (0 bytes). Please upload a valid document.' };
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return { valid: false, error: 'File size exceeds 10MB limit. Please upload a smaller file.' };
    }

    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!extension || !ALLOWED_EXTENSIONS.includes(extension)) {
      return { valid: false, error: 'Invalid file format. Only PDF, DOC, and DOCX files are allowed.' };
    }

    return { valid: true };
  },

  // Format file size for UI display
  formatFileSize(bytes) {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },

  // Upload resume to Supabase Storage and save metadata in database table
  async uploadResume(_providedUserId, file) {
    const validation = this.validateFile(file);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    // Always resolve ownership from the active Supabase Auth session (auth.uid())
    const { user: authUser, accessToken } = await resolveAuthenticatedAuthUser();
    if (!authUser?.id || !accessToken) {
      return {
        success: false,
        error: 'No active authenticated session found. Please verify your email and sign in again before uploading.'
      };
    }

    const verifiedUserId = authUser.id;
    try {
      localStorage.setItem('career_ai_token', accessToken);
    } catch (e) {}

    try {
      const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `${verifiedUserId}/${Date.now()}_${sanitizedName}`;

      // 1. Upload to private Supabase Storage bucket 'resumes' under {auth.uid()}/{filename}
      // Uses upsert: false on unique timestamp path so Storage INSERT RLS is evaluated cleanly
      const { data: storageData, error: storageErr } = await supabase.storage
        .from('resumes')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType: file.type || undefined
        });

      if (storageErr) {
        if (storageErr.message?.includes('Bucket not found') || storageErr.error === 'Bucket not found') {
          return {
            success: false,
            error: 'Resume storage bucket is not configured on Supabase. Please run Migration 15 SQL script.'
          };
        }
        return {
          success: false,
          error: `Storage upload blocked: ${storageErr.message || 'Failed to upload resume to Supabase Storage.'}`
        };
      }

      const activePath = storageData?.path || filePath;

      // 2. Fetch or create user's profile ID strictly scoped to auth.uid() (never confuse profile.id with user_id)
      let profileId = null;
      try {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', verifiedUserId)
          .maybeSingle();

        if (existingProfile?.id) {
          profileId = existingProfile.id;
        } else {
          const { data: newProfile } = await supabase
            .from('profiles')
            .insert([
              {
                user_id: verifiedUserId,
                full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'Candidate',
                email: authUser.email || '',
                role: 'candidate'
              }
            ])
            .select('id')
            .maybeSingle();
          profileId = newProfile?.id || null;
        }
      } catch (e) {}

      // 3. Insert metadata into 'resumes' database table with user_id = auth.uid()
      const metadataPayload = {
        user_id: verifiedUserId,
        profile_id: profileId,
        file_name: file.name,
        file_path: activePath,
        file_type: file.type || file.name.split('.').pop()?.toUpperCase() || 'DOCUMENT',
        file_size: file.size,
        uploaded_at: new Date().toISOString(),
        created_at: new Date().toISOString()
      };

      const { data: dbData, error: dbErr } = await supabase
        .from('resumes')
        .insert([metadataPayload])
        .select()
        .single();

      if (dbErr || !dbData) {
        // Clean up orphan file if DB insert failed
        try {
          await supabase.storage.from('resumes').remove([activePath]);
        } catch (e) {}
        return {
          success: false,
          error: `Resume record insert blocked: ${dbErr?.message || 'Failed to save resume metadata in database.'}`
        };
      }

      // 4. Generate signed download URL
      let downloadUrl = '';
      try {
        const { data: signedData } = await supabase.storage
          .from('resumes')
          .createSignedUrl(activePath, 3600);
        downloadUrl = signedData?.signedUrl || '';
      } catch (e) {}

      // Clear any stale local analysis cache for this user
      try {
        localStorage.removeItem('career_ai_resume_analysis_' + verifiedUserId);
        localStorage.removeItem('career_ai_active_resume_' + verifiedUserId);
      } catch (e) {}

      return {
        success: true,
        resume: {
          ...dbData,
          downloadUrl
        }
      };
    } catch (err) {
      console.error('Unexpected error uploading resume:', err);
      return { success: false, error: err.message || 'Failed to upload resume file.' };
    }
  },

  // Fetch all resumes belonging strictly to the authenticated user
  async getUserResumes(providedUserId) {
    const { user: authUser } = await resolveAuthenticatedAuthUser();
    const effectiveUserId = authUser?.id || providedUserId;
    if (!effectiveUserId) return { success: false, resumes: [] };
    try {
      const { data, error } = await supabase
        .from('resumes')
        .select('*')
        .eq('user_id', effectiveUserId)
        .order('uploaded_at', { ascending: false });

      if (error) throw error;

      const withUrls = await Promise.all(
        (data || []).map(async (item) => {
          let downloadUrl = '';
          try {
            const { data: signedData } = await supabase.storage
              .from('resumes')
              .createSignedUrl(item.file_path, 3600);
            downloadUrl = signedData?.signedUrl || '';
          } catch (e) {}
          return { ...item, downloadUrl };
        })
      );

      return { success: true, resumes: withUrls };
    } catch (err) {
      console.warn('Failed to list user resumes from Supabase:', err);
      return { success: false, resumes: [], error: err.message };
    }
  },

  // Fetch current user's latest uploaded resume
  async getLatestResume(providedUserId) {
    const { user: authUser } = await resolveAuthenticatedAuthUser();
    const effectiveUserId = authUser?.id || providedUserId;
    if (!effectiveUserId) return { success: true, resume: null };
    try {
      const { data, error } = await supabase
        .from('resumes')
        .select('*')
        .eq('user_id', effectiveUserId)
        .order('uploaded_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        let downloadUrl = '';
        try {
          const { data: signedData } = await supabase.storage
            .from('resumes')
            .createSignedUrl(data.file_path, 3600);
          downloadUrl = signedData?.signedUrl || '';
        } catch (e) {}

        return { success: true, resume: { ...data, downloadUrl } };
      }

      return { success: true, resume: null };
    } catch (err) {
      console.warn('Failed to query resumes table from Supabase:', err);
      return { success: false, resume: null, error: err.message };
    }
  },

  // Delete resume from Supabase Storage and database table
  async deleteResume(providedUserId, resumeId, filePath) {
    const { user: authUser } = await resolveAuthenticatedAuthUser();
    const effectiveUserId = authUser?.id || providedUserId;
    try {
      if (filePath) {
        try {
          await supabase.storage.from('resumes').remove([filePath]);
        } catch (e) {}
      }

      if (resumeId && effectiveUserId) {
        try {
          await supabase
            .from('resume_analysis')
            .delete()
            .eq('resume_id', resumeId)
            .eq('user_id', effectiveUserId);
        } catch (e) {}

        try {
          await supabase
            .from('resumes')
            .delete()
            .eq('id', resumeId)
            .eq('user_id', effectiveUserId);
        } catch (e) {}
      }
    } catch (err) {
      console.warn('Error deleting resume:', err);
    } finally {
      try {
        if (effectiveUserId) {
          localStorage.removeItem('career_ai_active_resume_' + effectiveUserId);
          localStorage.removeItem('career_ai_resume_analysis_' + effectiveUserId);
        }
      } catch (e) {}
    }

    return { success: true };
  },

  // Replace old resume with new resume
  async replaceResume(userId, file, oldResumeId, oldFilePath) {
    if (oldResumeId || oldFilePath) {
      await this.deleteResume(userId, oldResumeId, oldFilePath);
    }
    return await this.uploadResume(userId, file);
  },

  // Trigger AI Resume Analysis via Backend API (backend handles extraction, AI scoring & Supabase persistence)
  async analyzeResume(userId, resumeId, rawText = '') {
    try {
      if (!userId) {
        return { success: false, error: 'Authentication required to analyze resume.' };
      }

      let activeResumeUuid = isUUID(resumeId) ? resumeId : null;

      if (!activeResumeUuid) {
        const { data, error } = await supabase
          .from('resumes')
          .select('id')
          .eq('user_id', userId)
          .order('uploaded_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && data?.id && isUUID(data.id)) {
          activeResumeUuid = data.id;
        }
      }

      if (!activeResumeUuid && !rawText) {
        return { success: false, error: 'Please upload a valid resume file before running AI analysis.' };
      }

      const targetPath = activeResumeUuid ? `/resumes/${activeResumeUuid}/analyze` : '/resumes/analyze';
      const bodyPayload = { resumeId: activeResumeUuid || null };
      if (rawText && typeof rawText === 'string' && rawText.trim().length > 0) {
        bodyPayload.rawText = rawText;
      }

      const response = await api.post(targetPath, bodyPayload);

      if (!response.data || !response.data.success || !response.data.analysis) {
        throw new Error(response.data?.message || 'Failed to generate AI analysis.');
      }

      const normalized = normalizeResumeAnalysis(response.data.analysis);
      if (!normalized || !hasValidAnalysisScores(normalized)) {
        throw new Error('Invalid AI analysis response: dynamic resume scores were missing.');
      }

      return { success: true, analysis: normalized, resumeId: response.data.resumeId || activeResumeUuid };
    } catch (err) {
      console.error('Error analyzing resume:', err);
      return {
        success: false,
        error: err.response?.data?.message || err.message || 'Failed to analyze resume.'
      };
    }
  },

  // Fetch stored analysis strictly for the authenticated user and selected resume
  async getAnalysis(userId, resumeId) {
    if (!userId) {
      return { success: false, analysis: null };
    }

    if (resumeId !== undefined && resumeId !== null && !isUUID(resumeId)) {
      return { success: false, analysis: null };
    }

    // 1. Query Supabase resume_analysis strictly scoped to user_id (+ resume_id if specified)
    try {
      let query = supabase
        .from('resume_analysis')
        .select('*')
        .eq('user_id', userId);

      if (isUUID(resumeId)) {
        query = query.eq('resume_id', resumeId);
      } else {
        query = query.order('updated_at', { ascending: false }).limit(1);
      }

      const { data, error } = await query.maybeSingle();

      if (!error && data) {
        if (isUUID(resumeId) && data.resume_id !== resumeId) {
          return { success: false, analysis: null };
        }
        const normalized = normalizeResumeAnalysis(data);
        if (normalized && hasValidAnalysisScores(normalized)) {
          return { success: true, analysis: normalized };
        }
      }
    } catch (e) {}

    // 2. Fallback to Backend API scoped by resumeId
    try {
      const endpoint = isUUID(resumeId) ? `/resumes/${resumeId}/analysis` : '/resumes/analysis';
      const res = await api.get(endpoint);
      if (res.data?.success && res.data.analysis) {
        if (isUUID(resumeId) && res.data.analysis.resume_id && res.data.analysis.resume_id !== resumeId) {
          return { success: false, analysis: null };
        }
        const normalized = normalizeResumeAnalysis(res.data.analysis);
        if (normalized && hasValidAnalysisScores(normalized)) {
          return { success: true, analysis: normalized };
        }
      }
    } catch (e) {}

    return { success: false, analysis: null };
  }
};

export default resumeService;
