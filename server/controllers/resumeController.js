const resumeParserService = require('../services/resumeParserService');
const aiService = require('../services/aiService');
const { computeContentHash, scoreResumeDeterministically } = require('../services/resumeScoringService');
const { createUserClient } = require('../config/supabaseUserClient');

const isUUID = (str) =>
  typeof str === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

function buildAnalysisFromRow(row) {
  if (!row) return null;
  const base = row.extracted_data && typeof row.extracted_data === 'object' ? row.extracted_data : {};
  const existingScores = base.scores && typeof base.scores === 'object' ? base.scores : {};

  const overall = row.overall_score ?? existingScores.overall ?? null;
  const atsReadiness = row.ats_score ?? existingScores.atsReadiness ?? null;
  const skillsScore = row.skill_score ?? existingScores.skillsScore ?? null;
  const experienceScore = row.experience_score ?? existingScores.experienceScore ?? null;
  const formattingScore = row.formatting_score ?? existingScores.formattingScore ?? atsReadiness;

  return {
    ...base,
    id: row.id,
    user_id: row.user_id,
    resume_id: row.resume_id || base.resume_id || null,
    overall_score: overall,
    summary: row.summary || base.summary || '',
    skills: row.skills || base.skills || [],
    technical_skills: row.technical_skills || base.technical_skills || [],
    soft_skills: row.soft_skills || base.soft_skills || [],
    education: row.education || base.education || [],
    experience: row.experience || base.experience || [],
    projects: row.projects || base.projects || [],
    certifications: row.certifications || base.certifications || [],
    strengths: row.strengths || base.strengths || [],
    weaknesses: row.weaknesses || base.weaknesses || [],
    missing_skills: row.missing_skills || base.missing_skills || [],
    recommended_roles: row.recommended_roles || base.recommended_roles || [],
    improvement_suggestions: row.improvement_suggestions || base.improvement_suggestions || [],
    suggestions: row.suggestions || row.improvement_suggestions || base.suggestions || [],
    rubric_breakdown: row.rubric_breakdown || base.rubric_breakdown || null,
    score_explanations: row.score_explanations || base.score_explanations || null,
    ai_provider: row.ai_provider || base.ai_provider || null,
    ai_model: row.ai_model || base.ai_model || null,
    updated_at: row.updated_at || base.analyzed_at || null,
    scores: {
      overall,
      atsReadiness,
      skillsScore,
      experienceScore,
      formattingScore
    }
  };
}

exports.uploadResume = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a PDF, DOC, or DOCX resume file.' });
    }

    const filePath = req.file.path;
    const mimeType = req.file.mimetype;
    const extractedText = await resumeParserService.extractText(filePath, mimeType);

    res.json({
      success: true,
      message: 'Resume file uploaded and text extracted successfully.',
      file: {
        fileName: req.file.originalname,
        filePath: req.file.filename,
        fileSize: req.file.size,
        mimeType: req.file.mimetype
      },
      extractedTextSnippet: extractedText.substring(0, 500) + (extractedText.length > 500 ? '...' : '')
    });
  } catch (err) {
    next(err);
  }
};

