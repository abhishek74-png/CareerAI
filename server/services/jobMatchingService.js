const aiService = require('./aiService');

const SKILL_ALIASES = {
  'react.js': 'react',
  reactjs: 'react',
  'node.js': 'nodejs',
  node: 'nodejs',
  'express.js': 'express',
  expressjs: 'express',
  'next.js': 'nextjs',
  next: 'nextjs',
  'vue.js': 'vue',
  vuejs: 'vue',
  'angular.js': 'angular',
  angularjs: 'angular',
  mongo: 'mongodb',
  postgres: 'postgresql',
  psql: 'postgresql',
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  tailwind: 'tailwind css',
  tailwindcss: 'tailwind css',
  rest: 'rest api',
  'restful api': 'rest api',
  'restful apis': 'rest api',
  ml: 'machine learning',
  dl: 'deep learning',
  golang: 'go'
};

class JobMatchingService {
  normalizeSkill(skill) {
    if (!skill) return '';
    const cleaned = String(skill)
      .trim()
      .toLowerCase()
      .replace(/[()]/g, '')
      .replace(/\s+/g, ' ');
    return SKILL_ALIASES[cleaned] || cleaned;
  }

  skillsMatch(reqSkill, candidateSkillSet, candidateText = '') {
    const normReq = this.normalizeSkill(reqSkill);
    if (!normReq) return false;
    if (candidateSkillSet.has(normReq)) return true;

    const escaped = normReq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const startBound = /^[a-z0-9]/.test(normReq) ? '(?<![a-z0-9_])' : '';
    const endBound = /[a-z0-9]$/.test(normReq) ? '(?![a-z0-9_+.#])' : '';
    const regex = new RegExp(`${startBound}${escaped}${endBound}`, 'i');

    for (const cSkill of candidateSkillSet) {
      if (regex.test(cSkill)) return true;
    }

    if (candidateText && regex.test(candidateText)) {
      return true;
    }

    return false;
  }

  isFresherFriendlyJob(job = {}) {
    const level = String(job.experience_level || '').toLowerCase();
    const expReq = String(job.experience_required || '').toLowerCase();
    const empType = String(job.employment_type || job.job_type || '').toLowerCase();
    const title = String(job.title || '').toLowerCase();

    return (
      level === 'fresher' ||
      level === 'entry-level' ||
      level === 'internship' ||
      empType === 'internship' ||
      /\bintern(ship)?\b|\bfresher\b|\bentry[\s-]?level\b|\bjunior\b|\bgraduate\b|\btrainee\b|\b0[\s-]*[12]\s*(?:yrs?|years?)\b/.test(
        `${title} ${expReq}`
      )
    );
  }

  extractCandidateExperienceYears(candidateData = {}) {
    const explicitYears =
      candidateData.years_of_experience ??
      candidateData.profile?.years_of_experience ??
      candidateData.experienceYears;

    if (typeof explicitYears === 'number' && !Number.isNaN(explicitYears)) {
      return explicitYears;
    }

    const candExp = String(
      candidateData.experience_level ||
      candidateData.profile?.experience_level ||
      candidateData.resume_analysis?.experience_level ||
      ''
    ).toLowerCase();

    if (/\bfresher\b|\bentry\b|\b0-1\b|\bstudent\b|\bintern\b/.test(candExp)) return 0.5;
    if (/\bjunior\b|\b1-2\b|\b0-2\b/.test(candExp)) return 1.5;
    if (/\bmid\b|\b2-4\b|\b3-5\b/.test(candExp)) return 3;
    if (/\bsenior\b|\blead\b|\b5\+\b/.test(candExp)) return 5;

    const expRows = candidateData.experience || candidateData.resume_analysis?.experience_timeline || [];
    if (Array.isArray(expRows) && expRows.length === 0) return 0;
    if (Array.isArray(expRows) && expRows.length > 0) return Math.min(8, expRows.length * 1.2);

    return 0.5;
  }

  extractJobMinYears(job = {}) {
    const level = String(job.experience_level || '').toLowerCase();
    const expReq = String(job.experience_required || '').toLowerCase();
    const match = expReq.match(/(\d+)/);
    if (match) return parseInt(match[1], 10);
    if (level === 'fresher' || level === 'internship') return 0;
    if (level === 'entry-level') return 0.5;
    if (level === 'mid-level') return 2;
    if (level === 'senior') return 5;
    return null;
  }

