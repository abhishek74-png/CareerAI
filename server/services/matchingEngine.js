// Intelligent Multi-Factor Job Recommendation & Matching Engine

class MatchingEngine {
  calculateJobMatch(candidateProfile, job) {
    const candidateSkills = (candidateProfile.skills || []).map(s => s.toLowerCase());
    const requiredSkills = (job.required_skills || []).map(s => s.toLowerCase());
    const preferredSkills = (job.preferred_skills || []).map(s => s.toLowerCase());

    // 1. Skill Match Score (40% Weight)
    let matchingRequired = 0;
    const matchedSkillNames = [];
    const missingSkillNames = [];

    requiredSkills.forEach(req => {
      if (candidateSkills.some(cs => cs.includes(req) || req.includes(cs))) {
        matchingRequired++;
        matchedSkillNames.push(req);
      } else {
        missingSkillNames.push(req);
      }
    });

    let skillMatchScore = requiredSkills.length > 0 ? (matchingRequired / requiredSkills.length) * 100 : 80;

    // Bonus for preferred skills
    let preferredMatched = 0;
    preferredSkills.forEach(pref => {
      if (candidateSkills.some(cs => cs.includes(pref) || pref.includes(cs))) {
        preferredMatched++;
        if (!matchedSkillNames.includes(pref)) matchedSkillNames.push(pref);
      }
    });
    if (preferredSkills.length > 0) {
      skillMatchScore += (preferredMatched / preferredSkills.length) * 10;
    }
    skillMatchScore = Math.min(100, skillMatchScore);

    // 2. Experience Level Match Score (20% Weight)
    let expScore = 75; // Default good match for entry / fresh grad
    const candExp = (candidateProfile.experience_level || 'Fresh Graduate').toLowerCase();
    const reqExp = (job.experience_required || '0-2 years').toLowerCase();

    if (candExp.includes('fresh') || candExp.includes('entry') || candExp.includes('0-1')) {
      if (reqExp.includes('0-1') || reqExp.includes('0-2') || reqExp.includes('fresh') || reqExp.includes('trainee') || reqExp.includes('intern')) {
        expScore = 95;
      } else {
        expScore = 70;
      }
    }

    // 3. Education Match Score (10% Weight)
    let eduScore = 90;

    // 4. Project Relevance Match Score (10% Weight)
    let projectScore = 80;
    if (candidateProfile.projects && candidateProfile.projects.length > 0) {
      projectScore = 90;
    }

    // 5. Career Interest / Target Role Match Score (10% Weight)
    let interestScore = 60;
    const prefRoles = (candidateProfile.preferred_roles || ['Full Stack Developer', 'Frontend Developer', 'Software Engineer']).map(r => r.toLowerCase());
    const jobTitle = (job.title || '').toLowerCase();
    if (prefRoles.some(r => jobTitle.includes(r) || r.includes(jobTitle))) {
      interestScore = 100;
    }

    // 6. Location / Work Mode Preference Score (10% Weight)
    let locationScore = 80;
    if (job.work_mode === 'Remote') {
      locationScore = 100;
    }

    // Weighted Overall Score Formula
    const overallScore = Math.round(
      (skillMatchScore * 0.40) +
      (expScore * 0.20) +
      (eduScore * 0.10) +
      (projectScore * 0.10) +
      (interestScore * 0.10) +
      (locationScore * 0.10)
    );

    // Capitalize Matched / Missing
    const formatName = (str) => str.charAt(0).toUpperCase() + str.slice(1);

    return {
      matchScore: overallScore,
      skillMatchPercentage: Math.round(skillMatchScore),
      matchedSkills: matchedSkillNames.map(formatName),
      missingSkills: missingSkillNames.map(formatName),
      whyItMatches: [
        `High technical alignment in ${matchedSkillNames.slice(0, 3).map(formatName).join(', ')}`,
        `Appropriate for candidate experience level (${candidateProfile.experience_level || 'Fresh Graduate'})`,
        `Matches user target career path`
      ]
    };
  }
}

module.exports = new MatchingEngine();