exports.analyzeResume = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId || !req.accessToken) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const userClient = createUserClient(req.accessToken);
    const { rawText, resumeId: bodyResumeId } = req.body || {};
    const requestedResumeId = req.params.resumeId || bodyResumeId || null;

    if (requestedResumeId && !isUUID(requestedResumeId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid resume identifier. Please re-upload your resume to Supabase Storage and try again.'
      });
    }

    // Load user profile context for target role relevance (strictly scoped to userId)
    const { data: profile } = await userClient
      .from('profiles')
      .select('id, preferred_roles')
      .eq('user_id', userId)
      .maybeSingle();

    // Locate the target resume record owned by the authenticated user
    let resumeRecord = null;
    if (requestedResumeId) {
      const { data, error } = await userClient
        .from('resumes')
        .select('*')
        .eq('id', requestedResumeId)
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return res.status(404).json({
          success: false,
          message: 'Resume not found or you do not have permission to analyze this file.'
        });
      }
      resumeRecord = data;
    } else if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
      const { data, error } = await userClient
        .from('resumes')
        .select('*')
        .eq('user_id', userId)
        .order('uploaded_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return res.status(400).json({
          success: false,
          message: 'No uploaded resume found for your account. Please upload a PDF, DOC, or DOCX resume first.'
        });
      }
      resumeRecord = data;
    }

    let candidateText = '';
    const resolvedResumeId = resumeRecord?.id || null;

    if (resumeRecord) {
      if (!resumeRecord.file_path) {
        return res.status(400).json({
          success: false,
          message: 'Uploaded resume record is missing its storage file path.'
        });
      }

      // Fetch actual file bytes from private Supabase Storage bucket 'resumes' as the authenticated user
      const { data: fileBlob, error: storageErr } = await userClient.storage
        .from('resumes')
        .download(resumeRecord.file_path);

      if (storageErr || !fileBlob) {
        return res.status(502).json({
          success: false,
          message: `Could not download resume file from Supabase Storage: ${storageErr?.message || 'File unavailable.'}`
        });
      }

      const arrayBuffer = await fileBlob.arrayBuffer();
      const fileBuffer = Buffer.from(arrayBuffer);

      candidateText = await resumeParserService.extractTextFromBuffer(
        fileBuffer,
        resumeRecord.file_type,
        resumeRecord.file_name
      );

      // Persist extracted text on the resume record for auditability
      const { error: textSaveErr } = await userClient
        .from('resumes')
        .update({ raw_text: candidateText.slice(0, 50000) })
        .eq('id', resumeRecord.id)
        .eq('user_id', userId);

      if (textSaveErr) {
        console.warn('Notice saving extracted raw_text to resumes:', textSaveErr.message);
      }
    } else {
      candidateText = resumeParserService.validateExtractedText(rawText, 'submitted resume text');
    }

    // Check existing persisted analysis for (user_id, resolvedResumeId) and compute content hash
    const contentHash = computeContentHash(candidateText);

    let existingQuery = userClient
      .from('resume_analysis')
      .select('*')
      .eq('user_id', userId);

    if (resolvedResumeId) {
      existingQuery = existingQuery.eq('resume_id', resolvedResumeId);
    } else {
      existingQuery = existingQuery.is('resume_id', null);
    }

    const { data: existingRow, error: existingErr } = await existingQuery.maybeSingle();
    if (existingErr) throw existingErr;

    const existingHash = existingRow?.extracted_data?.content_hash;
    const hasDeterministicRubric =
      existingRow?.rubric_breakdown &&
      existingRow.rubric_breakdown.skills &&
      existingRow.rubric_breakdown.resume_quality;

    // If re-analyzing unchanged content that already uses the deterministic rubric, return persisted analysis directly
    if (existingRow?.id && existingHash === contentHash && hasDeterministicRubric && !req.body?.forceRefresh) {
      const detCheck = scoreResumeDeterministically(candidateText);
      const cachedAnalysis = buildAnalysisFromRow(existingRow);

      if (cachedAnalysis && cachedAnalysis.overall_score === detCheck.overallScore) {
        return res.json({
          success: true,
          cached: true,
          message: 'Loaded consistent analysis for unchanged resume content.',
          resumeId: resolvedResumeId,
          analysis: cachedAnalysis
        });
      }
    }

    // Run real Groq qualitative analysis + deterministic backend rubric scoring (no mock fallback)
    const analysis = await aiService.analyzeResume(candidateText, {
      targetRole: Array.isArray(profile?.preferred_roles) ? profile.preferred_roles[0] : '',
      fileName: resumeRecord?.file_name || ''
    });
    analysis.resume_id = resolvedResumeId;
    analysis.content_hash = contentHash;

    // Persist to Supabase resume_analysis isolated by user_id + resume_id
    const nowIso = new Date().toISOString();
    const fullPayload = {
      user_id: userId,
      resume_id: resolvedResumeId,
      profile_id: profile?.id || null,
      overall_score: analysis.overall_score,
      ats_score: analysis.scores.atsReadiness,
      skill_score: analysis.scores.skillsScore,
      experience_score: analysis.scores.experienceScore,
      formatting_score: analysis.scores.formattingScore,
      summary: analysis.summary,
      skills: analysis.skills,
      technical_skills: analysis.technical_skills,
      soft_skills: analysis.soft_skills,
      education: analysis.education,
      experience: analysis.experience,
      projects: analysis.projects,
      certifications: analysis.certifications,
      strengths: analysis.strengths,
      weaknesses: analysis.weaknesses,
      missing_skills: analysis.missing_skills,
      recommended_roles: analysis.recommended_roles,
      improvement_suggestions: analysis.improvement_suggestions,
      suggestions: analysis.suggestions,
      rubric_breakdown: analysis.rubric_breakdown,
      score_explanations: analysis.score_explanations,
      ai_provider: analysis.ai_provider,
      ai_model: analysis.ai_model,
      extracted_data: analysis,
      updated_at: nowIso
    };

    const legacyCompatiblePayload = {
      user_id: userId,
      resume_id: resolvedResumeId,
      profile_id: profile?.id || null,
      overall_score: analysis.overall_score,
      ats_score: analysis.scores.atsReadiness,
      skill_score: analysis.scores.skillsScore,
      experience_score: analysis.scores.experienceScore,
      formatting_score: analysis.scores.formattingScore,
      summary: analysis.summary,
      skills: analysis.skills,
      technical_skills: analysis.technical_skills,
      soft_skills: analysis.soft_skills,
      education: analysis.education,
      experience: analysis.experience,
      projects: analysis.projects,
      strengths: analysis.strengths,
      weaknesses: analysis.weaknesses,
      missing_skills: analysis.missing_skills,
      recommended_roles: analysis.recommended_roles,
      improvement_suggestions: analysis.improvement_suggestions,
      suggestions: analysis.suggestions,
      extracted_data: analysis,
      updated_at: nowIso
    };

    const writeRecord = async (payloadToWrite) => {
      if (existingRow?.id) {
        return userClient
          .from('resume_analysis')
          .update(payloadToWrite)
          .eq('id', existingRow.id)
          .eq('user_id', userId)
          .select()
          .single();
      }
      return userClient
        .from('resume_analysis')
        .insert([payloadToWrite])
        .select()
        .single();
    };

    let { error: dbErr } = await writeRecord(fullPayload);

    // Retry without Migration 11 optional columns if not yet applied in Supabase
    if (dbErr && (dbErr.code === '42703' || dbErr.code === 'PGRST204' || dbErr.message?.includes('column'))) {
      const retryRes = await writeRecord(legacyCompatiblePayload);
      dbErr = retryRes.error;
    }

    if (dbErr) {
      if (dbErr.code === '23505' && dbErr.message?.includes('user_id')) {
        return res.status(409).json({
          success: false,
          message: 'Database migration 11_resume_analysis_per_resume.sql is required to store analyses for multiple resumes per user.'
        });
      }
      throw dbErr;
    }

    // Update profile resume_score for the authenticated user
    const { error: profileErr } = await userClient
      .from('profiles')
      .update({
        resume_score: analysis.overall_score,
        updated_at: nowIso
      })
      .eq('user_id', userId);

    if (profileErr) {
      console.warn('Notice updating profiles.resume_score:', profileErr.message);
    }

    res.json({
      success: true,
      message: 'Resume analysis generated successfully.',
      resumeId: resolvedResumeId,
      analysis
    });
  } catch (err) {
    if (err.statusCode) {
      res.status(err.statusCode);
    }
    next(err);
  }
};

exports.getAnalysis = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId || !req.accessToken) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }

    const userClient = createUserClient(req.accessToken);
    const requestedResumeId = req.params.resumeId || req.query.resumeId || null;

    if (requestedResumeId && !isUUID(requestedResumeId)) {
      return res.status(400).json({ success: false, message: 'Invalid resume identifier.' });
    }

    let query = userClient
      .from('resume_analysis')
      .select('*')
      .eq('user_id', userId);

    if (requestedResumeId) {
      query = query.eq('resume_id', requestedResumeId);
    } else {
      query = query.order('updated_at', { ascending: false }).limit(1);
    }

    const { data, error } = await query.maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(404).json({ success: false, message: 'No analysis found for this resume.' });
    }

    const normalized = buildAnalysisFromRow(data);

    res.json({
      success: true,
      resumeId: data.resume_id || requestedResumeId || null,
      analysis: normalized
    });
  } catch (err) {
    next(err);
  }
};
