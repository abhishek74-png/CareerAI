const jobMatchingService = require('./jobMatchingService');

/**
 * Canonical career track catalog matching supabase/migrations/14_seed_career_roles.sql.
 * Used only as the role-track reference catalog when public.career_roles has 0 rows yet.
 * Never contains fake candidate scores or fake user data.
 */
const CANONICAL_CAREER_ROLES = [
  {
    id: 'catalog-full-stack-developer',
    title: 'Full Stack Developer',
    category: 'Full Stack',
    description:
      'Design, build, and deploy end-to-end web applications spanning responsive UI components, REST/GraphQL APIs, relational/NoSQL databases, and cloud deployments.',
    avg_salary: '$75,000 - $130,000',
    growth_rate: '+22% YoY',
    required_skills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'REST API', 'Git', 'Docker'],
    recommended_projects: [
      'Multi-tenant SaaS Task & Analytics Platform with Auth, Role Permissions & Stripe',
      'Real-time Collaborative API Dashboard with WebSockets, PostgreSQL & Dockerized Deployment'
    ]
  },
  {
    id: 'catalog-frontend-developer',
    title: 'Frontend Developer',
    category: 'Frontend',
    description:
      'Craft accessible, responsive, high-performance user interfaces, state management workflows, and modern design systems on the web.',
    avg_salary: '$70,000 - $120,000',
    growth_rate: '+19% YoY',
    required_skills: ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Next.js', 'Tailwind CSS', 'Redux', 'REST API', 'Git', 'Testing'],
    recommended_projects: [
      'Interactive Design System & Component Library with Accessibility Audit & Unit Tests',
      'Full E-Commerce Storefront with Next.js SSR, Filtering, Cart Persistence & Performance Optimization'
    ]
  },
  {
    id: 'catalog-backend-developer',
    title: 'Backend Developer',
    category: 'Backend',
    description:
      'Architect scalable server-side APIs, distributed services, authentication systems, database schemas, caching layers, and automated testing pipelines.',
    avg_salary: '$80,000 - $135,000',
    growth_rate: '+21% YoY',
    required_skills: ['Node.js', 'Express', 'Python', 'Java', 'PostgreSQL', 'MongoDB', 'Redis', 'REST API', 'Docker', 'AWS', 'Git', 'CI/CD'],
    recommended_projects: [
      'High-Throughput Rate-Limited API Gateway with Redis Caching, JWT Auth & Swagger Docs',
      'Event-Driven Order & Notification Microservice with PostgreSQL Transactions & Docker Compose'
    ]
  },
  {
    id: 'catalog-software-engineer',
    title: 'Software Engineer',
    category: 'Software Engineering',
    description:
      'Solve foundational computer science, systems design, and product engineering challenges across application logic, testing, data structures, and deployment.',
    avg_salary: '$80,000 - $140,000',
    growth_rate: '+25% YoY',
    required_skills: ['JavaScript', 'Python', 'Java', 'C++', 'SQL', 'PostgreSQL', 'Git', 'REST API', 'Docker', 'Linux', 'Testing', 'CI/CD'],
    recommended_projects: [
      'Distributed URL Shortener & Telemetry Service with Load Testing & Automated CI Pipeline',
      'CLI + Web Code Quality & Dependency Analyzer with Modular Architecture & Integration Tests'
    ]
  },
  {
    id: 'catalog-data-analyst',
    title: 'Data Analyst',
    category: 'Data',
    description:
      'Transform raw business and operational datasets into actionable insights using SQL queries, statistical analysis, spreadsheet modeling, and BI dashboards.',
    avg_salary: '$62,000 - $105,000',
    growth_rate: '+23% YoY',
    required_skills: ['SQL', 'Python', 'Excel', 'Power BI', 'Tableau', 'Pandas', 'NumPy', 'PostgreSQL', 'Git'],
    recommended_projects: [
      'End-to-End Retail Revenue, Cohort & Churn BI Dashboard in Power BI + SQL Data Warehouse',
      'Automated Customer Funnel & Anomaly Analysis Pipeline using Python, Pandas & Jupyter'
    ]
  },
  {
    id: 'catalog-ai-ml-engineer',
    title: 'AI/ML Engineer',
    category: 'AI / ML',
    description:
      'Build, fine-tune, evaluate, and productionize machine learning models, retrieval-augmented LLM pipelines, and scalable inference APIs.',
    avg_salary: '$95,000 - $160,000',
    growth_rate: '+36% YoY',
    required_skills: ['Python', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'NLP', 'LLM', 'FastAPI', 'Docker', 'SQL'],
    recommended_projects: [
      'Production RAG Document Intelligence Assistant with Vector Search, Evaluation Harness & FastAPI',
      'Predictive Demand Forecasting & Model Drift Monitoring Service Packaged in Docker'
    ]
  },
  {
    id: 'catalog-devops-cloud-engineer',
    title: 'DevOps / Cloud Engineer',
    category: 'Cloud / DevOps',
    description:
      'Automate infrastructure provisioning, container orchestration, observability, security hardening, and zero-downtime CI/CD delivery pipelines.',
    avg_salary: '$90,000 - $150,000',
    growth_rate: '+24% YoY',
    required_skills: ['Linux', 'Docker', 'Kubernetes', 'AWS', 'Terraform', 'CI/CD', 'GitHub Actions', 'Jenkins', 'Git', 'Python', 'PostgreSQL'],
    recommended_projects: [
      'Infrastructure-as-Code Multi-Environment VPC & Kubernetes Cluster Deployed via Terraform',
      'Automated Zero-Downtime Blue/Green CI/CD Pipeline with Prometheus & Grafana Monitoring'
    ]
  }
];

