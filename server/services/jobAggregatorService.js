const axios = require('axios');
const env = require('../config/env');

const KNOWN_TECH_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Express',
  'Python', 'Django', 'Flask', 'FastAPI', 'Java', 'Spring Boot', 'Go', 'Golang', 'Rust',
  'C++', 'C#', '.NET', 'PHP', 'Laravel', 'Ruby', 'Rails', 'Swift', 'Kotlin', 'Flutter',
  'React Native', 'HTML', 'CSS', 'Tailwind CSS', 'Sass', 'Redux', 'GraphQL', 'REST API',
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'SQL', 'NoSQL', 'Prisma', 'Supabase',
  'Firebase', 'AWS', 'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'CI/CD',
  'Git', 'Linux', 'Jenkins', 'GitHub Actions', 'Microservices', 'WebSockets',
  'Machine Learning', 'Deep Learning', 'TensorFlow', 'PyTorch', 'NLP', 'LLM', 'AI',
  'Data Science', 'Pandas', 'NumPy', 'Scikit-learn', 'Power BI', 'Tableau', 'Excel',
  'Spark', 'Kafka', 'Snowflake', 'ETL', 'QA', 'Testing', 'Jest', 'Cypress', 'Playwright',
  'Selenium', 'Figma', 'UI/UX', 'Blockchain', 'Solidity', 'Cybersecurity', 'DevOps'
];

const TECH_ROLE_KEYWORDS = [
  'software', 'developer', 'engineer', 'frontend', 'front-end', 'front end',
  'backend', 'back-end', 'back end', 'full stack', 'fullstack', 'full-stack',
  'react', 'node', 'javascript', 'typescript', 'python', 'java', 'golang', 'php',
  'ruby', 'rails', 'web developer', 'mobile developer', 'ios', 'android', 'flutter',
  'devops', 'sre', 'cloud', 'platform', 'infrastructure', 'security', 'qa',
  'quality assurance', 'test automation', 'sdet', 'data analyst', 'data scientist',
  'data engineer', 'machine learning', 'ml engineer', 'ai engineer', 'ai developer',
  'mern', 'programmer', 'systems', 'architect', 'apprentice engineer', 'trainee engineer',
  'software intern', 'developer intern', 'engineering intern', 'tech intern', 'ai intern', 'data intern'
];

const NON_TECH_EXCLUSIONS = [
  'nurse', 'nursing', 'registered nurse', 'physician', 'therapist', 'pharmacist',
  'truck driver', 'cdl', 'warehouse', 'forklift', 'janitor', 'housekeeper', 'chef',
  'cook', 'bartender', 'waiter', 'cashier', 'hair stylist', 'real estate agent',
  'dental hygienist', 'veterinarian', 'mechanic', 'plumber', 'electrician',
  'account executive', 'account director', 'sales', 'business development', 'business growth',
  'customer success', 'customer resilience', 'recruiter', 'talent', 'people partner',
  'human resources', 'product manager', 'program manager', 'project manager',
  'collections', 'internal audit', 'chartered accountant', 'counsel', 'legal',
  'marketing manager', 'brand manager', 'communication designer', 'office coordinator',
  'candidate experience', 'deployment strategist'
];

const SKILL_MATCHERS = KNOWN_TECH_SKILLS.map((skill) => {
  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Boundary-aware regex that also handles C++, C#, .NET, Next.js safely
  const startBound = /^[A-Za-z0-9]/.test(skill) ? '(?<![A-Za-z0-9_])' : '';
  const endBound = /[A-Za-z0-9]$/.test(skill) ? '(?![A-Za-z0-9_+.#])' : '';
  return {
    skill,
    regex: new RegExp(`${startBound}${escaped}${endBound}`, 'i')
  };
});

