const crypto = require('crypto');

/**
 * Deterministic Resume Scoring & AI Feedback Validation Service
 *
 * Fixed 100-Point Rubric:
 *   - Skills:         30 points
 *   - Projects:       25 points
 *   - Experience:     20 points
 *   - Education:      15 points
 *   - Resume quality: 10 points
 *
 * All numeric scores are computed purely deterministically from the normalized
 * extracted resume text (`rawText`), never taken from stochastic LLM numbers.
 */

const RUBRIC_MAX_POINTS = {
  skills: 30,
  projects: 25,
  experience: 20,
  education: 15,
  resume_quality: 10
};

const SKILL_DICTIONARY = {
  frontend: [
    'HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Next.js', 'Vue', 'Angular',
    'Redux', 'Tailwind CSS', 'Bootstrap', 'Sass', 'WebGL', 'Three.js', 'GSAP', 'Figma', 'UI/UX'
  ],
  backend: [
    'Node.js', 'Express', 'Python', 'Django', 'Flask', 'FastAPI', 'Java', 'Spring Boot',
    'Go', 'Golang', 'Rust', 'C++', 'C#', '.NET', 'PHP', 'Laravel', 'Ruby', 'Rails',
    'REST API', 'GraphQL', 'Microservices', 'WebSockets', 'JWT', 'OAuth'
  ],
  databases: [
    'SQL', 'PostgreSQL', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'NoSQL', 'Prisma',
    'Supabase', 'Firebase', 'DynamoDB', 'Elasticsearch', 'Oracle'
  ],
  cloudDevops: [
    'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'Linux', 'Git', 'GitHub',
    'GitLab', 'CI/CD', 'GitHub Actions', 'Jenkins', 'Nginx', 'Vercel', 'Render'
  ],
  dataAi: [
    'Machine Learning', 'Deep Learning', 'NLP', 'LLM', 'TensorFlow', 'PyTorch', 'Scikit-learn',
    'Pandas', 'NumPy', 'Matplotlib', 'Power BI', 'Tableau', 'Excel', 'Spark', 'Hadoop',
    'Kafka', 'Snowflake', 'ETL', 'Data Analysis', 'Data Science', 'SQL Server', 'OpenAI'
  ],
  mobileQaSecurity: [
    'React Native', 'Flutter', 'Swift', 'Kotlin', 'Android', 'iOS',
    'Jest', 'Mocha', 'Chai', 'Cypress', 'Playwright', 'Selenium', 'JUnit', 'PyTest',
    'Cybersecurity', 'Postman', 'Swagger'
  ]
};

const SOFT_SKILL_TERMS = [
  'Leadership', 'Communication', 'Problem Solving', 'Teamwork', 'Collaboration',
  'Agile', 'Scrum', 'Time Management', 'Analytical Thinking', 'Critical Thinking',
  'Mentoring', 'Adaptability', 'Presentation', 'Project Management', 'Cross-functional'
];

const ALL_TECH_MATCHERS = Object.entries(SKILL_DICTIONARY).flatMap(([domain, skills]) =>
  skills.map((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const startBound = /^[A-Za-z0-9]/.test(skill) ? '(?<![A-Za-z0-9_])' : '';
    const endBound = /[A-Za-z0-9]$/.test(skill) ? '(?![A-Za-z0-9_+.#])' : '';
    return {
      domain,
      skill,
      regex: new RegExp(`${startBound}${escaped}${endBound}`, 'i')
    };
  })
);