function extractCandidateEvidence(context = {}) {
  const analysis = context.resume_analysis || {};
  const profile = context.profile || {};

  const skillSources = [
    ...(Array.isArray(context.skills) ? context.skills : []),
    ...(Array.isArray(analysis.technical_skills) ? analysis.technical_skills : []),
    ...(Array.isArray(analysis.skills) ? analysis.skills : [])
  ];

  const candidateSkillSet = new Set(
    skillSources
      .map((s) => (typeof s === 'string' ? s : s?.skill_name || s?.name || ''))
      .map((s) => jobMatchingService.normalizeSkill(s))
      .filter(Boolean)
  );

  const projectsList = [
    ...(Array.isArray(context.projects) ? context.projects : []),
    ...(Array.isArray(analysis.projects_list) ? analysis.projects_list : []),
    ...(Array.isArray(analysis.projects) ? analysis.projects : [])
  ];

  const projectsText = projectsList
    .map((p) =>
      typeof p === 'string'
        ? p
        : `${p?.title || p?.name || ''} ${p?.description || ''} ${(p?.tech_stack || p?.technologies || []).join(' ')}`
    )
    .join(' ');

  const educationList = [
    ...(Array.isArray(context.education) ? context.education : []),
    ...(Array.isArray(analysis.education_list) ? analysis.education_list : []),
    ...(Array.isArray(analysis.education) ? analysis.education : [])
  ];

  const educationText = educationList
    .map((e) => (typeof e === 'string' ? e : `${e?.degree || ''} ${e?.field || e?.major || ''} ${e?.institution || ''}`))
    .join(' ');

  const experienceList = [
    ...(Array.isArray(context.experience) ? context.experience : []),
    ...(Array.isArray(analysis.experience_timeline) ? analysis.experience_timeline : []),
    ...(Array.isArray(analysis.experience) ? analysis.experience : [])
  ];

  const experienceText = experienceList
    .map((w) => (typeof w === 'string' ? w : `${w?.role || w?.title || ''} ${w?.company || ''} ${w?.description || ''}`))
    .join(' ');

  const detectedRoles = [
    ...(Array.isArray(analysis.recommended_roles) ? analysis.recommended_roles : []),
    ...(Array.isArray(analysis.suitable_roles) ? analysis.suitable_roles : []),
    ...(Array.isArray(context.preferred_roles) ? context.preferred_roles : []),
    ...(Array.isArray(profile.preferred_roles) ? profile.preferred_roles : [])
  ]
    .map((r) => String(r || '').trim())
    .filter(Boolean);

  const richText = `${analysis.executive_summary || ''} ${detectedRoles.join(' ')} ${projectsText} ${experienceText}`;

  return {
    candidateSkillSet,
    projectsList,
    projectsText,
    educationList,
    educationText,
    experienceList,
    experienceText,
    detectedRoles,
    richText
  };
}