function decodeHtmlEntities(str = '') {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function stripHtmlToText(html = '') {
  if (!html || typeof html !== 'string') return '';
  // Decode entities first in case ATS feeds (like Greenhouse) double-escape HTML tags
  const decoded = decodeHtmlEntities(html);
  const stripped = decoded
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(stripped)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

function normalizeString(value = '') {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseDateIso(value) {
  if (!value) return null;
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isExpired(expiresAtIso) {
  if (!expiresAtIso) return false;
  const t = new Date(expiresAtIso).getTime();
  return !Number.isNaN(t) && t <= Date.now();
}

function normalizeEmploymentType(rawType, title = '', tags = []) {
  const combined = `${rawType || ''} ${title || ''} ${(tags || []).join(' ')}`.toLowerCase();
  if (/\bintern(ship)?\b|\btrainee\b|\bapprentice\b/.test(combined)) return 'Internship';
  if (/\bpart[\s-]?time\b/.test(combined)) return 'Part-time';
  if (/\bcontract\b|\bfreelance\b|\btemp(orary)?\b|\bconsultant\b/.test(combined)) return 'Contract';
  return 'Full-time';
}

function normalizeWorkMode(isRemoteFlag, location = '', title = '', description = '') {
  const text = `${location || ''} ${title || ''}`.toLowerCase();
  if (isRemoteFlag === true || /\bremote\b|\banywhere\b|\bwork from home\b|\bwfh\b/.test(text)) {
    return 'Remote';
  }
  if (/\bhybrid\b/.test(`${text} ${description.slice(0, 400).toLowerCase()}`)) {
    return 'Hybrid';
  }
  return 'Onsite';
}

function inferExperienceInfo(rawLevel, title = '', employmentType = '', description = '') {
  const combined = `${rawLevel || ''} ${title || ''} ${employmentType || ''}`.toLowerCase();
  const descSample = (description || '').slice(0, 1500).toLowerCase();

  if (
    employmentType === 'Internship' ||
    /\bintern(ship)?\b|\btrainee\b|\bapprentice\b/.test(combined)
  ) {
    return { level: 'Fresher', required: '0-1 years (Internship / Fresher)', isFresherFriendly: true };
  }

  if (
    /\bfresher\b|\bnew grad\b|\bcampus\b|\b202[67]\s*(?:grad|graduate|batch)\b|\bgraduate\s+(?:trainee|engineer|developer)\b/.test(
      `${combined} ${descSample}`
    )
  ) {
    return { level: 'Fresher', required: '0-1 years (Fresher / Graduate)', isFresherFriendly: true };
  }

  if (/\bentry[\s-]?level\b|\bjunior\b|\bjr\.?\b|\bassociate\b|\bsde[\s-]?1\b|\bengineer\s+i\b|\bl3\b/.test(combined)) {
    return { level: 'Entry-Level', required: '0-2 years', isFresherFriendly: true };
  }

  if (/\bsenior\b|\bsr\.?\b|\bstaff\b|\bprincipal\b|\blead\b|\barchitect\b|\bhead\b|\bdirector\b|\bvp\b/.test(combined)) {
    return { level: 'Senior', required: '5+ years', isFresherFriendly: false };
  }

  const yearsMatch = descSample.match(/(\d+)\s*(?:\+|to|-|–)?\s*(\d+)?\s*\+?\s*years?\s+(?:of\s+)?experience/);
  if (yearsMatch) {
    const minYrs = parseInt(yearsMatch[1], 10);
    if (!Number.isNaN(minYrs)) {
      if (minYrs <= 1) return { level: 'Entry-Level', required: `${minYrs}-2 years`, isFresherFriendly: true };
      if (minYrs <= 4) return { level: 'Mid-Level', required: `${minYrs}+ years`, isFresherFriendly: false };
      return { level: 'Senior', required: `${minYrs}+ years`, isFresherFriendly: false };
    }
  }

  if (/\bmid[\s-]?level\b|\bintermediate\b/.test(combined)) {
    return { level: 'Mid-Level', required: '2-5 years', isFresherFriendly: false };
  }

  if (/\b0[\s-]+2\s*years\b|\b0[\s-]+1\s*years\b|\bfreshers?\s+(?:can|are welcome|encouraged)\b/.test(descSample)) {
    return { level: 'Entry-Level', required: '0-2 years', isFresherFriendly: true };
  }

  return { level: 'Mid-Level', required: 'Not specified', isFresherFriendly: false };
}

const INDIAN_CITY_PATTERNS = [
  { canonical: 'Bengaluru', regex: /\bbengaluru\b|\bbangalore\b/i },
  { canonical: 'Hyderabad', regex: /\bhyderabad\b/i },
  { canonical: 'Gurugram', regex: /\bgurugram\b|\bgurgaon\b/i },
  { canonical: 'Noida', regex: /\bnoida\b/i },
  { canonical: 'Delhi NCR', regex: /\bdelhi\b|\bnew delhi\b|\bncr\b/i },
  { canonical: 'Pune', regex: /\bpune\b/i },
  { canonical: 'Mumbai', regex: /\bmumbai\b|\bnavi mumbai\b|\bthane\b/i },
  { canonical: 'Chennai', regex: /\bchennai\b|\btamil nadu\b/i },
  { canonical: 'Kolkata', regex: /\bkolkata\b|\bcalcutta\b/i },
  { canonical: 'Ahmedabad', regex: /\bahmedabad\b/i },
  { canonical: 'Jaipur', regex: /\bjaipur\b/i },
  { canonical: 'Kochi', regex: /\bkochi\b|\bcochin\b/i },
  { canonical: 'Chandigarh', regex: /\bchandigarh\b|\bmohali\b|\bpanchkula\b/i },
  { canonical: 'Indore', regex: /\bindore\b/i },
  { canonical: 'Meerut', regex: /\bmeerut\b/i },
  { canonical: 'Lucknow', regex: /\blucknow\b/i },
  { canonical: 'Surat', regex: /\bsurat\b/i },
  { canonical: 'Nagpur', regex: /\bnagpur\b/i },
  { canonical: 'Vadodara', regex: /\bvadodara\b/i },
  { canonical: 'Coimbatore', regex: /\bcoimbatore\b/i },
  { canonical: 'Thiruvananthapuram', regex: /\bthiruvananthapuram\b|\btrivandrum\b/i },
  { canonical: 'Bhubaneswar', regex: /\bbhubaneswar\b/i },
  { canonical: 'Visakhapatnam', regex: /\bvisakhapatnam\b|\bvizag\b/i },
  { canonical: 'Mysuru', regex: /\bmysuru\b|\bmysore\b/i },
  { canonical: 'Bhopal', regex: /\bbhopal\b/i },
  { canonical: 'Patna', regex: /\bpatna\b/i },
  { canonical: 'Guwahati', regex: /\bguwahati\b/i }
];

function detectIndiaMetadata(location = '', title = '', workMode = 'Onsite') {
  const locText = `${location || ''} ${title || ''}`;
  let matchedCity = null;

  for (const item of INDIAN_CITY_PATTERNS) {
    if (item.regex.test(locText)) {
      matchedCity = item.canonical;
      break;
    }
  }

  const mentionsIndia = /\bindia\b|\bbharat\b|\bind\b/i.test(locText) || Boolean(matchedCity);
  const isRemote = workMode === 'Remote' || /\bremote\b|\bwfh\b|\bwork from home\b/i.test(locText);
  const isRemoteIndia = mentionsIndia && isRemote;

  return {
    isIndia: mentionsIndia,
    isRemoteIndia,
    city: matchedCity || (isRemoteIndia ? 'Remote (India)' : mentionsIndia ? 'India' : null)
  };
}

function classifyJobCategory(title = '', skills = [], employmentType = '') {
  const t = String(title || '').toLowerCase();
  const s = (skills || []).map((x) => String(x || '').toLowerCase());

  if (employmentType === 'Internship' || /\bintern\b|\binternship\b|\btrainee\b/.test(t)) {
    return 'Software Developer Intern';
  }
  if (/\bmachine learning\b|\bml engineer\b|\bai\b|\bllm\b|\bdeep learning\b|\bnlp\b|\bdata scientist\b|\bgenai\b/.test(t)) {
    return 'AI/ML Engineer';
  }
  if (/\bdata analyst\b|\bbusiness analyst\b|\banalytics engineer\b|\bbi analyst\b/.test(t)) {
    return 'Data Analyst';
  }
  if (/\bmern\b/.test(t) || (s.includes('mongodb') && s.includes('express') && s.includes('react') && s.includes('node.js'))) {
    return 'MERN Stack Developer';
  }
  if (/\breact\b/.test(t)) {
    return 'React Developer';
  }
  if (/\bnode\.?js\b/.test(t)) {
    return 'Node.js Developer';
  }
  if (/\bfull[\s-]?stack\b/.test(t)) {
    return 'Full Stack Developer';
  }
  if (/\bfront[\s-]?end\b|\bui engineer\b/.test(t)) {
    return 'Frontend Developer';
  }
  if (/\bback[\s-]?end\b|\bserver\b|\bapi engineer\b/.test(t)) {
    return 'Backend Developer';
  }
  return 'Software Engineer';
}

function extractSkillsFromJob(rawTags = [], title = '', description = '') {
  const found = new Set();
  const tagList = Array.isArray(rawTags) ? rawTags : [];

  for (const tag of tagList) {
    if (!tag || typeof tag !== 'string') continue;
    const trimmed = tag.trim();
    if (!trimmed || trimmed.length > 35) continue;
    // Skip generic category noise like "Remote", "Full-Time", "English"
    if (/^(remote|full[- ]?time|part[- ]?time|contract|english|worldwide|usa|europe)$/i.test(trimmed)) continue;
    const matchedKnown = SKILL_MATCHERS.find((m) => m.regex.test(trimmed));
    found.add(matchedKnown ? matchedKnown.skill : trimmed);
  }

  const text = `${title}\n${description.slice(0, 4000)}`;
  for (const matcher of SKILL_MATCHERS) {
    if (found.size >= 15) break;
    if (matcher.regex.test(text)) {
      found.add(matcher.skill);
    }
  }

  return Array.from(found).slice(0, 12);
}

function formatSalaryInfo({ min, max, currency, period, rawText }) {
  const numMin = Number(min);
  const numMax = Number(max);
  const cur = (currency && String(currency).trim()) || 'USD';

  if (!Number.isNaN(numMin) && numMin > 0 && !Number.isNaN(numMax) && numMax > 0) {
    const suffix = period ? ` / ${String(period).toLowerCase()}` : '';
    const minFmt = numMin.toLocaleString('en-US');
    const maxFmt = numMax.toLocaleString('en-US');
    return {
      salary_min: Math.round(numMin),
      salary_max: Math.round(numMax),
      salary_currency: cur.slice(0, 10),
      salary_range: numMin === numMax ? `${cur} ${minFmt}${suffix}` : `${cur} ${minFmt} - ${maxFmt}${suffix}`
    };
  }

  if (!Number.isNaN(numMin) && numMin > 0) {
    const suffix = period ? ` / ${String(period).toLowerCase()}` : '';
    return {
      salary_min: Math.round(numMin),
      salary_max: null,
      salary_currency: cur.slice(0, 10),
      salary_range: `${cur} ${numMin.toLocaleString('en-US')}+${suffix}`
    };
  }

  if (rawText && typeof rawText === 'string' && rawText.trim()) {
    const cleaned = rawText.trim();
    const nums = cleaned.match(/\d[\d,]*/g)?.map((n) => parseInt(n.replace(/,/g, ''), 10)).filter((n) => !Number.isNaN(n)) || [];
    return {
      salary_min: nums[0] || null,
      salary_max: nums[1] || nums[0] || null,
      salary_currency: /\u20B9|INR|Rs/i.test(cleaned) ? 'INR' : /\u20AC|EUR/i.test(cleaned) ? 'EUR' : /\u00A3|GBP/i.test(cleaned) ? 'GBP' : 'USD',
      salary_range: cleaned.slice(0, 100)
    };
  }

  return {
    salary_min: null,
    salary_max: null,
    salary_currency: null,
    salary_range: null
  };
}

function isRelevantTechJob(title = '', tags = [], categories = []) {
  const titleLower = String(title || '').toLowerCase();
  if (NON_TECH_EXCLUSIONS.some((bad) => titleLower.includes(bad))) {
    return false;
  }
  const combined = `${titleLower} ${(tags || []).join(' ')} ${(categories || []).join(' ')}`.toLowerCase();
  return TECH_ROLE_KEYWORDS.some((kw) => combined.includes(kw));
}

function buildNormalizedJob({
  external_id,
  source,
  title,
  company,
  company_logo,
  location,
  isRemoteFlag,
  employmentTypeRaw,
  experienceLevelRaw,
  descriptionHtml,
  rawTags = [],
  categories = [],
  salaryInput = {},
  application_url,
  posted_at,
  expires_at,
  syncedAt
}) {
  const cleanTitle = String(title || '').trim();
  const cleanCompany = String(company || '').trim();
  const validUrl = normalizeUrl(application_url);

  if (!cleanTitle || !cleanCompany || !validUrl) return null;
  if (!isRelevantTechJob(cleanTitle, rawTags, categories)) return null;

  const cleanDesc = stripHtmlToText(descriptionHtml || '');
  if (!cleanDesc || cleanDesc.length < 25) return null;

  const expiresIso = parseDateIso(expires_at);
  if (isExpired(expiresIso)) return null;

  const cleanLocation = String(location || '').trim() || (isRemoteFlag ? 'Remote' : 'Global / Remote');
  const employment_type = normalizeEmploymentType(employmentTypeRaw, cleanTitle, rawTags);
  const work_mode = normalizeWorkMode(isRemoteFlag, cleanLocation, cleanTitle, cleanDesc);
  const expInfo = inferExperienceInfo(experienceLevelRaw, cleanTitle, employment_type, cleanDesc);
  const required_skills = extractSkillsFromJob(rawTags, cleanTitle, cleanDesc);
  const indiaMeta = detectIndiaMetadata(cleanLocation, cleanTitle, work_mode);
  const category = classifyJobCategory(cleanTitle, required_skills, employment_type);
  const salaryInfo = formatSalaryInfo(salaryInput);
  const postedIso = parseDateIso(posted_at) || syncedAt;
  const extId = String(external_id || validUrl).trim().slice(0, 250);

  return {
    id: `ext:${source.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${extId}`,
    external_id: extId,
    source,
    is_imported: true,
    isImported: true,
    title: cleanTitle.slice(0, 250),
    company: cleanCompany.slice(0, 250),
    company_name: cleanCompany.slice(0, 250),
    company_logo: normalizeUrl(company_logo),
    location: cleanLocation.slice(0, 250),
    city: indiaMeta.city,
    isIndia: indiaMeta.isIndia,
    isRemoteIndia: indiaMeta.isRemoteIndia,
    category,
    work_mode,
    remote: work_mode === 'Remote',
    employment_type,
    job_type: employment_type,
    experience_required: expInfo.required,
    experience_level: expInfo.level,
    isFresherFriendly: expInfo.isFresherFriendly,
    salary_range: salaryInfo.salary_range,
    salary_min: salaryInfo.salary_min,
    salary_max: salaryInfo.salary_max,
    salary_currency: salaryInfo.salary_currency,
    description: cleanDesc.slice(0, 8000),
    required_skills,
    preferred_skills: [],
    education_required: null,
    application_url: validUrl,
    is_active: true,
    posted_at: postedIso,
    created_at: postedIso,
    updated_at: syncedAt,
    last_synced_at: syncedAt,
    expires_at: expiresIso
  };
}

// =========================================================================
// Official Public Feed Fetchers
// =========================================================================

async function fetchArbeitnowJobs(syncedAt) {
  const results = [];
  for (const page of [1, 2]) {
    const res = await axios.get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, {
      timeout: 10000
    });
    const list = Array.isArray(res.data?.data) ? res.data.data : [];
    for (const item of list) {
      const normalized = buildNormalizedJob({
        external_id: item.slug || item.url,
        source: 'Arbeitnow',
        title: item.title,
        company: item.company_name,
        company_logo: null,
        location: item.location,
        isRemoteFlag: item.remote === true,
        employmentTypeRaw: Array.isArray(item.job_types) ? item.job_types.join(' ') : '',
        experienceLevelRaw: item.title,
        descriptionHtml: item.description,
        rawTags: item.tags || [],
        categories: item.tags || [],
        application_url: item.url,
        posted_at: item.created_at,
        expires_at: null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchJobicyJobs(syncedAt) {
  const endpoints = [
    'https://jobicy.com/api/v2/remote-jobs?count=50&industry=dev',
    'https://jobicy.com/api/v2/remote-jobs?count=50&industry=engineering'
  ];
  const responses = await Promise.allSettled(
    endpoints.map((url) => axios.get(url, { timeout: 10000 }))
  );
  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const list = Array.isArray(outcome.value.data?.jobs) ? outcome.value.data.jobs : [];
    for (const item of list) {
      const normalized = buildNormalizedJob({
        external_id: String(item.id || item.jobSlug || item.url),
        source: 'Jobicy',
        title: item.jobTitle,
        company: item.companyName,
        company_logo: item.companyLogo,
        location: item.jobGeo || 'Remote',
        isRemoteFlag: true,
        employmentTypeRaw: Array.isArray(item.jobType) ? item.jobType.join(' ') : item.jobType,
        experienceLevelRaw: item.jobLevel,
        descriptionHtml: item.jobDescription || item.jobExcerpt,
        rawTags: item.jobIndustry || [],
        categories: item.jobIndustry || [],
        salaryInput: {
          min: item.salaryMin,
          max: item.salaryMax,
          currency: item.salaryCurrency,
          period: item.salaryPeriod
        },
        application_url: item.url,
        posted_at: item.pubDate,
        expires_at: item.expiryDate,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchHimalayasJobs(syncedAt) {
  const offsets = [0, 50];
  const responses = await Promise.allSettled(
    offsets.map((offset) =>
      axios.get(`https://himalayas.app/jobs/api?limit=50&offset=${offset}`, { timeout: 10000 })
    )
  );
  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const list = Array.isArray(outcome.value.data?.jobs) ? outcome.value.data.jobs : [];
    for (const item of list) {
      const locList = Array.isArray(item.locationRestrictions) && item.locationRestrictions.length > 0
        ? item.locationRestrictions.slice(0, 3).join(', ')
        : 'Remote (Worldwide)';
      const normalized = buildNormalizedJob({
        external_id: item.guid || item.applicationLink,
        source: 'Himalayas',
        title: item.title,
        company: item.companyName,
        company_logo: item.companyLogo,
        location: locList,
        isRemoteFlag: true,
        employmentTypeRaw: item.employmentType,
        experienceLevelRaw: Array.isArray(item.seniority) ? item.seniority.join(' ') : item.seniority,
        descriptionHtml: item.description || item.excerpt,
        rawTags: item.categories || [],
        categories: [...(item.categories || []), ...(item.parentCategories || [])],
        salaryInput: {
          min: item.minSalary,
          max: item.maxSalary,
          currency: item.currency,
          period: item.salaryPeriod
        },
        application_url: item.applicationLink || item.guid,
        posted_at: item.pubDate,
        expires_at: item.expiryDate,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchRemotiveJobs(syncedAt) {
  const categories = ['software-development', 'data', 'devops', 'qa'];
  const responses = await Promise.allSettled(
    categories.map((cat) =>
      axios.get(`https://remotive.com/api/remote-jobs?category=${cat}&limit=40`, { timeout: 10000 })
    )
  );
  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const list = Array.isArray(outcome.value.data?.jobs) ? outcome.value.data.jobs : [];
    for (const item of list) {
      const normalized = buildNormalizedJob({
        external_id: String(item.id || item.url),
        source: 'Remotive',
        title: item.title,
        company: item.company_name,
        company_logo: item.company_logo,
        location: item.candidate_required_location || 'Remote',
        isRemoteFlag: true,
        employmentTypeRaw: item.job_type,
        experienceLevelRaw: item.title,
        descriptionHtml: item.description,
        rawTags: item.tags || [],
        categories: [item.category].filter(Boolean),
        salaryInput: { rawText: item.salary },
        application_url: item.url,
        posted_at: item.publication_date,
        expires_at: null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

// =========================================================================
// Optional Credentialed Providers (Activated only when configured in .env)
// =========================================================================

async function fetchAdzunaJobs(syncedAt) {
  if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) return [];
  const country = env.ADZUNA_COUNTRY || 'in';
  const queries = ['software developer', 'react developer', 'node developer', 'internship software'];
  const responses = await Promise.allSettled(
    queries.map((what) =>
      axios.get(`https://api.adzuna.com/v1/api/jobs/${country}/search/1`, {
        params: {
          app_id: env.ADZUNA_APP_ID,
          app_key: env.ADZUNA_APP_KEY,
          results_per_page: 20,
          what
        },
        timeout: 10000
      })
    )
  );

  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const list = Array.isArray(outcome.value.data?.results) ? outcome.value.data.results : [];
    for (const item of list) {
      const normalized = buildNormalizedJob({
        external_id: String(item.id || item.redirect_url),
        source: 'Adzuna',
        title: item.title,
        company: item.company?.display_name,
        company_logo: null,
        location: item.location?.display_name || country.toUpperCase(),
        isRemoteFlag: /\bremote\b/i.test(`${item.title || ''} ${item.description || ''}`),
        employmentTypeRaw: item.contract_time || item.contract_type,
        experienceLevelRaw: item.title,
        descriptionHtml: item.description,
        rawTags: item.category?.label ? [item.category.label] : [],
        categories: item.category?.label ? [item.category.label] : [],
        salaryInput: {
          min: item.salary_min,
          max: item.salary_max,
          currency: country === 'in' ? 'INR' : country === 'gb' ? 'GBP' : 'USD',
          period: 'year'
        },
        application_url: item.redirect_url,
        posted_at: item.created,
        expires_at: null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchJSearchJobs(syncedAt) {
  if (!env.JSEARCH_API_KEY) return [];
  const res = await axios.get('https://jsearch.p.rapidapi.com/search', {
    params: {
      query: 'Software Engineer Full Stack Frontend Backend React Node',
      page: '1',
      num_pages: '2'
    },
    headers: {
      'x-rapidapi-key': env.JSEARCH_API_KEY,
      'x-rapidapi-host': 'jsearch.p.rapidapi.com'
    },
    timeout: 12000
  });
  const list = Array.isArray(res.data?.data) ? res.data.data : [];
  const results = [];
  for (const item of list) {
    const locationParts = [item.job_city, item.job_state, item.job_country].filter(Boolean);
    const normalized = buildNormalizedJob({
      external_id: item.job_id,
      source: 'JSearch',
      title: item.job_title,
      company: item.employer_name,
      company_logo: item.employer_logo,
      location: locationParts.join(', ') || (item.job_is_remote ? 'Remote' : 'Global'),
      isRemoteFlag: item.job_is_remote === true,
      employmentTypeRaw: item.job_employment_type,
      experienceLevelRaw: item.job_title,
      descriptionHtml: item.job_description,
      rawTags: item.job_required_skills || [],
      categories: [],
      salaryInput: {
        min: item.job_min_salary,
        max: item.job_max_salary,
        currency: item.job_salary_currency,
        period: item.job_salary_period
      },
      application_url: item.job_apply_link,
      posted_at: item.job_posted_at_datetime_utc,
      expires_at: item.job_offer_expiration_datetime_utc,
      syncedAt
    });
    if (normalized) results.push(normalized);
  }
  return results;
}

// =========================================================================
// India-Focused Verified Official ATS Feeds (Greenhouse, Lever, Ashby)
// =========================================================================

const INDIA_LOCATION_FILTER_RE =
  /\bindia\b|\bbengaluru\b|\bbangalore\b|\bhyderabad\b|\bdelhi\b|\bnoida\b|\bgurugram\b|\bgurgaon\b|\bpune\b|\bmumbai\b|\bchennai\b|\bkolkata\b|\bahmedabad\b|\bjaipur\b|\bkochi\b|\bchandigarh\b|\bindore\b/i;

const GREENHOUSE_INDIA_BOARDS = [
  { slug: 'razorpaysoftwareprivatelimited', name: 'Razorpay' },
  { slug: 'groww', name: 'Groww' },
  { slug: 'druva', name: 'Druva' },
  { slug: 'rubrik', name: 'Rubrik' },
  { slug: 'databricks', name: 'Databricks' },
  { slug: 'stripe', name: 'Stripe' },
  { slug: 'coinbase', name: 'Coinbase' },
  { slug: 'gitlab', name: 'GitLab' },
  { slug: 'mongodb', name: 'MongoDB' },
  { slug: 'zscaler', name: 'Zscaler' },
  { slug: 'okta', name: 'Okta' },
  { slug: 'twilio', name: 'Twilio' },
  { slug: 'airbnb', name: 'Airbnb' },
  { slug: 'cloudflare', name: 'Cloudflare' }
];

const LEVER_INDIA_BOARDS = [
  { slug: 'cred', name: 'CRED' },
  { slug: 'meesho', name: 'Meesho' },
  { slug: 'paytm', name: 'Paytm' }
];

const ASHBY_INDIA_BOARDS = [
  { slug: 'sarvam', name: 'Sarvam AI' },
  { slug: 'openai', name: 'OpenAI' },
  { slug: 'elevenlabs', name: 'ElevenLabs' }
];

async function fetchGreenhouseIndiaJobs(syncedAt) {
  const responses = await Promise.allSettled(
    GREENHOUSE_INDIA_BOARDS.map((b) =>
      axios
        .get(`https://boards-api.greenhouse.io/v1/boards/${b.slug}/jobs?content=true`, { timeout: 12000 })
        .then((res) => ({ board: b, jobs: Array.isArray(res.data?.jobs) ? res.data.jobs : [] }))
    )
  );

  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const { board, jobs } = outcome.value;
    for (const item of jobs) {
      const locName = String(item.location?.name || '').trim();
      const titleStr = String(item.title || '').trim();
      if (!INDIA_LOCATION_FILTER_RE.test(`${locName} ${titleStr}`)) continue;

      const deptNames = Array.isArray(item.departments) ? item.departments.map((d) => d.name).filter(Boolean) : [];
      const normalized = buildNormalizedJob({
        external_id: `${board.slug}-${item.id}`,
        source: `Greenhouse • ${board.name}`,
        title: titleStr,
        company: item.company_name || board.name,
        company_logo: null,
        location: locName || 'India',
        isRemoteFlag: /\bremote\b/i.test(`${locName} ${titleStr}`),
        employmentTypeRaw: titleStr,
        experienceLevelRaw: titleStr,
        descriptionHtml: item.content,
        rawTags: deptNames,
        categories: deptNames,
        application_url: item.absolute_url,
        posted_at: item.first_published || item.updated_at,
        expires_at: item.application_deadline || null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchLeverIndiaJobs(syncedAt) {
  const responses = await Promise.allSettled(
    LEVER_INDIA_BOARDS.map((b) =>
      axios
        .get(`https://api.lever.co/v0/postings/${b.slug}?mode=json`, { timeout: 12000 })
        .then((res) => ({ board: b, jobs: Array.isArray(res.data) ? res.data : [] }))
    )
  );

  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const { board, jobs } = outcome.value;
    for (const item of jobs) {
      const cats = item.categories || {};
      const locName = String(cats.location || (Array.isArray(cats.allLocations) ? cats.allLocations[0] : '') || '').trim();
      const titleStr = String(item.text || '').trim();
      if (!INDIA_LOCATION_FILTER_RE.test(`${locName} ${titleStr} ${item.country || ''}`)) continue;

      const fullDesc = [
        item.description || item.descriptionPlain || '',
        ...(Array.isArray(item.lists) ? item.lists.map((l) => `<h4>${l.text || ''}</h4>${l.content || ''}`) : []),
        item.additional || item.additionalPlain || ''
      ]
        .filter(Boolean)
        .join('\n');

      const normalized = buildNormalizedJob({
        external_id: `${board.slug}-${item.id}`,
        source: `Lever • ${board.name}`,
        title: titleStr,
        company: board.name,
        company_logo: null,
        location: locName || 'India',
        isRemoteFlag: item.workplaceType === 'remote' || /\bremote\b/i.test(locName),
        employmentTypeRaw: cats.commitment || titleStr,
        experienceLevelRaw: titleStr,
        descriptionHtml: fullDesc,
        rawTags: [cats.department, cats.team].filter(Boolean),
        categories: [cats.department, cats.team].filter(Boolean),
        application_url: item.hostedUrl || item.applyUrl,
        posted_at: item.createdAt,
        expires_at: null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchAshbyIndiaJobs(syncedAt) {
  const responses = await Promise.allSettled(
    ASHBY_INDIA_BOARDS.map((b) =>
      axios
        .get(`https://api.ashbyhq.com/posting-api/job-board/${b.slug}`, { timeout: 12000 })
        .then((res) => ({ board: b, jobs: Array.isArray(res.data?.jobs) ? res.data.jobs : [] }))
    )
  );

  const results = [];
  for (const outcome of responses) {
    if (outcome.status !== 'fulfilled') continue;
    const { board, jobs } = outcome.value;
    for (const item of jobs) {
      if (item.isListed === false) continue;
      const locName = String(item.location || '').trim();
      const countryCode = String(item.address?.postalAddress?.addressCountry || '').trim();
      const titleStr = String(item.title || '').trim();
      if (!INDIA_LOCATION_FILTER_RE.test(`${locName} ${countryCode} ${titleStr}`)) continue;

      const normalized = buildNormalizedJob({
        external_id: `${board.slug}-${item.id}`,
        source: `Ashby • ${board.name}`,
        title: titleStr,
        company: board.name,
        company_logo: null,
        location: locName || 'India',
        isRemoteFlag: item.isRemote === true || item.workplaceType === 'Remote' || /\bremote\b/i.test(locName),
        employmentTypeRaw: item.employmentType || titleStr,
        experienceLevelRaw: titleStr,
        descriptionHtml: item.descriptionHtml || item.descriptionPlain,
        rawTags: [item.department, item.team].filter(Boolean),
        categories: [item.department, item.team].filter(Boolean),
        application_url: item.jobUrl || item.applyUrl,
        posted_at: item.publishedAt,
        expires_at: null,
        syncedAt
      });
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

async function fetchTheMuseJobs(syncedAt) {
  if (!env.THEMUSE_API_KEY) return [];
  const res = await axios.get('https://www.themuse.com/api/public/jobs', {
    params: {
      category: 'Software Engineering',
      page: 1,
      api_key: env.THEMUSE_API_KEY
    },
    timeout: 10000
  });
  const list = Array.isArray(res.data?.results) ? res.data.results : [];
  const results = [];
  for (const item of list) {
    const locNames = (item.locations || []).map((l) => l.name).filter(Boolean);
    const levelNames = (item.levels || []).map((l) => l.name).filter(Boolean);
    const normalized = buildNormalizedJob({
      external_id: String(item.id),
      source: 'The Muse',
      title: item.name,
      company: item.company?.name,
      company_logo: null,
      location: locNames.join(', ') || 'Flexible',
      isRemoteFlag: locNames.some((n) => /remote/i.test(n)),
      employmentTypeRaw: 'Full-time',
      experienceLevelRaw: levelNames.join(' '),
      descriptionHtml: item.contents,
      rawTags: (item.categories || []).map((c) => c.name),
      categories: (item.categories || []).map((c) => c.name),
      application_url: item.refs?.landing_page,
      posted_at: item.publication_date,
      expires_at: null,
      syncedAt
    });
    if (normalized) results.push(normalized);
  }
  return results;
}

// =========================================================================
// Caching, Deduplication & Supabase Sync
// =========================================================================

let cachedAggregate = {
  jobs: [],
  sourcesSummary: [],
  fetchedAt: 0,
  lastSyncedAt: null
};
let inFlightPromise = null;

function deduplicateJobs(jobs) {
  const seenSourceExt = new Set();
  const seenComposite = new Set();
  const unique = [];

  for (const job of jobs) {
    const srcExtKey = `${normalizeString(job.source)}::${job.external_id}`;
    const compositeKey = [
      normalizeString(job.company),
      normalizeString(job.title),
      normalizeString(job.location),
      normalizeString(job.application_url)
    ].join('::');

    if (seenSourceExt.has(srcExtKey) || seenComposite.has(compositeKey)) {
      continue;
    }
    seenSourceExt.add(srcExtKey);
    seenComposite.add(compositeKey);
    unique.push(job);
  }

  // Sort India / Remote-India jobs FIRST, then newest first
  unique.sort((a, b) => {
    const aIndia = a.isIndia ? 1 : 0;
    const bIndia = b.isIndia ? 1 : 0;
    if (bIndia !== aIndia) return bIndia - aIndia;
    return new Date(b.posted_at || 0).getTime() - new Date(a.posted_at || 0).getTime();
  });
  return unique;
}

function getProviderConfigStatus() {
  return {
    publicProviders: [
      'Greenhouse India ATS',
      'Lever India ATS',
      'Ashby India ATS',
      'Arbeitnow',
      'Jobicy',
      'Himalayas',
      'Remotive'
    ],
    optionalProviders: {
      Adzuna: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY),
      JSearch: Boolean(env.JSEARCH_API_KEY),
      'The Muse': Boolean(env.THEMUSE_API_KEY)
    },
    cacheTtlMinutes: env.JOB_SYNC_CACHE_TTL_MINUTES
  };
}

async function fetchAllFromProviders() {
  const syncedAt = new Date().toISOString();
  const providers = [
    { name: 'Greenhouse India ATS', fn: () => fetchGreenhouseIndiaJobs(syncedAt), enabled: true },
    { name: 'Lever India ATS', fn: () => fetchLeverIndiaJobs(syncedAt), enabled: true },
    { name: 'Ashby India ATS', fn: () => fetchAshbyIndiaJobs(syncedAt), enabled: true },
    { name: 'Arbeitnow', fn: () => fetchArbeitnowJobs(syncedAt), enabled: true },
    { name: 'Jobicy', fn: () => fetchJobicyJobs(syncedAt), enabled: true },
    { name: 'Himalayas', fn: () => fetchHimalayasJobs(syncedAt), enabled: true },
    { name: 'Remotive', fn: () => fetchRemotiveJobs(syncedAt), enabled: true },
    { name: 'Adzuna', fn: () => fetchAdzunaJobs(syncedAt), enabled: Boolean(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) },
    { name: 'JSearch', fn: () => fetchJSearchJobs(syncedAt), enabled: Boolean(env.JSEARCH_API_KEY) },
    { name: 'The Muse', fn: () => fetchTheMuseJobs(syncedAt), enabled: Boolean(env.THEMUSE_API_KEY) }
  ];

  const activeProviders = providers.filter((p) => p.enabled);
  const outcomes = await Promise.allSettled(activeProviders.map((p) => p.fn()));

  const allJobs = [];
  const sourcesSummary = [];

  outcomes.forEach((outcome, index) => {
    const provider = activeProviders[index];
    if (outcome.status === 'fulfilled') {
      const count = outcome.value.length;
      allJobs.push(...outcome.value);
      sourcesSummary.push({ source: provider.name, status: 'ok', count });
    } else {
      console.warn(`[JobAggregator] Provider ${provider.name} failed:`, outcome.reason?.message || 'Unknown error');
      sourcesSummary.push({
        source: provider.name,
        status: 'error',
        count: 0,
        error: outcome.reason?.message || 'Fetch failed'
      });
    }
  });

  const deduplicated = deduplicateJobs(allJobs);

  return {
    jobs: deduplicated,
    sourcesSummary,
    fetchedAt: Date.now(),
    lastSyncedAt: syncedAt
  };
}

async function getAggregatedJobs({ forceRefresh = false } = {}) {
  const ttlMs = (env.JOB_SYNC_CACHE_TTL_MINUTES || 15) * 60 * 1000;
  const cacheValid = !forceRefresh && cachedAggregate.jobs.length > 0 && (Date.now() - cachedAggregate.fetchedAt < ttlMs);

  if (cacheValid) {
    return cachedAggregate;
  }

  if (!inFlightPromise) {
    inFlightPromise = fetchAllFromProviders()
      .then((result) => {
        if (result.jobs.length > 0) {
          cachedAggregate = result;
        } else if (cachedAggregate.jobs.length === 0) {
          cachedAggregate = result;
        }
        return cachedAggregate;
      })
      .finally(() => {
        inFlightPromise = null;
      });
  }

  return inFlightPromise;
}

function buildDatabaseInsertRow(job, syncedAt) {
  return {
    title: job.title,
    company: job.company,
    company_logo: job.company_logo,
    location: job.location,
    work_mode: job.work_mode,
    employment_type: job.employment_type,
    experience_required: job.experience_required,
    salary_range: job.salary_range,
    description: job.description,
    required_skills: job.required_skills,
    preferred_skills: job.preferred_skills || [],
    education_required: job.education_required || null,
    application_url: job.application_url,
    external_id: job.external_id,
    last_synced_at: syncedAt,
    posted_at: job.posted_at,
    expires_at: job.expires_at,
    is_active: true
  };
}

async function syncJobsToSupabase(supabaseClient, { forceRefresh = true, maxInsert = 200 } = {}) {
  const aggregated = await getAggregatedJobs({ forceRefresh });
  const fetchedJobs = aggregated.jobs.slice(0, maxInsert);

  if (fetchedJobs.length === 0) {
    return {
      inserted: 0,
      updated: 0,
      skipped: 0,
      totalFetched: 0,
      sourcesSummary: aggregated.sourcesSummary,
      lastSyncedAt: aggregated.lastSyncedAt
    };
  }

  // Fetch existing jobs for dedup comparison against DB constraints
  const { data: existingRows, error: fetchErr } = await supabaseClient
    .from('jobs')
    .select('id, source, external_id, company, title, location, application_url');

  if (fetchErr) {
    throw new Error(`Failed reading existing jobs for sync: ${fetchErr.message}`);
  }

  const existingBySourceExt = new Map();
  const existingByComposite = new Map();

  for (const row of existingRows || []) {
    if (row.external_id && row.source) {
      existingBySourceExt.set(`${normalizeString(row.source)}::${row.external_id}`, row.id);
    }
    const compKey = [
      normalizeString(row.company),
      normalizeString(row.title),
      normalizeString(row.location),
      normalizeString(row.application_url || '')
    ].join('::');
    existingByComposite.set(compKey, row.id);
  }

  const syncedAt = new Date().toISOString();
  const toInsert = [];
  const toUpdateIds = [];

  for (const job of fetchedJobs) {
    const srcExtKey = `${normalizeString(job.source)}::${job.external_id}`;
    const compKey = [
      normalizeString(job.company),
      normalizeString(job.title),
      normalizeString(job.location),
      normalizeString(job.application_url || '')
    ].join('::');

    const existingId = existingBySourceExt.get(srcExtKey) || existingByComposite.get(compKey);
    if (existingId) {
      toUpdateIds.push(existingId);
    } else {
      toInsert.push(buildDatabaseInsertRow(job, syncedAt));
      existingBySourceExt.set(srcExtKey, 'pending');
      existingByComposite.set(compKey, 'pending');
    }
  }

  let insertedCount = 0;
  let migrationRequired = false;

  if (toInsert.length > 0) {
    // Insert in batches of 50
    for (let i = 0; i < toInsert.length; i += 50) {
      const batch = toInsert.slice(i, i + 50);
      let { data: insertedRows, error: insertErr } = await supabaseClient
        .from('jobs')
        .insert(batch)
        .select('id');

      // Graceful fallback if Migration 13 (external_id, last_synced_at) hasn't been executed yet
      if (insertErr && /external_id|last_synced_at|column/i.test(insertErr.message)) {
        migrationRequired = true;
        const legacyBatch = batch.map(({ external_id: _e, last_synced_at: _l, ...rest }) => rest);
        const retry = await supabaseClient.from('jobs').insert(legacyBatch).select('id');
        insertedRows = retry.data;
        insertErr = retry.error;
      }

      if (insertErr) {
        console.warn('[JobAggregator] Sync batch insert warning:', insertErr.message);
      } else {
        insertedCount += (insertedRows || []).length;
      }
    }
  }

  // Update last_synced_at on already synced rows when Migration 13 column exists
  let updatedCount = 0;
  if (toUpdateIds.length > 0 && !migrationRequired) {
    for (let i = 0; i < toUpdateIds.length; i += 100) {
      const chunk = toUpdateIds.slice(i, i + 100);
      const { error: updErr } = await supabaseClient
        .from('jobs')
        .update({ last_synced_at: syncedAt })
        .in('id', chunk);

      if (!updErr) {
        updatedCount += chunk.length;
      }
    }
  }

  return {
    inserted: insertedCount,
    updated: updatedCount,
    skipped: toUpdateIds.length - updatedCount,
    totalFetched: fetchedJobs.length,
    migrationRequired,
    sourcesSummary: aggregated.sourcesSummary,
    lastSyncedAt: syncedAt
  };
}

module.exports = {
  getAggregatedJobs,
  syncJobsToSupabase,
  buildDatabaseInsertRow,
  normalizeString,
  getProviderConfigStatus,
  detectIndiaMetadata,
  classifyJobCategory
};