const SOFT_SKILL_MATCHERS = SOFT_SKILL_TERMS.map((term) => {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    term,
    regex: new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`, 'i')
  };
});

function normalizeResumeTextForHash(rawText = '') {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function computeContentHash(rawText = '') {
  const normalized = normalizeResumeTextForHash(rawText);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function normalizeStringArray(val) {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function inspectResumeStructure(rawText = '') {
  const text = normalizeResumeTextForHash(rawText);
  const words = text.split(/\s+/).filter(Boolean);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const bulletLines = lines.filter((l) => /^([•\-*●▪◦]|\d+[.)])\s+/.test(l));

  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}/.test(text);
  const hasLinks = /(?:github\.com|linkedin\.com|https?:\/\/)/i.test(text);
  const detectedSections = [];

  const sectionPatterns = [
    ['Summary/Objective', /\b(summary|objective|profile|about)\b/i],
    ['Skills', /\b(skills|technologies|technical stack|competencies|tools)\b/i],
    ['Experience', /\b(experience|employment|internship|work history)\b/i],
    ['Projects', /\b(projects|portfolio|key implementations)\b/i],
    ['Education', /\b(education|academic|degree|university|college|b\.?tech|b\.?e|b\.?sc|b\.?com|bca|m\.?sc|m\.?tech|mca)\b/i],
    ['Certifications', /\b(certifications?|licenses?|awards?|achievements?)\b/i]
  ];

  for (const [label, regex] of sectionPatterns) {
    if (regex.test(text)) detectedSections.push(label);
  }

  return {
    wordCount: words.length,
    characterCount: text.length,
    lineCount: lines.length,
    bulletCount: bulletLines.length,
    hasEmail,
    hasPhone,
    hasLinks,
    detectedSections
  };
}

/**
 * Extract the text slice belonging to a specific resume section heading.
 */
function extractSectionSlice(rawText = '', targetHeadings = []) {
  const lines = normalizeResumeTextForHash(rawText).split('\n');
  const headingRegex = /^(summary|objective|profile|about|skills|technical skills|core competencies|technologies|experience|work experience|internships?|employment|projects?|personal projects?|academic projects?|education|academic background|certifications?|achievements?|awards?)\s*:?\s*$/i;
  const targetSet = new Set(targetHeadings.map((h) => h.toLowerCase()));

  let capturing = false;
  const captured = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const cleanedHeading = trimmed.replace(/[:\-–—]+$/, '').trim().toLowerCase();

    if (trimmed.length > 0 && trimmed.length <= 45 && headingRegex.test(trimmed)) {
      if (targetSet.has(cleanedHeading) || targetHeadings.some((t) => cleanedHeading.includes(t.toLowerCase()))) {
        capturing = true;
        continue;
      }
      if (capturing) break;
    } else if (capturing) {
      captured.push(trimmed);
    }
  }

  return captured.join('\n').trim();
}

function scoreSkillsDeterministic(text) {
  const matchedTech = [];
  const domainsHit = new Set();

  for (const m of ALL_TECH_MATCHERS) {
    if (m.regex.test(text)) {
      matchedTech.push(m.skill);
      domainsHit.add(m.domain);
    }
  }

  const matchedSoft = [];
  for (const m of SOFT_SKILL_MATCHERS) {
    if (m.regex.test(text)) {
      matchedSoft.push(m.term);
    }
  }

  const hasSkillsSection = /\b(skills|technical stack|technologies|competencies|tools)\b/i.test(text);
  const sectionPts = hasSkillsSection ? 4 : 0;
  const techBreadthPts = Math.min(22, Math.round(matchedTech.length * 2.2));
  const domainPts = domainsHit.size >= 3 ? 2 : domainsHit.size === 2 ? 1 : 0;
  const softPts = matchedSoft.length >= 2 ? 2 : matchedSoft.length === 1 ? 1 : 0;

  const points = Math.max(0, Math.min(RUBRIC_MAX_POINTS.skills, sectionPts + techBreadthPts + domainPts + softPts));

  return {
    points,
    maxPoints: RUBRIC_MAX_POINTS.skills,
    percentage: Math.round((points / RUBRIC_MAX_POINTS.skills) * 100),
    matchedTech,
    matchedSoft,
    domainsCount: domainsHit.size,
    evidence: `${matchedTech.length} technical skills detected across ${domainsHit.size} domains${matchedSoft.length > 0 ? ` and ${matchedSoft.length} soft skills` : ''}${hasSkillsSection ? ' with a dedicated Skills section' : ''}.`
  };
}

function scoreProjectsDeterministic(text) {
  const hasProjectsHeading = /\b(projects?|portfolio|key implementations)\b/i.test(text);
  const projectSlice = extractSectionSlice(text, ['project', 'projects', 'personal projects', 'academic projects']);
  const inspectArea = projectSlice || text;

  const projectLines = inspectArea
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Count distinct project items via bullet headers, titles with tech/pipe dividers, or project action blocks
  let projectEntrySignals = 0;
  if (projectSlice) {
    const titleLikeLines = projectLines.filter(
      (l) =>
        /^([•\-*●▪◦]|\d+[.)])\s+/.test(l) ||
        (/\|/.test(l) && l.length <= 120) ||
        /\b(built|developed|created|engineered|designed|implemented)\b/i.test(l)
    );
    projectEntrySignals = titleLikeLines.length;
  } else {
    const inlineProjectHits = text.match(/\b(project\s*\d*|developed a|built a|created a|implemented a|github\.com\/[^\s]+)\b/gi) || [];
    projectEntrySignals = inlineProjectHits.length;
  }

  const estimatedProjects = Math.min(4, Math.max(0, projectSlice ? Math.ceil(projectEntrySignals / 2) || (projectLines.length > 1 ? 1 : 0) : Math.min(2, projectEntrySignals)));

  const projectTechHits = [];
  for (const m of ALL_TECH_MATCHERS) {
    if (m.regex.test(inspectArea)) {
      projectTechHits.push(m.skill);
    }
  }

  const implSignals = (inspectArea.match(/\b(api|database|auth|jwt|docker|deploy|deployed|responsive|dashboard|real-?time|testing|ci\/cd|github\.com|vercel|netlify|render)\b/gi) || []).length;

  const headingPts = hasProjectsHeading ? 5 : 0;
  const countPts = estimatedProjects >= 3 ? 8 : estimatedProjects === 2 ? 6 : estimatedProjects === 1 ? 4 : 0;
  const techDepthPts = projectSlice || estimatedProjects > 0 ? Math.min(7, Math.round(projectTechHits.length * 1.4)) : 0;
  const practicalPts = projectSlice || estimatedProjects > 0 ? Math.min(5, Math.ceil(implSignals / 2)) : 0;

  const points = Math.max(0, Math.min(RUBRIC_MAX_POINTS.projects, headingPts + countPts + techDepthPts + practicalPts));

  return {
    points,
    maxPoints: RUBRIC_MAX_POINTS.projects,
    percentage: Math.round((points / RUBRIC_MAX_POINTS.projects) * 100),
    estimatedProjects,
    projectTechCount: projectTechHits.length,
    evidence: `${hasProjectsHeading ? 'Projects section present' : 'No dedicated Projects section'}; ~${estimatedProjects} project signal(s) incorporating ${projectTechHits.length} technical keywords.`
  };
}

function scoreExperienceDeterministic(text) {
  const hasExpHeading = /\b(experience|work experience|employment|work history|internships?)\b/i.test(text);
  const expSlice = extractSectionSlice(text, ['experience', 'work experience', 'employment', 'internship', 'internships', 'work history']);
  const area = expSlice || text;

  const dateRanges = area.match(/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\b20\d{2})\s*[-–to]+\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|20\d{2}|present|current)/gi) || [];
  const roleKeywords = area.match(/\b(intern|internship|software engineer|developer|analyst|associate|consultant|trainee|freelance|lead|architect)\b/gi) || [];
  const actionVerbs = area.match(/\b(built|developed|designed|engineered|implemented|optimized|reduced|increased|improved|automated|managed|led|collaborated|deployed|architected|delivered|maintained|migrated)\b/gi) || [];
  const metricMatches = area.match(/(\d+(?:\.\d+)?%|\$\d[\d,]*|₹\d[\d,]*|\d+x|\b\d+\+?\s*(?:users|clients|customers|requests|records|ms|seconds|hours|days|projects|team|engineers|students))/gi) || [];

  const hasRealExperienceSignal = hasExpHeading || dateRanges.length > 0;
  const headingPts = hasExpHeading ? 4 : 0;
  const roleCountSignals = hasRealExperienceSignal ? Math.min(2, Math.max(dateRanges.length, Math.min(2, roleKeywords.length > 0 ? 1 : 0))) : 0;
  const rolePts = roleCountSignals >= 2 ? 6 : roleCountSignals === 1 ? 4 : 0;
  const verbPts = hasRealExperienceSignal ? Math.min(5, Math.ceil(new Set(actionVerbs.map((v) => v.toLowerCase())).size * 0.8)) : Math.min(2, new Set(actionVerbs.map((v) => v.toLowerCase())).size);
  const metricCount = new Set(metricMatches.map((m) => m.toLowerCase())).size;
  const metricPts = metricCount >= 3 ? 5 : metricCount === 2 ? 4 : metricCount === 1 ? 2 : 0;

  const points = Math.max(0, Math.min(RUBRIC_MAX_POINTS.experience, headingPts + rolePts + verbPts + metricPts));

  return {
    points,
    maxPoints: RUBRIC_MAX_POINTS.experience,
    percentage: Math.round((points / RUBRIC_MAX_POINTS.experience) * 100),
    roleSignals: roleCountSignals,
    metricCount,
    evidence: `${hasExpHeading ? 'Experience section detected' : 'No dedicated Work Experience section'} with ${roleCountSignals} role/duration signal(s) and ${metricCount} measurable impact metric(s).`
  };
}

function scoreEducationDeterministic(text) {
  const hasEduHeading = /\b(education|academic|academics|qualification)\b/i.test(text);
  const hasDegree = /\b(b\.?tech|b\.?e\.?|b\.?sc|b\.?com|bca|bba|m\.?tech|mca|m\.?sc|mba|bachelor(?:'s)?|master(?:'s)?|ph\.?d|diploma)\b/i.test(text);
  const hasInstitutionOrYear = /\b(university|institute|college|school|20[0-3]\d)\b/i.test(text);
  const hasAcademicGrade = /\b(cgpa|gpa|percentage|grade|honors|distinction|\d\.\d{1,2}\s*\/\s*(?:10|4))\b/i.test(text);
  const hasCertifications = /\b(certifications?|certified|certificate|aws certified|coursera|udemy|nptel|google cloud|azure fundamentals)\b/i.test(text);

  const headingPts = hasEduHeading ? 3 : 0;
  const degreePts = hasDegree ? 5 : 0;
  const instPts = hasInstitutionOrYear ? 3 : 0;
  const gradePts = hasAcademicGrade ? 2 : 0;
  const certPts = hasCertifications ? 2 : 0;

  const points = Math.max(0, Math.min(RUBRIC_MAX_POINTS.education, headingPts + degreePts + instPts + gradePts + certPts));

  return {
    points,
    maxPoints: RUBRIC_MAX_POINTS.education,
    percentage: Math.round((points / RUBRIC_MAX_POINTS.education) * 100),
    hasDegree,
    hasCertifications,
    evidence: `${hasDegree ? 'Formal degree detected' : 'No explicit degree keyword found'}${hasInstitutionOrYear ? ' with institution/year info' : ''}${hasAcademicGrade ? ', academic score included' : ''}${hasCertifications ? ', certifications listed' : ''}.`
  };
}

function scoreQualityDeterministic(structure) {
  const emailPts = structure.hasEmail ? 2 : 0;
  const phonePts = structure.hasPhone ? 1 : 0;
  const linksPts = structure.hasLinks ? 1 : 0;
  const sectionsCount = structure.detectedSections.length;
  const sectionsPts = sectionsCount >= 4 ? 3 : sectionsCount >= 2 ? 2 : sectionsCount === 1 ? 1 : 0;
  const lengthPts =
    structure.wordCount >= 180 && structure.wordCount <= 950
      ? 2
      : structure.wordCount >= 100 && structure.wordCount <= 1400
        ? 1
        : 0;
  const bulletPts = structure.bulletCount >= 4 || structure.lineCount >= 12 ? 1 : 0;

  const points = Math.max(0, Math.min(RUBRIC_MAX_POINTS.resume_quality, emailPts + phonePts + linksPts + sectionsPts + lengthPts + bulletPts));

  // Fine-grained 0-100 ATS formatting score derived purely from deterministic structural signals
  const atsRaw =
    (structure.hasEmail ? 18 : 0) +
    (structure.hasPhone ? 12 : 0) +
    (structure.hasLinks ? 15 : 0) +
    Math.min(30, sectionsCount * 6) +
    (structure.wordCount >= 180 && structure.wordCount <= 950 ? 15 : structure.wordCount >= 100 ? 8 : 0) +
    (structure.bulletCount >= 5 ? 10 : structure.bulletCount >= 2 ? 6 : 2);

  const atsScore = Math.max(0, Math.min(100, Math.round(atsRaw)));

  return {
    points,
    maxPoints: RUBRIC_MAX_POINTS.resume_quality,
    percentage: Math.round((points / RUBRIC_MAX_POINTS.resume_quality) * 100),
    atsScore,
    evidence: `Word count: ${structure.wordCount}; ${sectionsCount} standard sections (${structure.detectedSections.join(', ') || 'None'}); Contact signals: email=${structure.hasEmail}, phone=${structure.hasPhone}, links=${structure.hasLinks}.`
  };
}

/**
 * Pure deterministic scoring calculation from rawText alone.
 * Identical resume text ALWAYS produces bit-for-bit identical numeric scores.
 */
function scoreResumeDeterministically(rawText = '') {
  const cleanText = normalizeResumeTextForHash(rawText);
  const structure = inspectResumeStructure(cleanText);
  const contentHash = computeContentHash(cleanText);

  const skillsEval = scoreSkillsDeterministic(cleanText);
  const projectsEval = scoreProjectsDeterministic(cleanText);
  const experienceEval = scoreExperienceDeterministic(cleanText);
  const educationEval = scoreEducationDeterministic(cleanText);
  const qualityEval = scoreQualityDeterministic(structure);

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      skillsEval.points +
      projectsEval.points +
      experienceEval.points +
      educationEval.points +
      qualityEval.points
    )
  );

  const skillsScore = skillsEval.percentage;
  const experienceScore = Math.round(
    ((projectsEval.points + experienceEval.points) /
      (RUBRIC_MAX_POINTS.projects + RUBRIC_MAX_POINTS.experience)) *
      100
  );
  const atsReadiness = qualityEval.atsScore;
  const formattingScore = atsReadiness;

  const rubricBreakdown = {
    skills: {
      points: skillsEval.points,
      maxPoints: RUBRIC_MAX_POINTS.skills,
      score: skillsEval.percentage,
      weight: 30,
      weightedContribution: skillsEval.points,
      explanation: skillsEval.evidence
    },
    projects: {
      points: projectsEval.points,
      maxPoints: RUBRIC_MAX_POINTS.projects,
      score: projectsEval.percentage,
      weight: 25,
      weightedContribution: projectsEval.points,
      explanation: projectsEval.evidence
    },
    experience: {
      points: experienceEval.points,
      maxPoints: RUBRIC_MAX_POINTS.experience,
      score: experienceEval.percentage,
      weight: 20,
      weightedContribution: experienceEval.points,
      explanation: experienceEval.evidence
    },
    education: {
      points: educationEval.points,
      maxPoints: RUBRIC_MAX_POINTS.education,
      score: educationEval.percentage,
      weight: 15,
      weightedContribution: educationEval.points,
      explanation: educationEval.evidence
    },
    resume_quality: {
      points: qualityEval.points,
      maxPoints: RUBRIC_MAX_POINTS.resume_quality,
      score: qualityEval.percentage,
      weight: 10,
      weightedContribution: qualityEval.points,
      explanation: qualityEval.evidence
    }
  };

  return {
    contentHash,
    overallScore,
    scores: {
      overall: overallScore,
      atsReadiness,
      skillsScore,
      experienceScore,
      formattingScore
    },
    rubricBreakdown,
    structuralMetrics: structure,
    detectedSkills: skillsEval.matchedTech,
    detectedSoftSkills: skillsEval.matchedSoft,
    deterministicExplanations: {
      overall: `Deterministic score ${overallScore}/100: Skills ${skillsEval.points}/30, Projects ${projectsEval.points}/25, Experience ${experienceEval.points}/20, Education ${educationEval.points}/15, Resume Quality ${qualityEval.points}/10.`,
      atsReadiness: qualityEval.evidence,
      skillsScore: skillsEval.evidence,
      experienceScore: `${projectsEval.evidence} ${experienceEval.evidence}`,
      formattingScore: qualityEval.evidence
    }
  };
}

/**
 * Combines deterministic backend numeric scores with Groq qualitative extraction & feedback.
 */
function validateAndScoreAnalysis(aiResult, rawText, metadata = {}) {
  if (!aiResult || typeof aiResult !== 'object' || Array.isArray(aiResult)) {
    const err = new Error('Invalid AI analysis response: expected a structured JSON object.');
    err.statusCode = 502;
    throw err;
  }

  if (typeof aiResult.summary !== 'string' || aiResult.summary.trim().length < 15) {
    const err = new Error('Invalid AI analysis response: missing candidate summary.');
    err.statusCode = 502;
    throw err;
  }

  // Always compute numeric scores deterministically from rawText (ignoring any LLM numbers)
  const det = scoreResumeDeterministically(rawText);

  const rawExplanations = aiResult.score_explanations && typeof aiResult.score_explanations === 'object'
    ? aiResult.score_explanations
    : {};

  const pickExplanation = (aiText, detFallback) =>
    typeof aiText === 'string' && aiText.trim().length >= 12 ? aiText.trim() : detFallback;

  // Merge deterministically matched skills with LLM-extracted skills so UI badges are rich & accurate
  const llmTechSkills = normalizeStringArray(aiResult.technical_skills);
  const llmSoftSkills = normalizeStringArray(aiResult.soft_skills);
  const technical_skills = [...new Set([...det.detectedSkills, ...llmTechSkills])];
  const soft_skills = [...new Set([...det.detectedSoftSkills, ...llmSoftSkills])];
  const llmCombined = normalizeStringArray(aiResult.skills);
  const skills = [...new Set([...technical_skills, ...soft_skills, ...llmCombined])];

  const education = Array.isArray(aiResult.education) ? aiResult.education : [];
  const experience = Array.isArray(aiResult.experience) ? aiResult.experience : [];
  const projects = Array.isArray(aiResult.projects) ? aiResult.projects : [];
  const certifications = Array.isArray(aiResult.certifications) ? aiResult.certifications : [];
  const strengths = normalizeStringArray(aiResult.strengths);
  const weaknesses = normalizeStringArray(aiResult.weaknesses);
  const missing_skills = normalizeStringArray(aiResult.missing_skills);
  const recommended_roles = normalizeStringArray(aiResult.recommended_roles);
  const improvement_suggestions = normalizeStringArray(
    aiResult.improvement_suggestions || aiResult.suggestions
  );

  return {
    content_hash: det.contentHash,
    overall_score: det.overallScore,
    summary: aiResult.summary.trim(),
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
    scores: det.scores,
    score_explanations: {
      overall: pickExplanation(rawExplanations.overall, det.deterministicExplanations.overall),
      atsReadiness: pickExplanation(rawExplanations.atsReadiness, det.deterministicExplanations.atsReadiness),
      skillsScore: pickExplanation(rawExplanations.skillsScore, det.deterministicExplanations.skillsScore),
      experienceScore: pickExplanation(rawExplanations.experienceScore, det.deterministicExplanations.experienceScore),
      formattingScore: pickExplanation(rawExplanations.formattingScore, det.deterministicExplanations.formattingScore)
    },
    rubric_breakdown: det.rubricBreakdown,
    structural_metrics: det.structuralMetrics,
    personalInfo: aiResult.personalInfo && typeof aiResult.personalInfo === 'object'
      ? aiResult.personalInfo
      : { fullName: '', email: '', phone: '', location: '' },
    ai_provider: metadata.provider || null,
    ai_model: metadata.model || null,
    analyzed_at: new Date().toISOString()
  };
}

module.exports = {
  RUBRIC_MAX_POINTS,
  computeContentHash,
  inspectResumeStructure,
  scoreResumeDeterministically,
  validateAndScoreAnalysis
};