function buildPersonalizedTimeline(roleTitle, matchedSkills, missingSkills, projectsCount, recommendedProjects) {
  const totalMissing = missingSkills.length;
  const projectGapWeeks = projectsCount === 0 ? 2 : 1;
  const estimatedPrepWeeks =
    totalMissing === 0 && projectsCount >= 2
      ? 2
      : Math.max(3, Math.min(16, Math.ceil(totalMissing * 1.6) + projectGapWeeks + 1));

  const nextSkillsToLearn = missingSkills.slice(0, 5);
  const firstBatch = nextSkillsToLearn.slice(0, 2);
  const secondBatch = nextSkillsToLearn.slice(2, 5);

  const phases = [];
  if (firstBatch.length > 0) {
    const wEnd = Math.max(2, Math.ceil(estimatedPrepWeeks * 0.35));
    phases.push({
      phase: `Weeks 1-${wEnd}`,
      focus: `Core Gap Foundations: ${firstBatch.join(' & ')}`,
      outcome: `Build fluency in primary missing requirements for ${roleTitle}.`
    });
  } else {
    phases.push({
      phase: 'Weeks 1-2',
      focus: `Deepen ${matchedSkills.slice(0, 3).join(', ') || roleTitle} Mastery`,
      outcome: `Review architecture patterns, edge cases, and testing standards.`
    });
  }

  if (secondBatch.length > 0) {
    const startW = Math.max(2, Math.ceil(estimatedPrepWeeks * 0.35)) + 1;
    const endW = Math.max(startW + 1, Math.ceil(estimatedPrepWeeks * 0.7));
    phases.push({
      phase: `Weeks ${startW}-${endW}`,
      focus: `Ecosystem & Tooling: ${secondBatch.join(', ')}`,
      outcome: `Integrate secondary production tools expected in ${roleTitle} workflows.`
    });
  }

  const capstoneStart = Math.max(2, Math.ceil(estimatedPrepWeeks * 0.65));
  const targetProject =
    Array.isArray(recommendedProjects) && recommendedProjects.length > 0
      ? recommendedProjects[0]
      : `Production ${roleTitle} Capstone Project`;

  phases.push({
    phase: `Weeks ${capstoneStart}-${estimatedPrepWeeks}`,
    focus: `Hands-On Portfolio Build & Interview Prep`,
    outcome: `Ship "${targetProject}" using ${(nextSkillsToLearn.slice(0, 3).join(', ') || matchedSkills.slice(0, 3).join(', '))} and practice system/role interviews.`
  });

  return {
    estimatedPrepWeeks,
    nextSkillsToLearn,
    prepTimeline: phases
  };
}

