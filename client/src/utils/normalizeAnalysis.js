// Utility helper to safely normalize resume analysis data from AI/API/Database
// Never injects hardcoded fake scores (e.g. 84, 82, 88, 78) or mock candidate content.

export function ensureArray(val, defaultFallback = []) {
  if (!val) return defaultFallback;
  if (Array.isArray(val)) return val.filter(Boolean);

  if (typeof val === 'object') {
    const flattened = [];
    Object.values(val).forEach((v) => {
      if (Array.isArray(v)) {
        flattened.push(...v.filter(Boolean));
      } else if (typeof v === 'string' && v.trim()) {
        flattened.push(v.trim());
      }
    });
    return flattened.length > 0 ? flattened : defaultFallback;
  }

  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
      if (typeof parsed === 'object' && parsed !== null) {
        return ensureArray(parsed, defaultFallback);
      }
    } catch (e) {}
    return val.split(',').map((s) => s.trim()).filter(Boolean);
  }

  return defaultFallback;
}

export function clampScore(val) {
  if (val === null || val === undefined || val === '') return null;
  let numeric = val;
  if (typeof val === 'object' && !Array.isArray(val)) {
    numeric = val.score ?? val.value;
  }
  if (typeof numeric === 'string') {
    const cleaned = numeric.replace(/%/g, '').trim();
    if (!cleaned) return null;
    numeric = Number(cleaned);
  }
  if (typeof numeric !== 'number' || !Number.isFinite(numeric)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

export function hasValidAnalysisScores(analysis) {
  if (!analysis || typeof analysis !== 'object') return false;
  return (
    clampScore(analysis.overall_score ?? analysis.scores?.overall) !== null &&
    clampScore(analysis.scores?.atsReadiness ?? analysis.ats_score) !== null &&
    clampScore(analysis.scores?.skillsScore ?? analysis.skill_score) !== null &&
    clampScore(analysis.scores?.experienceScore ?? analysis.experience_score) !== null
  );
}

export function normalizeResumeAnalysis(data = {}) {
  if (!data || typeof data !== 'object') return null;

  const extracted = data.extracted_data && typeof data.extracted_data === 'object' ? data.extracted_data : {};
  const merged = { ...extracted, ...data };

  const technical_skills = ensureArray(
    merged.technical_skills || merged.skills?.technical || merged.skills?.programmingLanguages,
    []
  );

  const soft_skills = ensureArray(
    merged.soft_skills || merged.skills?.softSkills,
    []
  );

  const rawSkills = ensureArray(merged.skills, []);
  const skills = rawSkills.length > 0 ? rawSkills : [...new Set([...technical_skills, ...soft_skills])];

  const education = ensureArray(merged.education, []);
  const experience = ensureArray(merged.experience, []);
  const projects = ensureArray(merged.projects, []);
  const certifications = ensureArray(merged.certifications, []);
  const strengths = ensureArray(merged.strengths, []);
  const weaknesses = ensureArray(merged.weaknesses, []);
  const missing_skills = ensureArray(merged.missing_skills, []);
  const recommended_roles = ensureArray(merged.recommended_roles, []);
  const improvement_suggestions = ensureArray(
    merged.improvement_suggestions || merged.suggestions,
    []
  );

  const nestedScores = merged.scores && typeof merged.scores === 'object' ? merged.scores : {};
  const extractedScores = extracted.scores && typeof extracted.scores === 'object' ? extracted.scores : {};

  const overall_score = clampScore(
    merged.overall_score ?? nestedScores.overall ?? extracted.overall_score ?? extractedScores.overall
  );
  const atsReadiness = clampScore(
    nestedScores.atsReadiness ?? merged.ats_score ?? extractedScores.atsReadiness ?? extracted.ats_score
  );
  const skillsScore = clampScore(
    nestedScores.skillsScore ?? merged.skill_score ?? extractedScores.skillsScore ?? extracted.skill_score
  );
  const experienceScore = clampScore(
    nestedScores.experienceScore ?? merged.experience_score ?? extractedScores.experienceScore ?? extracted.experience_score
  );
  const formattingScore = clampScore(
    nestedScores.formattingScore ?? merged.formatting_score ?? extractedScores.formattingScore ?? atsReadiness
  );

  const score_explanations =
    (merged.score_explanations && typeof merged.score_explanations === 'object' && merged.score_explanations) ||
    (extracted.score_explanations && typeof extracted.score_explanations === 'object' && extracted.score_explanations) ||
    null;

  const rubric_breakdown =
    (merged.rubric_breakdown && typeof merged.rubric_breakdown === 'object' && merged.rubric_breakdown) ||
    (extracted.rubric_breakdown && typeof extracted.rubric_breakdown === 'object' && extracted.rubric_breakdown) ||
    null;

  return {
    ...merged,
    overall_score,
    summary: typeof merged.summary === 'string' ? merged.summary : '',
    skills,
    technical_skills,
    soft_skills,
    education,
    experience,
    projects,
    certifications,
    strengths,
    weaknesses,
    missing_skills,
    recommended_roles,
    improvement_suggestions,
    suggestions: improvement_suggestions,
    score_explanations,
    rubric_breakdown,
    scores: {
      overall: overall_score,
      atsReadiness,
      skillsScore,
      experienceScore,
      formattingScore
    }
  };
}