  /**
   * Main entrypoint to match a job for an authenticated candidate using
   * resume_analysis, profile, user_skills, education, experience, and projects.
   */
  calculateMatch(candidateData = {}, job = {}) {
    // 1. Gather all candidate skill tokens
    const profileSkills = Array.isArray(candidateData.skills) ? candidateData.skills : [];
    const userSkillsList = Array.isArray(candidateData.user_skills)
      ? candidateData.user_skills.map((s) => (typeof s === 'string' ? s : s?.skill_name || s?.name || ''))
      : [];
    const resumeTechSkills = Array.isArray(candidateData.resume_analysis?.technical_skills)
      ? candidateData.resume_analysis.technical_skills
      : (Array.isArray(candidateData.resume_analysis?.skills) ? candidateData.resume_analysis.skills : []);

    const candidateSkillSet = new Set(
      [...profileSkills, ...userSkillsList, ...resumeTechSkills]
        .map((s) => this.normalizeSkill(s))
        .filter(Boolean)
    );

    const projectList = [
      ...(Array.isArray(candidateData.projects) ? candidateData.projects : []),
      ...(Array.isArray(candidateData.profile?.projects) ? candidateData.profile.projects : []),
      ...(Array.isArray(candidateData.resume_analysis?.projects_list) ? candidateData.resume_analysis.projects_list : []),
      ...(Array.isArray(candidateData.resume_analysis?.projects) ? candidateData.resume_analysis.projects : [])
    ];
    const projectsText = projectList
      .map((p) => (typeof p === 'string' ? p : `${p?.title || p?.name || ''} ${p?.description || ''} ${(p?.tech_stack || p?.technologies || []).join(' ')}`))
      .join(' ');

    const educationList = [
      ...(Array.isArray(candidateData.education) ? candidateData.education : []),
      ...(Array.isArray(candidateData.profile?.education) ? candidateData.profile.education : []),
      ...(Array.isArray(candidateData.resume_analysis?.education_list) ? candidateData.resume_analysis.education_list : []),
      ...(Array.isArray(candidateData.resume_analysis?.education) ? candidateData.resume_analysis.education : [])
    ];
    const educationText = educationList
      .map((e) => (typeof e === 'string' ? e : `${e?.degree || ''} ${e?.field || e?.major || ''} ${e?.institution || ''}`))
      .join(' ');

    const expList = [
      ...(Array.isArray(candidateData.experience) ? candidateData.experience : []),
      ...(Array.isArray(candidateData.resume_analysis?.experience_timeline) ? candidateData.resume_analysis.experience_timeline : [])
    ];
    const expText = expList
      .map((w) => (typeof w === 'string' ? w : `${w?.role || w?.title || ''} ${w?.description || ''}`))
      .join(' ');

    const preferredRoles = [
      ...(Array.isArray(candidateData.preferred_roles) ? candidateData.preferred_roles : []),
      ...(Array.isArray(candidateData.profile?.preferred_roles) ? candidateData.profile.preferred_roles : []),
      ...(Array.isArray(candidateData.resume_analysis?.recommended_roles) ? candidateData.resume_analysis.recommended_roles : [])
    ].filter(Boolean);

    const candidateRichText = `${candidateData.resume_analysis?.executive_summary || ''} ${preferredRoles.join(' ')} ${projectsText} ${expText}`;

    // 2. Extract job skills
    const requiredSkills = (Array.isArray(job.required_skills) ? job.required_skills : [])
      .map((s) => String(s).trim())
      .filter(Boolean);
    const preferredSkills = (Array.isArray(job.preferred_skills) ? job.preferred_skills : [])
      .map((s) => String(s).trim())
      .filter(Boolean);

    const matchedSkills = [];
    const missingSkills = [];

    requiredSkills.forEach((reqSkill) => {
      if (this.skillsMatch(reqSkill, candidateSkillSet, candidateRichText)) {
        matchedSkills.push(reqSkill);
      } else {
        missingSkills.push(reqSkill);
      }
    });

    // 3. Technical Skill Alignment (0 - 55 pts)
    let skillScore = 0;
    if (requiredSkills.length > 0) {
      skillScore = (matchedSkills.length / requiredSkills.length) * 50;
      if (preferredSkills.length > 0) {
        const prefMatches = preferredSkills.filter((p) => {
          const hit = this.skillsMatch(p, candidateSkillSet, candidateRichText);
          if (hit && !matchedSkills.includes(p)) matchedSkills.push(p);
          return hit;
        }).length;
        skillScore += (prefMatches / preferredSkills.length) * 5;
      } else if (matchedSkills.length > 0) {
        skillScore += Math.min(5, matchedSkills.length * 1.25);
      }
    } else {
      const jobText = `${job.title || ''} ${job.description || ''}`;
      let titleOrDescHits = 0;
      for (const cSkill of candidateSkillSet) {
        const escaped = cSkill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(?<![a-z0-9_])${escaped}(?![a-z0-9_])`, 'i').test(jobText)) {
          titleOrDescHits += 1;
        }
      }
      skillScore = Math.min(48, titleOrDescHits * 11);
    }

    // 4. Role & Project Alignment (0 - 20 pts)
    let projectAndRoleScore = 0;
    const projectSkillOverlap = requiredSkills.filter((reqSkill) =>
      this.skillsMatch(reqSkill, new Set(), projectsText)
    ).length;

    if (projectSkillOverlap > 0) {
      projectAndRoleScore += Math.min(10, projectSkillOverlap * 3.5);
    } else if (projectList.length > 0) {
      projectAndRoleScore += 4;
    }

    const jobTitleLower = String(job.title || '').toLowerCase();
    const roleWords = preferredRoles
      .join(' ')
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with'].includes(w));
    const roleOverlap = roleWords.filter((w) => jobTitleLower.includes(w)).length;
    if (roleOverlap > 0) {
      projectAndRoleScore += Math.min(10, roleOverlap * 4);
    }

    // 5. Experience Fit & Fresher Prioritization (0 - 15 pts)
    const candidateYears = this.extractCandidateExperienceYears(candidateData);
    const fresherCandidate = candidateYears <= 1.5;
    const fresherFriendly = this.isFresherFriendlyJob(job);
    const jobMinYears = this.extractJobMinYears(job);

    let experienceScore = 7;
    if (fresherCandidate) {
      if (fresherFriendly) {
        experienceScore = 15;
      } else if (jobMinYears !== null && jobMinYears >= 5) {
        experienceScore = 2;
      } else if (jobMinYears !== null && jobMinYears >= 3) {
        experienceScore = 5;
      } else {
        experienceScore = 9;
      }
    } else if (jobMinYears !== null) {
      if (candidateYears >= jobMinYears) {
        experienceScore = 14;
      } else if (jobMinYears - candidateYears <= 1.5) {
        experienceScore = 10;
      } else {
        experienceScore = 4;
      }
    }

    // 6. Education Fit (0 - 10 pts)
    let educationScore = 5;
    const eduReq = String(job.education_required || '').toLowerCase();
    if (eduReq) {
      const hasTechDegree = /\b(b\.?tech|b\.?e|computer science|cse|it|bca|mca|m\.?tech|b\.?sc)\b/i.test(educationText);
      if (hasTechDegree && /computer|software|cs|engineering|bachelor|degree/i.test(eduReq)) {
        educationScore = 10;
      } else if (educationText.trim().length > 3) {
        educationScore = 7;
      } else {
        educationScore = 3;
      }
    } else if (educationText.trim().length > 3) {
      educationScore = fresherFriendly ? 9 : 7;
    }

    const finalMatchScore = Math.max(
      5,
      Math.min(99, Math.round(skillScore + projectAndRoleScore + experienceScore + educationScore))
    );

    // 7. Evidence-Based Explanations
    const whyItMatches = [];
    if (matchedSkills.length > 0) {
      whyItMatches.push(
        `Matched ${matchedSkills.length}${requiredSkills.length ? ` of ${requiredSkills.length}` : ''} key skills: ${matchedSkills.slice(0, 4).join(', ')}`
      );
    } else {
      whyItMatches.push('Low direct skill overlap; upskilling on listed required technologies will improve readiness');
    }

    if (projectSkillOverlap > 0) {
      whyItMatches.push(`Your projects demonstrate practical use of ${projectSkillOverlap} required technologies`);
    } else if (projectList.length > 0) {
      whyItMatches.push('Supported by your documented portfolio/project experience');
    }

    if (fresherCandidate && fresherFriendly) {
      whyItMatches.push('Fresher-friendly opening suitable for entry-level / early-career applicants');
    } else if (fresherCandidate && jobMinYears !== null && jobMinYears >= 4) {
      whyItMatches.push(`Requires ${job.experience_required || 'senior-level'} experience`);
    }

    if (roleOverlap > 0 && preferredRoles.length > 0) {
      whyItMatches.push(`Aligns with your target role (${preferredRoles[0]})`);
    }

    const matchReason = `${whyItMatches.slice(0, 2).join('. ')}.`;

    return {
      job_id: job.id,
      match_score: finalMatchScore,
      matched_skills: matchedSkills,
      missing_skills: missingSkills,
      match_reason: matchReason,
      why_it_matches: whyItMatches,
      fresher_friendly: fresherFriendly
    };
  }

  /**
   * Helper to enhance match reason with AI context if available
   */
  async generateAIMatchExplanation(candidateData, job, baseMatch) {
    if (!aiService.apiKey || aiService.provider === 'mock') {
      return baseMatch.match_reason;
    }

    try {
      const prompt = `Candidate skills: ${JSON.stringify(baseMatch.matched_skills)}. Job title: "${job.title}". Job required skills: ${JSON.stringify(job.required_skills)}. Score: ${baseMatch.match_score}%.
Explain in 1 concise sentence why this candidate matches this job.
Return JSON: { "explanation": "..." }`;

      const aiRes = await aiService.callLLM(prompt, 'You are a career recommendation AI. Output JSON.');
      if (aiRes && aiRes.explanation) {
        return aiRes.explanation;
      }
    } catch (e) {
      console.warn('AI match explanation notice:', e.message);
    }

    return baseMatch.match_reason;
  }
}

module.exports = new JobMatchingService();