function evaluateCareerRoles(context = {}, careerRoles = []) {
  const evidence = extractCandidateEvidence(context);

  const evaluated = (careerRoles || []).map((role) => {
    const required = Array.isArray(role.required_skills)
      ? role.required_skills.map((s) => String(s || '').trim()).filter(Boolean)
      : [];

    const matchedSkills = [];
    const missingSkills = [];

    for (const reqSkill of required) {
      if (jobMatchingService.skillsMatch(reqSkill, evidence.candidateSkillSet, evidence.richText)) {
        matchedSkills.push(reqSkill);
      } else {
        missingSkills.push(reqSkill);
      }
    }

    // 1. Technical Skill Coverage (0 - 60 pts)
    const skillScore = required.length > 0 ? (matchedSkills.length / required.length) * 60 : 0;

    // 2. Project & Practical Implementation Alignment (0 - 15 pts)
    const projectSkillHits = required.filter((reqSkill) =>
      jobMatchingService.skillsMatch(reqSkill, new Set(), `${evidence.projectsText} ${evidence.experienceText}`)
    ).length;

    let projectScore = 0;
    if (projectSkillHits > 0) {
      projectScore = Math.min(15, projectSkillHits * 4.5);
    } else if (evidence.projectsList.length > 0) {
      projectScore = 4;
    }

    // 3. Education & Background Fit (0 - 10 pts)
    let educationScore = 3;
    const isDataOrAi = /data|ai|ml/i.test(`${role.title} ${role.category}`);
    const hasStemEdu = /\b(b\.?tech|b\.?e|computer science|cse|it|bca|mca|m\.?tech|b\.?sc|engineering|mathematics|statistics)\b/i.test(
      evidence.educationText
    );
    const hasCommerceOrAnalyticsEdu = /\b(b\.?com|commerce|business|economics|finance|analytics|bba|mba)\b/i.test(
      evidence.educationText
    );

    if (hasStemEdu) {
      educationScore = 10;
    } else if (isDataOrAi && hasCommerceOrAnalyticsEdu) {
      educationScore = 8;
    } else if (evidence.educationList.length > 0) {
      educationScore = 6;
    }

    // 4. Target / Resume-Detected Role & Experience Alignment (0 - 15 pts)
    let roleFitScore = 0;
    const titleLower = String(role.title || '').toLowerCase();
    const roleWords = titleLower
      .split(/\W+/)
      .filter((w) => w.length >= 2 && !['and', 'or', 'the'].includes(w));

    const detectedRoleMatch = evidence.detectedRoles.some((r) => {
      const rl = r.toLowerCase();
      return rl.includes(titleLower) || titleLower.includes(rl) || roleWords.some((w) => rl.includes(w));
    });

    if (detectedRoleMatch) {
      roleFitScore += 10;
    }
    if (evidence.experienceList.length > 0) {
      roleFitScore += 5;
    } else if (matchedSkills.length >= 2) {
      roleFitScore += 3;
    }

    const matchPercentage = Math.max(
      0,
      Math.min(99, Math.round(skillScore + projectScore + educationScore + roleFitScore))
    );

    const { estimatedPrepWeeks, nextSkillsToLearn, prepTimeline } = buildPersonalizedTimeline(
      role.title,
      matchedSkills,
      missingSkills,
      evidence.projectsList.length,
      role.recommended_projects
    );

    const whyItFits = [];
    if (matchedSkills.length > 0) {
      whyItFits.push(
        `You already demonstrate ${matchedSkills.length} of ${required.length} core ${role.title} skills (${matchedSkills.slice(0, 4).join(', ')}).`
      );
    } else {
      whyItFits.push(`Entry path requires building foundational skills such as ${missingSkills.slice(0, 3).join(', ')}.`);
    }

    if (projectSkillHits > 0) {
      whyItFits.push(`Your projects/experience show hands-on application of ${projectSkillHits} required skills.`);
    }
    if (detectedRoleMatch) {
      whyItFits.push(`Directly aligns with your analyzed resume track & target role profile.`);
    }

    return {
      ...role,
      matchPercentage,
      matchedSkills,
      missingSkills,
      nextSkillsToLearn,
      estimatedPrepWeeks,
      prepTimeline,
      recommendedProjects: Array.isArray(role.recommended_projects) ? role.recommended_projects : [],
      matchSummary: whyItFits.join(' '),
      evidenceBreakdown: {
        matchedSkillCount: matchedSkills.length,
        requiredSkillCount: required.length,
        projectSkillOverlap: projectSkillHits,
        educationMatched: hasStemEdu || (isDataOrAi && hasCommerceOrAnalyticsEdu)
      }
    };
  });

  evaluated.sort((a, b) => b.matchPercentage - a.matchPercentage);

  return {
    evaluatedRoles: evaluated,
    candidateSummary: {
      totalVerifiedSkills: evidence.candidateSkillSet.size,
      projectsCount: evidence.projectsList.length,
      educationCount: evidence.educationList.length,
      experienceCount: evidence.experienceList.length,
      detectedRoles: evidence.detectedRoles.slice(0, 4)
    }
  };
}

module.exports = {
  CANONICAL_CAREER_ROLES,
  evaluateCareerRoles
};
