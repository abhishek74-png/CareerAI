const axios = require('axios');
const env = require('../config/env');
const {
  validateAndScoreAnalysis,
  inspectResumeStructure,
  scoreResumeDeterministically
} = require('./resumeScoringService');

class AIService {
  constructor() {
    this.provider = env.AI_PROVIDER;
    this.apiKey = env.AI_API_KEY;
    this.baseUrl = env.AI_BASE_URL;
    this.model = env.AI_MODEL;
  }

  isConfigured() {
    const provider = (this.provider || '').trim().toLowerCase();
    const key = (this.apiKey || '').trim();
    return Boolean(
      provider &&
      provider !== 'mock' &&
      key &&
      key !== 'mock_key' &&
      key !== 'your_ai_api_key_here'
    );
  }

  parseJsonContent(rawContent) {
    if (typeof rawContent !== 'string') return null;
    const stripped = rawContent
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      return JSON.parse(stripped);
    } catch (e) {
      const start = stripped.indexOf('{');
      const end = stripped.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(stripped.slice(start, end + 1));
      }
      throw new Error('AI provider returned non-JSON output.');
    }
  }

  // Strict LLM call used by Resume Analysis (no silent mock fallback)
  async callLLMStrict(prompt, systemPrompt = "You are an expert ATS and Technical Resume Evaluator. Always output valid JSON strictly grounded in the provided resume text.") {
    if (!this.isConfigured()) {
      const err = new Error(
        `AI provider is not configured for real analysis (AI_PROVIDER="${this.provider || 'unset'}"). Set AI_PROVIDER, AI_API_KEY, AI_BASE_URL, and AI_MODEL in .env.`
      );
      err.statusCode = 503;
      throw err;
    }

    const requestBody = {
      model: this.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      response_format: { type: 'json_object' },
      temperature: 0
    };

    try {
      const response = await axios.post(
        `${this.baseUrl}/chat/completions`,
        requestBody,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 45000
        }
      );

      const content = response.data?.choices?.[0]?.message?.content;
      if (!content) {
        const err = new Error('AI provider returned an empty response.');
        err.statusCode = 502;
        throw err;
      }
      return this.parseJsonContent(content);
    } catch (error) {
      // Retry once without response_format if the provider/model rejects json_object mode
      if (error.response?.status === 400 && requestBody.response_format) {
        try {
          const fallbackBody = { ...requestBody };
          delete fallbackBody.response_format;
          const retryRes = await axios.post(
            `${this.baseUrl}/chat/completions`,
            fallbackBody,
            {
              headers: {
                'Authorization': `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json'
              },
              timeout: 45000
            }
          );
          const content = retryRes.data?.choices?.[0]?.message?.content;
          if (content) return this.parseJsonContent(content);
        } catch (retryErr) {
          error = retryErr;
        }
      }

      if (error.statusCode) throw error;
      const upstreamMsg = error.response?.data?.error?.message || error.response?.data?.message || error.message;
      const err = new Error(`AI provider request failed (${this.provider}/${this.model}): ${upstreamMsg}`);
      err.statusCode = error.response?.status === 401 || error.response?.status === 403 ? 502 : 502;
      throw err;
    }
  }

  // Helper method for non-resume modules (keeps legacy behavior intact)
  async callLLM(prompt, systemPrompt = "You are an expert AI Career Guidance System. Always output valid JSON.") {
    if (!this.isConfigured()) {
      return null;
    }

    try {
      return await this.callLLMStrict(prompt, systemPrompt);
    } catch (error) {
      console.warn("AI API call failed or timed out:", error.message);
      return null;
    }
  }

  // 1. Dynamic, Evidence-Based Resume Parsing & Rubric Scoring (NO MOCK FALLBACK)
  async analyzeResume(rawText = '', options = {}) {
    if (typeof rawText !== 'string' || rawText.trim().length < 40) {
      const err = new Error('Cannot analyze resume: extracted resume text is empty or too short.');
      err.statusCode = 422;
      throw err;
    }

    const safeText = rawText.trim().substring(0, 12000);
    const structure = inspectResumeStructure(safeText);
    const deterministicEval = scoreResumeDeterministically(safeText);
    const targetRoleContext = options.targetRole ? `Candidate Target Role: ${options.targetRole}\n` : '';
    const fileNameContext = options.fileName ? `Uploaded File Name: ${options.fileName}\n` : '';

    const prompt = `Evaluate the candidate's actual resume text below and return qualitative structured extraction, skill-gap feedback, and explanations as valid JSON.

RULES:
1. Extract ONLY skills, education, certifications, work experience, projects, and contact details explicitly supported by the resume text. Do NOT invent unmentioned skills or experiences.
2. Numeric scores have ALREADY been calculated deterministically by our backend rubric (total ${deterministicEval.overallScore}/100). Your role is ONLY to provide accurate extracted items, skill-gap insights, actionable improvement suggestions, and evidence-based explanations referencing those fixed backend scores.
3. Fixed Deterministic Backend Scores:
   - Overall Score: ${deterministicEval.overallScore}/100
   - Skills: ${deterministicEval.rubricBreakdown.skills.points}/30 (${deterministicEval.scores.skillsScore}%)
   - Projects: ${deterministicEval.rubricBreakdown.projects.points}/25
   - Experience: ${deterministicEval.rubricBreakdown.experience.points}/20 (Combined Projects + Experience Impact: ${deterministicEval.scores.experienceScore}%)
   - Education: ${deterministicEval.rubricBreakdown.education.points}/15
   - Resume Quality / ATS Readiness: ${deterministicEval.rubricBreakdown.resume_quality.points}/10 (${deterministicEval.scores.atsReadiness}%)
4. Provide resume-specific explanations citing actual evidence from this resume text for every dimension.

${fileNameContext}${targetRoleContext}Observed Structural Signals:
- Word Count: ${structure.wordCount}
- Contact Signals: email=${structure.hasEmail}, phone=${structure.hasPhone}, links=${structure.hasLinks}
- Detected Sections: ${structure.detectedSections.join(', ') || 'None clearly labeled'}

Resume Text:
"""
${safeText}
"""

Return ONLY valid JSON with this exact structure (replace all angle-bracket placeholders with real evidence-based values):
{
  "personalInfo": {
    "fullName": "<string from resume or empty>",
    "email": "<string from resume or empty>",
    "phone": "<string from resume or empty>",
    "location": "<string from resume or empty>"
  },
  "summary": "<2-3 sentence objective summary strictly reflecting this candidate's actual background>",
  "skills": ["<combined skills found in resume>"],
  "technical_skills": ["<technical skills explicitly found in resume>"],
  "soft_skills": ["<soft skills explicitly evidenced in resume>"],
  "education": [
    { "degree": "<string>", "institution": "<string>", "fieldOfStudy": "<string>", "graduationYear": "<string>" }
  ],
  "certifications": [
    { "name": "<string>", "issuer": "<string>", "year": "<string>" }
  ],
  "experience": [
    { "company": "<string>", "position": "<string>", "startDate": "<string>", "endDate": "<string>", "description": "<string>" }
  ],
  "projects": [
    { "title": "<string>", "description": "<string>", "technologies": ["<string>"], "url": "<string>" }
  ],
  "score_explanations": {
    "overall": "<overall scoring rationale citing evidence from this resume for ${deterministicEval.overallScore}/100>",
    "atsReadiness": "<explanation citing structure, headings, contact info, readability>",
    "skillsScore": "<explanation citing mentioned skills and project usage>",
    "experienceScore": "<explanation citing internships/jobs, project complexity, measurable impact>"
  },
  "strengths": ["<resume-specific strength>"],
  "weaknesses": ["<resume-specific weakness>"],
  "missing_skills": ["<role-relevant missing skills based on candidate's track>"],
  "recommended_roles": ["<suitable roles based on this candidate's actual skills and experience>"],
  "improvement_suggestions": ["<actionable, personalized improvement suggestion referencing this resume>"]
}`;

    const aiResult = await this.callLLMStrict(prompt);
    return validateAndScoreAnalysis(aiResult, safeText, {
      provider: this.provider,
      model: this.model
    });
  }

  // 2. Skill Gap Analysis
  async analyzeSkillGap(candidateSkills = [], targetRole = "Full Stack Developer") {
    const prompt = `Evaluate candidate skills: ${JSON.stringify(candidateSkills)} against target role "${targetRole}". Return JSON:
{
  "targetRole": "${targetRole}",
  "gapPercentage": 25,
  "matchingSkills": [],
  "missingSkills": [
    { "skill": "Docker", "importance": "High", "currentLevel": "None", "requiredLevel": "Intermediate", "priority": "High" }
  ],
  "recommendationSummary": ""
}`;

    const apiResult = await this.callLLM(prompt);
    if (apiResult) return apiResult;

    // Fallback Mock Skill Gap
    const defaultRequired = ["React", "JavaScript", "Node.js", "Express.js", "PostgreSQL", "Git", "Docker", "AWS", "TypeScript"];
    const matching = candidateSkills.filter(s => defaultRequired.some(r => r.toLowerCase() === s.toLowerCase()));
    const missing = defaultRequired.filter(r => !candidateSkills.some(s => s.toLowerCase() === r.toLowerCase()));

    const missingDetails = missing.map((skill, i) => ({
      skill,
      importance: i % 2 === 0 ? "High" : "Medium",
      currentLevel: "Beginner",
      requiredLevel: "Intermediate",
      priority: i === 0 ? "Critical" : (i % 2 === 0 ? "High" : "Medium")
    }));

    const matchPct = Math.round((matching.length / defaultRequired.length) * 100);

    return {
      targetRole,
      gapPercentage: 100 - matchPct,
      matchingSkills: matching.length > 0 ? matching : ["React", "JavaScript", "Node.js", "Git"],
      missingSkills: missingDetails.length > 0 ? missingDetails : [
        { skill: "Docker", importance: "High", currentLevel: "None", requiredLevel: "Intermediate", priority: "High" },
        { skill: "AWS Cloud", importance: "High", currentLevel: "Beginner", requiredLevel: "Intermediate", priority: "High" },
        { skill: "TypeScript", importance: "Medium", currentLevel: "Beginner", requiredLevel: "Advanced", priority: "Medium" }
      ],
      recommendationSummary: `You match ${matchPct}% of requirements for ${targetRole}. Focus on mastering Docker and Cloud deployment to become 100% job-ready.`
    };
  }

  // 3. Personalized Learning Roadmap
  async generateLearningRoadmap(candidateProfile, targetRole = "Full Stack Developer") {
    const prompt = `Generate a 4-week structured learning roadmap for target role "${targetRole}". Return JSON schema:
{
  "title": "4-Week ${targetRole} Mastery Roadmap",
  "description": "Customized action plan to bridge skill gaps.",
  "durationWeeks": 4,
  "weeks": [
    {
      "weekNumber": 1,
      "topic": "Advanced Backend & Database Architecture",
      "description": "Master SQL query performance and Express middleware",
      "estimatedHours": 10,
      "priority": "High",
      "items": [
        { "id": "1-1", "title": "SQL Indexing & Complex Joins", "description": "Learn query execution plans", "isCompleted": false },
        { "id": "1-2", "title": "Express Rate Limiting & Auth", "description": "Implement JWT and security middleware", "isCompleted": false }
      ]
    }
  ]
}`;

    const apiResult = await this.callLLM(prompt);
    if (apiResult) return apiResult;

    // Fallback Mock Roadmap
    return {
      id: 'rm-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      title: `4-Week ${targetRole} Fast-Track Roadmap`,
      description: `Personalized step-by-step path designed to elevate your skills for ${targetRole} roles.`,
      durationWeeks: 4,
      weeks: [
        {
          weekNumber: 1,
          topic: "Advanced Async JavaScript & TypeScript Fundamentals",
          description: "Deep dive into event loop performance, Promises, closures, and static typing.",
          estimatedHours: 12,
          priority: "High",
          items: [
            { id: "1-1", title: "Mastering Async/Await & Event Loop", description: "Understand macro-tasks, micro-tasks, and non-blocking I/O.", isCompleted: true },
            { id: "1-2", title: "TypeScript Integration in React", description: "Define custom generics, interfaces, and strict prop types.", isCompleted: false },
            { id: "1-3", title: "State Management Patterns", description: "Compare Context API vs Redux Toolkit for complex UI states.", isCompleted: false }
          ]
        },
        {
          weekNumber: 2,
          topic: "Relational Database Design & PostgreSQL Mastery",
          description: "Build production database schemas, index optimizations, and ORM integrations.",
          estimatedHours: 14,
          priority: "High",
          items: [
            { id: "2-1", title: "PostgreSQL Indexing & Foreign Keys", description: "Design normalized database structures with query constraints.", isCompleted: false },
            { id: "2-2", title: "Complex SQL Joins & Aggregations", description: "Write performant queries for analytics and dashboard metrics.", isCompleted: false },
            { id: "2-3", title: "Transactions & Connection Pooling", description: "Prevent race conditions and manage DB connections in Express.", isCompleted: false }
          ]
        },
        {
          weekNumber: 3,
          topic: "Containerization with Docker & Microservice Architecture",
          description: "Containerize web services, manage multi-container apps with Docker Compose.",
          estimatedHours: 10,
          priority: "High",
          items: [
            { id: "3-1", title: "Dockerizing Node & React Apps", description: "Write multi-stage Dockerfiles for tiny production builds.", isCompleted: false },
            { id: "3-2", title: "Docker Compose for DB & Redis", description: "Orchestrate API backend, database, and cache containers.", isCompleted: false },
            { id: "3-3", title: "Environment Configuration & Security", description: "Manage non-root execution and container environment secrets.", isCompleted: false }
          ]
        },
        {
          weekNumber: 4,
          topic: "Cloud Deployment, CI/CD & Portfolio Showcase",
          description: "Automate build pipelines and deploy full-stack apps to AWS / Vercel.",
          estimatedHours: 10,
          priority: "Medium",
          items: [
            { id: "4-1", title: "GitHub Actions CI/CD Pipeline", description: "Automate automated linting, testing, and deployment triggers.", isCompleted: false },
            { id: "4-2", title: "AWS Elastic Beanstalk / Vercel Deploy", description: "Host live full-stack web applications with SSL & custom domain.", isCompleted: false },
            { id: "4-3", title: "Portfolio Presentation & ATS Optimization", description: "Add live working demo links and architecture diagrams to resume.", isCompleted: false }
          ]
        }
      ]
    };
  }

  // 4. Interview Question Generator (Real Groq AI, Experience & Project Grounded)
  async generateInterviewQuestions(roleOrOptions = "Full Stack Developer", technologyArg = "React.js", difficultyArg = "Medium", interviewTypeArg = "Technical", contextArg = {}, questionCountArg = 5) {
    const opts =
      roleOrOptions && typeof roleOrOptions === 'object'
        ? roleOrOptions
        : {
            role: roleOrOptions,
            technology: technologyArg,
            difficulty: difficultyArg,
            interviewType: interviewTypeArg,
            context: contextArg,
            questionCount: questionCountArg
          };

    const role = String(opts.role || 'Full Stack Developer').trim();
    const experienceLevel = String(opts.experienceLevel || opts.context?.experience_level || 'Fresher').trim();
    const technology = String(opts.technology || 'JavaScript').trim();
    const difficulty = String(opts.difficulty || 'Medium').trim();
    const interviewType = String(opts.interviewType || 'Technical').trim();
    const context = opts.context || {};
    const questionCount = Math.min(10, Math.max(1, Number(opts.questionCount) || 5));

    const skills = Array.isArray(context.skills) ? context.skills.filter(Boolean).slice(0, 12) : [];
    const resume = context.resume_analysis || {};
    const profileProjects = [
      ...(Array.isArray(context.projects) ? context.projects : []),
      ...(Array.isArray(resume.projects) ? resume.projects : [])
    ]
      .map((p) => {
        if (typeof p === 'string') return p;
        if (p && typeof p === 'object') {
          return `${p.title || p.name || 'Project'}${p.description ? ': ' + String(p.description).slice(0, 140) : ''}`;
        }
        return null;
      })
      .filter(Boolean)
      .slice(0, 4);

    const missingSkills = Array.isArray(resume.missing_skills) ? resume.missing_skills.filter(Boolean).slice(0, 5) : [];
    const resumeSummary = resume.summary ? String(resume.summary).slice(0, 280) : '';
    const rawResumeSnippet = !resumeSummary && context.raw_resume_text ? String(context.raw_resume_text).slice(0, 450) : '';

    const normalizedExp = experienceLevel.toLowerCase();
    const isJunior =
      normalizedExp.includes('fresher') ||
      normalizedExp.includes('intern') ||
      normalizedExp.includes('0–1') ||
      normalizedExp.includes('0-1') ||
      normalizedExp.includes('entry');

    const levelGuidance = isJunior
      ? `Candidate is "${experienceLevel}". Ask fundamentals, practical implementation, debugging, and project walkthroughs. Do NOT ask senior staff/distributed-architecture trivia (e.g., multi-region consensus or K8s operator internals).`
      : `Candidate is "${experienceLevel}". Include production architecture, scalability, performance tuning, security, and real engineering trade-offs.`;

    const normalizedType = interviewType.toLowerCase();
    let modeInstruction = `All ${questionCount} questions must match Interview Mode "${interviewType}".`;
    if (normalizedType === 'coding') {
      modeInstruction = `Every question must be a Coding problem ("questionType": "Coding") relevant to "${technology}" and "${experienceLevel}" with clear problem statement, I/O examples, constraints, starterCode, and expectedComplexity.`;
    } else if (normalizedType.includes('project')) {
      modeInstruction =
        profileProjects.length > 0
          ? `Ask Project-based deep-dive questions ("questionType": "Project") directly referencing the candidate's listed resume projects (architecture, debugging, state/API/DB decisions).`
          : `Candidate has NO projects listed in profile/resume yet. Ask realistic Project Design & Implementation walkthrough questions ("questionType": "Project") tailored to "${role}" + "${technology}" and set projectRef to "No resume project found — practice scenario".`;
    } else if (normalizedType === 'mixed' || normalizedType.includes('full')) {
      modeInstruction = `Use a Full Mock section mix across Technical, Coding (include at least 1 "Coding" question with full codingProblem details if count >= 3), Project (referencing listed projects if available), and HR ("HR") questions.`;
    } else if (normalizedType === 'hr') {
      modeInstruction = `Every question must be HR / Behavioral ("questionType": "HR") tailored to "${role}" and "${experienceLevel}" (ownership, teamwork, debugging under pressure, learning mindset, role motivation).`;
    }

    const systemPrompt = `You are a senior technical interviewer designing a realistic, calibrated CareerAI mock interview.
Rules:
1. Tailor every question strictly to Role, Technology, Difficulty, Experience Level, and actual Candidate Context.
2. NEVER invent projects, companies, or skills the candidate does not have.
3. For any question with "questionType": "Coding", you MUST include a complete "codingProblem" object. For non-coding questions, set "codingProblem": null.
4. Return ONLY valid JSON.`;

    const prompt = `Generate ${questionCount} interview questions.
Configuration:
- Role: ${role}
- Experience Level: ${experienceLevel}
- Technology Stack: ${technology}
- Interview Mode: ${interviewType}
- Difficulty: ${difficulty}

Calibration & Mode Rules:
- ${levelGuidance}
- ${modeInstruction}

Candidate Context:
- Verified Skills: ${skills.length > 0 ? skills.join(', ') : 'None provided in profile yet'}
- Resume Projects: ${profileProjects.length > 0 ? profileProjects.join(' | ') : 'None provided yet'}
- Resume Summary: ${resumeSummary || rawResumeSnippet || 'No analyzed resume on file'}
- Skill Gaps: ${missingSkills.length > 0 ? missingSkills.join(', ') : 'Not identified yet'}

Return JSON:
{
  "questions": [
    {
      "questionOrder": 1,
      "questionType": "Technical | HR | Coding | Project",
      "question": "Clear interview prompt or problem title...",
      "category": "${technology}",
      "difficulty": "${difficulty}",
      "projectRef": "Exact project name from resume if applicable, or null",
      "expectedKeyPoints": ["Point 1", "Point 2", "Point 3"],
      "codingProblem": {
        "title": "Problem title",
        "description": "Full problem specification",
        "inputExamples": [{ "input": "nums = [2,7,11,15], target = 9", "output": "[0,1]", "explanation": "2 + 7 = 9" }],
        "constraints": ["2 <= nums.length <= 10^4"],
        "starterCode": "function solve(input) {\n  // your solution\n}",
        "language": "JavaScript",
        "expectedComplexity": "Time: O(n), Space: O(n)"
      }
    }
  ]
}`;

    const apiResult = await this.callLLMStrict(prompt, systemPrompt);
    if (!apiResult || !Array.isArray(apiResult.questions) || apiResult.questions.length === 0) {
      const err = new Error('AI Interview Generator returned an incomplete question list. Please try again.');
      err.statusCode = 502;
      throw err;
    }

    const allowedTypes = ['Technical', 'HR', 'Coding', 'Project'];
    const normalizeType = (rawType, defaultMode) => {
      const s = String(rawType || '').toLowerCase();
      if (s.includes('coding') || s.includes('dsa') || s.includes('algorithm')) return 'Coding';
      if (s.includes('project')) return 'Project';
      if (s.includes('hr') || s.includes('behavior')) return 'HR';
      if (s.includes('tech')) return 'Technical';
      const d = String(defaultMode || '').toLowerCase();
      if (d === 'coding') return 'Coding';
      if (d.includes('project')) return 'Project';
      if (d === 'hr') return 'HR';
      return 'Technical';
    };

    const normalizedQuestions = apiResult.questions.slice(0, questionCount).map((q, idx) => {
      const qType = normalizeType(q.questionType || q.type, interviewType);
      const rawCoding = q.codingProblem && typeof q.codingProblem === 'object' ? q.codingProblem : null;
      const codingProblem =
        qType === 'Coding' || rawCoding
          ? {
              title: String(rawCoding?.title || q.title || q.question || `Coding Challenge ${idx + 1}`).trim(),
              description: String(rawCoding?.description || q.question || q.questionText || '').trim(),
              inputExamples: Array.isArray(rawCoding?.inputExamples)
                ? rawCoding.inputExamples.map((ex) => ({
                    input: String(ex?.input ?? ''),
                    output: String(ex?.output ?? ''),
                    explanation: ex?.explanation ? String(ex.explanation) : ''
                  }))
                : [],
              constraints: Array.isArray(rawCoding?.constraints)
                ? rawCoding.constraints.map((c) => String(c)).filter(Boolean)
                : [],
              starterCode: String(rawCoding?.starterCode || '').trim(),
              language: String(rawCoding?.language || technology).trim(),
              expectedComplexity: String(rawCoding?.expectedComplexity || '').trim()
            }
          : null;

      const qText = String(q.question || q.questionText || codingProblem?.description || '').trim();
      const keyPoints = Array.isArray(q.expectedKeyPoints)
        ? q.expectedKeyPoints.map((x) => String(x).trim()).filter(Boolean)
        : Array.isArray(q.expected_answer_points)
          ? q.expected_answer_points.map((x) => String(x).trim()).filter(Boolean)
          : [];

      return {
        id: `q-${idx + 1}`,
        questionOrder: idx + 1,
        questionType: qType,
        question: qText,
        questionText: qText,
        category: String(q.category || (qType === 'HR' ? 'Behavioral & HR' : technology)).trim(),
        difficulty: String(q.difficulty || difficulty).trim(),
        projectRef: q.projectRef ? String(q.projectRef).trim() : null,
        expectedKeyPoints: keyPoints,
        expected_answer_points: keyPoints,
        codingProblem
      };
    });

    return { questions: normalizedQuestions };
  }

  // 5. Evaluate Interview Answer (Real Groq AI Evaluation + Static Code Review)
  async evaluateInterviewAnswer(questionInput, userAnswerArg, roleArg = "Full Stack Developer", contextArg = {}) {
    const opts =
      questionInput && typeof questionInput === 'object' && !Array.isArray(questionInput)
        ? questionInput
        : {
            questionText: questionInput,
            userAnswer: userAnswerArg,
            role: roleArg,
            context: contextArg
          };

    const questionText = String(opts.questionText || '').trim();
    const userAnswer = String(opts.userAnswer || '').trim();
    const role = String(opts.role || 'Software Developer').trim();
    const technology = String(opts.technology || '').trim();
    const experienceLevel = String(opts.experienceLevel || opts.context?.experience_level || 'Fresher').trim();
    const questionType = String(opts.questionType || 'Technical').trim();
    const expectedKeyPoints = Array.isArray(opts.expectedKeyPoints) ? opts.expectedKeyPoints : [];
    const codingProblem = opts.codingProblem || null;

    if (!questionText || !userAnswer) {
      const err = new Error('Both question and answer text are required for evaluation.');
      err.statusCode = 400;
      throw err;
    }

    const isCoding = questionType.toLowerCase() === 'coding' || Boolean(codingProblem);

    const systemPrompt = `You are a fair, precise technical interviewer grading a candidate's response out of 10.
Rules:
1. Grade objectively against the question, expected key points, and candidate's experience level ("${experienceLevel}").
2. If the answer is empty, off-topic, nonsensical, or wrong, assign a genuinely low score (0-3) and clearly list what is missing.
3. Explicitly separate what was correct ("correctPoints") from what was missing or inaccurate ("missingPoints").
4. ${isCoding
      ? 'This is a Coding problem reviewed statically. NEVER claim you compiled, executed, or ran test cases on the code. Analyze logic, correctness, edge cases, and time/space complexity via static code inspection only.'
      : 'Evaluate clarity, technical accuracy, depth, and practical reasoning.'}
5. Return ONLY valid JSON.`;

    const prompt = `Evaluate this interview answer:
- Target Role: ${role}${technology ? ` (${technology})` : ''}
- Experience Level: ${experienceLevel}
- Question Type: ${questionType}
- Question: "${questionText}"
${codingProblem ? `- Coding Problem Constraints: ${(codingProblem.constraints || []).join('; ') || 'Standard constraints'}\n- Expected Complexity: ${codingProblem.expectedComplexity || 'Optimal'}` : ''}
${expectedKeyPoints.length > 0 ? `- Expected Key Points: ${expectedKeyPoints.join(' | ')}` : ''}

Candidate Submission:
"""
${userAnswer.slice(0, 4500)}
"""

Return JSON:
{
  "score": 0.0,
  "technicalKnowledgeScore": 0.0,
  "communicationScore": 0.0,
  "problemSolvingScore": 0.0,
  "projectExplanationScore": null,
  "correctPoints": ["Specific correct concept or implementation detail demonstrated"],
  "missingPoints": ["Specific missing concept, edge case, or inaccuracy"],
  "constructiveFeedback": "Actionable 2-3 sentence guidance to turn this into a 9/10 answer.",
  "improvedSampleAnswer": "Concise, well-structured model answer appropriate for ${experienceLevel}."${isCoding ? `,
  "codeReviewSummary": "Static code review covering correctness, edge cases, and readability.",
  "timeComplexity": "O(...)",
  "spaceComplexity": "O(...)"` : ''}
}`;

    const apiResult = await this.callLLMStrict(prompt, systemPrompt);
    if (!apiResult || typeof apiResult !== 'object' || apiResult.score === undefined || apiResult.score === null) {
      const err = new Error('AI Evaluator returned an incomplete evaluation payload.');
      err.statusCode = 502;
      throw err;
    }

    const clampTen = (v, fallback) => {
      const num = Number(v);
      if (Number.isNaN(num)) return fallback;
      return Math.min(10, Math.max(0, Number(num.toFixed(1))));
    };

    const score = clampTen(apiResult.score, 0);
    const technicalKnowledgeScore = clampTen(apiResult.technicalKnowledgeScore ?? apiResult.technicalDepth, score);
    const communicationScore = clampTen(apiResult.communicationScore ?? apiResult.clarity, score);
    const problemSolvingScore = clampTen(apiResult.problemSolvingScore ?? apiResult.completeness, score);
    const rawProjectScore = apiResult.projectExplanationScore ?? (questionType === 'Project' ? score : null);
    const projectExplanationScore = rawProjectScore !== null && rawProjectScore !== undefined ? clampTen(rawProjectScore, score) : null;

    const correctPoints = Array.isArray(apiResult.correctPoints)
      ? apiResult.correctPoints.map((x) => String(x).trim()).filter(Boolean)
      : Array.isArray(apiResult.strengths)
        ? apiResult.strengths.map((x) => String(x).trim()).filter(Boolean)
        : [];

    const missingPoints = Array.isArray(apiResult.missingPoints)
      ? apiResult.missingPoints.map((x) => String(x).trim()).filter(Boolean)
      : Array.isArray(apiResult.weaknesses)
        ? apiResult.weaknesses.map((x) => String(x).trim()).filter(Boolean)
        : [];

    const constructiveFeedback = String(
      apiResult.constructiveFeedback || apiResult.improvement_feedback || apiResult.improvementTips || ''
    ).trim();

    const improvedSampleAnswer = String(
      apiResult.improvedSampleAnswer || apiResult.ideal_answer || apiResult.idealAnswer || ''
    ).trim();

    return {
      score,
      technicalKnowledgeScore,
      communicationScore,
      problemSolvingScore,
      projectExplanationScore,
      // Backward-compatible aliases
      clarity: communicationScore,
      technicalDepth: technicalKnowledgeScore,
      completeness: problemSolvingScore,
      correctPoints,
      missingPoints,
      strengths: correctPoints,
      weaknesses: missingPoints,
      constructiveFeedback,
      improvement_feedback: constructiveFeedback,
      improvedSampleAnswer,
      ideal_answer: improvedSampleAnswer,
      executionMode: isCoding ? 'ai_static_review' : 'text_evaluation',
      executionNotice: isCoding
        ? 'AI static code review only — CareerAI does not execute or run test cases in a sandbox.'
        : null,
      codeReviewSummary: isCoding ? String(apiResult.codeReviewSummary || constructiveFeedback).trim() : null,
      timeComplexity: isCoding ? String(apiResult.timeComplexity || 'Not determined').trim() : null,
      spaceComplexity: isCoding ? String(apiResult.spaceComplexity || 'Not determined').trim() : null
    };
  }

  // 5b. Generate Final Interview Report Card (Deterministic Scores + Groq AI Synthesis)
  async generateInterviewFinalReport({ role, technology, experienceLevel, interviewType, difficulty, questions = [] }) {
    const avg = (nums) => {
      if (!nums.length) return 0;
      return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1));
    };

    const evaluatedQs = questions.filter((q) => q && (q.score !== null && q.score !== undefined));
    const overallScores = evaluatedQs.map((q) => Number(q.score)).filter((n) => !Number.isNaN(n));
    const techScores = evaluatedQs
      .map((q) => Number(q.evaluation?.technicalKnowledgeScore ?? q.evaluation?.technicalDepth ?? q.score))
      .filter((n) => !Number.isNaN(n));
    const commScores = evaluatedQs
      .map((q) => Number(q.evaluation?.communicationScore ?? q.evaluation?.clarity ?? q.score))
      .filter((n) => !Number.isNaN(n));
    const probScores = evaluatedQs
      .map((q) => Number(q.evaluation?.problemSolvingScore ?? q.evaluation?.completeness ?? q.score))
      .filter((n) => !Number.isNaN(n));
    const projScores = evaluatedQs
      .map((q) => {
        const val = q.evaluation?.projectExplanationScore;
        if (val !== null && val !== undefined) return Number(val);
        if (String(q.questionType || '').toLowerCase() === 'project') return Number(q.score);
        return NaN;
      })
      .filter((n) => !Number.isNaN(n));

    const overallScore = avg(overallScores);
    const technicalScore = avg(techScores);
    const communicationScore = avg(commScores);
    const problemSolvingScore = avg(probScores);
    const projectScore = projScores.length > 0 ? avg(projScores) : null;

    const incorrectQuestions = questions
      .filter((q) => q && (q.score === null || q.score === undefined || Number(q.score) < 6))
      .map((q) => ({
        questionId: q.id,
        questionOrder: q.questionOrder || 1,
        questionType: q.questionType || 'Technical',
        questionText: q.questionText || q.question || '',
        score: q.score !== null && q.score !== undefined ? Number(q.score) : 0,
        userAnswer: q.userAnswer || q.user_answer || '(Not answered)',
        missingPoints: q.evaluation?.missingPoints || q.evaluation?.weaknesses || [],
        improvedSampleAnswer: q.evaluation?.improvedSampleAnswer || q.evaluation?.ideal_answer || ''
      }));

    const qaDigest = questions.map((q, idx) => ({
      n: idx + 1,
      type: q.questionType || 'Technical',
      topic: q.category || technology,
      score: q.score ?? 'unanswered',
      question: String(q.questionText || q.question || '').slice(0, 140),
      correct: (q.evaluation?.correctPoints || q.evaluation?.strengths || []).slice(0, 2),
      missing: (q.evaluation?.missingPoints || q.evaluation?.weaknesses || []).slice(0, 2)
    }));

    const systemPrompt = `You are a lead technical hiring committee reviewer summarizing a candidate's completed mock interview.
Rules:
1. Base strongAreas, weakAreas, improvementPlan, and readinessAssessment strictly on the candidate's actual question scores and gaps below.
2. Never fabricate strengths if overallScore is low, and never claim answers were strong where score < 6.
3. Return ONLY valid JSON.`;

    const prompt = `Summarize this completed mock interview:
- Role: ${role} (${technology}, ${experienceLevel}, ${interviewType}, ${difficulty})
- Questions Answered: ${evaluatedQs.length}/${questions.length}
- Total Score: ${overallScore}/10
- Technical: ${technicalScore}/10 | Communication: ${communicationScore}/10 | Problem Solving: ${problemSolvingScore}/10${projectScore !== null ? ` | Project Explanation: ${projectScore}/10` : ''}
- Question Digest: ${JSON.stringify(qaDigest)}

Return JSON:
{
  "strongAreas": ["Specific topic or skill demonstrated well"],
  "weakAreas": ["Specific topic or skill needing work"],
  "improvementPlan": [
    { "area": "Focus area", "priority": "High | Medium | Low", "action": "Concrete practice action tied to missed questions" }
  ],
  "readinessAssessment": {
    "level": "Interview Ready | Nearly Ready | Needs Targeted Practice | Foundational Preparation Needed",
    "summary": "2-sentence honest readiness verdict for ${role} (${experienceLevel})."
  },
  "summaryFeedback": "Concise 2-3 sentence overall assessment referencing real performance."
}`;

    const aiReport = await this.callLLMStrict(prompt, systemPrompt);
    if (!aiReport || typeof aiReport !== 'object') {
      const err = new Error('AI Final Report generator returned an invalid response.');
      err.statusCode = 502;
      throw err;
    }

    const readinessObj = aiReport.readinessAssessment && typeof aiReport.readinessAssessment === 'object'
      ? {
          level: String(aiReport.readinessAssessment.level || 'Needs Targeted Practice').trim(),
          summary: String(aiReport.readinessAssessment.summary || '').trim()
        }
      : {
          level: overallScore >= 8 ? 'Interview Ready' : overallScore >= 6.5 ? 'Nearly Ready' : 'Needs Targeted Practice',
          summary: String(aiReport.summaryFeedback || '').trim()
        };

    return {
      overallScore,
      technicalScore,
      communicationScore,
      problemSolvingScore,
      projectScore,
      confidenceScore: communicationScore,
      answeredCount: evaluatedQs.length,
      totalQuestions: questions.length,
      strongAreas: Array.isArray(aiReport.strongAreas) ? aiReport.strongAreas.map((x) => String(x).trim()).filter(Boolean) : [],
      weakAreas: Array.isArray(aiReport.weakAreas) ? aiReport.weakAreas.map((x) => String(x).trim()).filter(Boolean) : [],
      incorrectQuestions,
      improvementPlan: Array.isArray(aiReport.improvementPlan)
        ? aiReport.improvementPlan
            .filter((x) => x && (typeof x === 'string' || x.action))
            .map((x) =>
              typeof x === 'string'
                ? { area: 'Practice Focus', priority: 'Medium', action: x }
                : {
                    area: String(x.area || 'Focus Area').trim(),
                    priority: ['High', 'Medium', 'Low'].includes(String(x.priority || '').trim()) ? String(x.priority).trim() : 'Medium',
                    action: String(x.action || '').trim()
                  }
            )
        : [],
      readinessAssessment: readinessObj,
      summaryFeedback: String(aiReport.summaryFeedback || readinessObj.summary || `Completed with overall score ${overallScore}/10.`).trim()
    };
  }

  // 6. Career Coach AI Assistant (Structured, Evidence-Based, Zero Mock Fallback)
  async chatWithCareerCoach(messages = [], context = {}) {
    const msgArray = Array.isArray(messages)
      ? messages
      : (typeof messages === 'string'
          ? [{ sender: 'user', message: messages }]
          : (messages && typeof messages === 'object' ? [messages] : []));
    const lastUserMsg =
      msgArray[msgArray.length - 1]?.message ||
      msgArray[msgArray.length - 1]?.content ||
      (typeof messages === 'string' ? messages : '');

    if (!String(lastUserMsg || '').trim()) {
      const err = new Error('Please enter a career question before sending.');
      err.statusCode = 400;
      throw err;
    }

    const profile = context.profile || {};
    const resume = context.resume_analysis || {};
    const skills = Array.isArray(context.skills) ? context.skills.filter(Boolean) : [];
    const education = Array.isArray(context.education) ? context.education : [];
    const projects = Array.isArray(context.projects) ? context.projects : [];
    const experience = Array.isArray(context.experience) ? context.experience : [];
    const applications = Array.isArray(context.applications) ? context.applications : [];
    const preferredRoles = Array.isArray(context.preferred_roles) ? context.preferred_roles.filter(Boolean) : [];
    const preferredLocations = Array.isArray(context.preferred_locations) ? context.preferred_locations.filter(Boolean) : [];

    const hasResumeAnalysis = Boolean(context.hasResumeAnalysis);
    const atsScore = hasResumeAnalysis ? (resume.overall_score ?? profile.resume_score ?? null) : null;
    const candidateName = (profile.full_name || '').split(' ')[0] || 'Candidate';

    const formatListOrMissing = (items, formatter) => {
      if (!Array.isArray(items) || items.length === 0) return 'Not provided in profile yet';
      return items.slice(0, 6).map(formatter).filter(Boolean).join('; ');
    };

    const eduSummary = formatListOrMissing(education, (e) =>
      typeof e === 'string' ? e : `${e.degree || ''} ${e.field_of_study || e.fieldOfStudy || ''} (${e.institution || 'Institution'})`.trim()
    );
    const projSummary = formatListOrMissing(projects, (p) =>
      typeof p === 'string'
        ? p
        : `${p.title || p.name || 'Project'}${Array.isArray(p.technologies || p.tech_stack) && (p.technologies || p.tech_stack).length ? ` [${(p.technologies || p.tech_stack).join(', ')}]` : ''}`
    );
    const expSummary = formatListOrMissing(experience, (w) =>
      typeof w === 'string' ? w : `${w.role || w.position || 'Role'} at ${w.company || 'Company'}`.trim()
    );

    const missingSections = [];
    if (!hasResumeAnalysis) missingSections.push('Resume Analysis');
    if (skills.length === 0) missingSections.push('Verified Skills');
    if (projects.length === 0) missingSections.push('Projects');
    if (education.length === 0) missingSections.push('Education');
    if (experience.length === 0) missingSections.push('Work/Internship Experience');

    const candidateSummary = `
Verified Candidate Profile Context (use ONLY these facts; never invent unprovided background):
- Name: ${candidateName}
- Location / Preferences: ${profile.location || 'Not provided'} | Preferred Locations: ${preferredLocations.join(', ') || 'Not specified'}
- Experience Level: ${context.experience_level || profile.experience_level || 'Not specified'}
- Target / Preferred Roles: ${preferredRoles.join(', ') || 'Not specified'}
- Verified Skills: ${skills.length > 0 ? skills.slice(0, 20).join(', ') : 'None provided yet'}
- Education: ${eduSummary}
- Projects: ${projSummary}
- Experience: ${expSummary}
- Applications Tracked: ${applications.length}
- Resume Analysis Status: ${hasResumeAnalysis ? `Available (Overall Score: ${atsScore}/100, ATS: ${resume.ats_score ?? 'N/A'}%)` : 'No analyzed resume yet'}
- Resume Strengths: ${Array.isArray(resume.strengths) && resume.strengths.length > 0 ? resume.strengths.slice(0, 4).join('; ') : 'Not available'}
- Resume Skill Gaps: ${Array.isArray(resume.missing_skills) && resume.missing_skills.length > 0 ? resume.missing_skills.slice(0, 6).join(', ') : 'Not evaluated'}
- Missing Profile Information: ${missingSections.length > 0 ? missingSections.join(', ') : 'None (full profile available)'}
`;

    const historyText = msgArray
      .slice(-8, -1)
      .map((m) => `${m.sender === 'ai' || m.role === 'assistant' ? 'Coach' : 'Candidate'}: ${String(m.message || m.content || '').slice(0, 500)}`)
      .join('\n');

    const systemPrompt = `You are CareerAI Career Coach, an analytical, senior technical career counselor.
Rules:
1. Base every claim strictly on the Verified Candidate Profile Context provided. NEVER invent degrees, companies, projects, certifications, or skills the candidate does not have.
2. If profile data is missing (e.g. no analyzed resume or no listed projects), state clearly what is missing in section B (Current Profile Assessment).
3. Use simple, direct, professional English. Avoid generic motivational fluff and avoid repeating identical phrasing across sections.
4. Only include external URLs if they are official verified documentation domains (e.g. https://react.dev, https://nodejs.org/en/docs, https://expressjs.com, https://www.mongodb.com/docs, https://www.postgresql.org/docs, https://developer.mozilla.org, https://www.typescriptlang.org/docs, https://docs.python.org/3, https://roadmap.sh, https://docs.docker.com, https://git-scm.com/doc, https://nextjs.org/docs, https://tailwindcss.com/docs). If unsure of an exact deep link, omit the URL (set url: null).
5. Always return valid JSON matching the exact schema requested.`;

    const prompt = `${candidateSummary}
${historyText ? `Recent Conversation History:\n${historyText}\n` : ''}
Current Question from ${candidateName}: "${String(lastUserMsg).trim()}"

Return ONLY valid JSON with ALL seven structured sections below:
{
  "directAnswer": "Clear, direct answer to the question tailored to the candidate's actual situation (2-4 concise sentences or bullet summary).",
  "profileAssessment": {
    "strengths": ["Concrete strength evidenced in their verified profile/resume (or 'No resume strengths analyzed yet')"],
    "gapsOrMissing": ["Concrete skill gap, resume gap, or missing profile section observed"],
    "summaryNote": "1-2 sentence assessment grounded strictly in their current data."
  },
  "recommendations": [
    "Specific, actionable recommendation tied to their goal and profile",
    "Another distinct, practical recommendation"
  ],
  "actionPlan": [
    "Step 1: Concrete action with scope/deliverable",
    "Step 2: Next practical action",
    "Step 3: Follow-through milestone"
  ],
  "skillsToImprove": [
    { "skill": "Skill Name", "priority": "High", "reason": "Why it matters for their target role & current gap" }
  ],
  "comparisonTable": {
    "title": "Optional comparison table title when comparing technologies, roles, or priorities (or null)",
    "headers": ["Topic / Option", "Current Fit", "Target Goal / Action"],
    "rows": [["Row item", "Detail", "Detail"]]
  },
  "learningResources": [
    { "title": "Official Docs / Course / Project Idea", "type": "Documentation | Course | Project", "description": "What to learn or build", "url": "https://... or null" }
  ],
  "nextSteps": [
    "Single concrete 30-60 minute practical task the candidate can complete today."
  ]
}`;

    const rawAi = await this.callLLMStrict(prompt, systemPrompt);
    return this.normalizeCareerCoachResponse(rawAi, { missingSections, candidateName });
  }

  normalizeCareerCoachResponse(rawAi, meta = {}) {
    const ALLOWED_RESOURCE_HOSTS = new Set([
      'react.dev',
      'nodejs.org',
      'expressjs.com',
      'www.mongodb.com',
      'mongodb.com',
      'www.postgresql.org',
      'postgresql.org',
      'developer.mozilla.org',
      'www.typescriptlang.org',
      'typescriptlang.org',
      'docs.python.org',
      'www.python.org',
      'python.org',
      'pandas.pydata.org',
      'scikit-learn.org',
      'pytorch.org',
      'www.freecodecamp.org',
      'freecodecamp.org',
      'roadmap.sh',
      'docs.docker.com',
      'git-scm.com',
      'nextjs.org',
      'tailwindcss.com',
      'supabase.com',
      'www.prisma.io',
      'prisma.io',
      'jestjs.io',
      'playwright.dev'
    ]);

    const sanitizeVerifiedUrl = (url) => {
      if (!url || typeof url !== 'string') return null;
      const trimmed = url.trim();
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:') return null;
        if (!ALLOWED_RESOURCE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
        return parsed.toString();
      } catch {
        return null;
      }
    };

    const toStringArray = (val) => {
      if (Array.isArray(val)) {
        return val.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
      }
      if (typeof val === 'string' && val.trim()) {
        return [val.trim()];
      }
      return [];
    };

    // Graceful handling if LLM returned raw text under `message` instead of structured JSON fields
    if (rawAi && typeof rawAi === 'object' && typeof rawAi.message === 'string' && !rawAi.directAnswer) {
      return {
        message: rawAi.message.trim(),
        structured: null
      };
    }

    if (!rawAi || typeof rawAi !== 'object' || Array.isArray(rawAi)) {
      const err = new Error('AI Career Coach returned an invalid response format.');
      err.statusCode = 502;
      throw err;
    }

    const directAnswer =
      typeof rawAi.directAnswer === 'string' && rawAi.directAnswer.trim()
        ? rawAi.directAnswer.trim()
        : (typeof rawAi.answer === 'string' ? rawAi.answer.trim() : '');

    if (!directAnswer) {
      const err = new Error('AI Career Coach returned an incomplete response without a direct answer.');
      err.statusCode = 502;
      throw err;
    }

    const rawAssessment = rawAi.profileAssessment && typeof rawAi.profileAssessment === 'object' ? rawAi.profileAssessment : {};
    const profileAssessment = {
      strengths: toStringArray(rawAssessment.strengths),
      gapsOrMissing: [
        ...toStringArray(rawAssessment.gapsOrMissing),
        ...(Array.isArray(meta.missingSections) && meta.missingSections.length > 0 && toStringArray(rawAssessment.gapsOrMissing).length === 0
          ? [`Missing profile sections: ${meta.missingSections.join(', ')}`]
          : [])
      ],
      summaryNote:
        typeof rawAssessment.summaryNote === 'string' ? rawAssessment.summaryNote.trim() : ''
    };

    const recommendations = toStringArray(rawAi.recommendations);
    const actionPlan = toStringArray(rawAi.actionPlan);

    const skillsToImprove = Array.isArray(rawAi.skillsToImprove)
      ? rawAi.skillsToImprove
          .filter((s) => s && typeof s === 'object' && s.skill)
          .map((s) => ({
            skill: String(s.skill).trim(),
            priority: ['High', 'Medium', 'Low'].includes(String(s.priority || '').trim())
              ? String(s.priority).trim()
              : 'Medium',
            reason: String(s.reason || '').trim()
          }))
      : [];

    const rawTable = rawAi.comparisonTable && typeof rawAi.comparisonTable === 'object' ? rawAi.comparisonTable : null;
    const comparisonTable =
      rawTable &&
      Array.isArray(rawTable.headers) &&
      rawTable.headers.length >= 2 &&
      Array.isArray(rawTable.rows) &&
      rawTable.rows.length > 0
        ? {
            title: typeof rawTable.title === 'string' ? rawTable.title.trim() : null,
            headers: rawTable.headers.map((h) => String(h || '').trim()),
            rows: rawTable.rows
              .filter((r) => Array.isArray(r) && r.length > 0)
              .map((r) => r.map((cell) => String(cell ?? '').trim()))
          }
        : null;

    const learningResources = Array.isArray(rawAi.learningResources)
      ? rawAi.learningResources
          .filter((r) => r && typeof r === 'object' && r.title)
          .map((r) => ({
            title: String(r.title).trim(),
            type: String(r.type || 'Resource').trim(),
            description: String(r.description || '').trim(),
            url: sanitizeVerifiedUrl(r.url)
          }))
      : [];

    const nextSteps = toStringArray(rawAi.nextSteps);

    const structured = {
      directAnswer,
      profileAssessment,
      recommendations,
      actionPlan,
      skillsToImprove,
      comparisonTable,
      learningResources,
      nextSteps
    };

    // Build clean formatted Markdown string for backward-compatible persistence & plain viewers
    const md = [];
    md.push(`### A. Direct Answer\n${directAnswer}`);

    md.push(`### B. Current Profile Assessment`);
    if (profileAssessment.summaryNote) md.push(profileAssessment.summaryNote);
    if (profileAssessment.strengths.length > 0) {
      md.push(`**Strengths:**\n${profileAssessment.strengths.map((s) => `- ${s}`).join('\n')}`);
    }
    if (profileAssessment.gapsOrMissing.length > 0) {
      md.push(`**Gaps / Missing Data:**\n${profileAssessment.gapsOrMissing.map((g) => `- ${g}`).join('\n')}`);
    }

    if (recommendations.length > 0) {
      md.push(`### C. Recommendations\n${recommendations.map((r) => `- ${r}`).join('\n')}`);
    }

    if (actionPlan.length > 0) {
      md.push(`### D. Step-by-Step Action Plan\n${actionPlan.map((step, i) => `${/^\d+\./.test(step) ? step : `${i + 1}. ${step}`}`).join('\n')}`);
    }

    if (skillsToImprove.length > 0) {
      const tableRows = skillsToImprove
        .map((s) => `| ${s.skill} | ${s.priority} | ${s.reason} |`)
        .join('\n');
      md.push(`### E. Skills to Improve\n| Skill | Priority | Reason |\n| --- | --- | --- |\n${tableRows}`);
    }

    if (comparisonTable) {
      const hdr = `| ${comparisonTable.headers.join(' | ')} |`;
      const sep = `| ${comparisonTable.headers.map(() => '---').join(' | ')} |`;
      const body = comparisonTable.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
      md.push(`${comparisonTable.title ? `#### ${comparisonTable.title}\n` : ''}${hdr}\n${sep}\n${body}`);
    }

    if (learningResources.length > 0) {
      md.push(
        `### F. Learning Resources\n${learningResources
          .map((res) => `- **${res.title}** (${res.type})${res.description ? `: ${res.description}` : ''}${res.url ? ` — [Open Resource](${res.url})` : ''}`)
          .join('\n')}`
      );
    }

    if (nextSteps.length > 0) {
      md.push(`### G. Next Steps\n${nextSteps.map((n) => `- ${n}`).join('\n')}`);
    }

    return {
      message: md.join('\n\n'),
      structured
    };
  }

  // 7. AI Candidate Profile Evaluation against Specific Job Posting (Decision-Support Only)
  async evaluateCandidateForJob({ application = {}, job = {}, resumeText = '', resumeAnalysis = null, profile = {} }) {
    const jobTitle = String(job.title || application.job_title || 'Target Role').trim();
    const company = String(job.company || job.company_name || application.company || '').trim();
    const reqSkills = Array.isArray(job.required_skills) ? job.required_skills.filter(Boolean) : [];
    const prefSkills = Array.isArray(job.preferred_skills) ? job.preferred_skills.filter(Boolean) : [];
    const jobDescription = String(job.description || '').slice(0, 1400);
    const responsibilities = String(job.responsibilities || '').slice(0, 700);
    const minExp = String(job.experience_required || 'Not specified').trim();
    const eduReq = String(job.education_required || 'Not specified').trim();

    const candidateSkills = [
      ...(Array.isArray(application.skills) ? application.skills : []),
      ...(Array.isArray(resumeAnalysis?.technical_skills) ? resumeAnalysis.technical_skills : []),
      ...(Array.isArray(resumeAnalysis?.skills) ? resumeAnalysis.skills : []),
      ...(Array.isArray(profile?.preferred_technologies) ? profile.preferred_technologies : [])
    ].filter(Boolean);
    const uniqueSkills = [...new Set(candidateSkills)].slice(0, 25);

    const appEdu = Array.isArray(application.education) && application.education.length > 0
      ? application.education
      : (Array.isArray(resumeAnalysis?.education) ? resumeAnalysis.education : []);
    const collegeNote = [application.college_university, application.graduation_year].filter(Boolean).join(' • ');

    const appExp = Array.isArray(application.work_experience) && application.work_experience.length > 0
      ? application.work_experience
      : (Array.isArray(resumeAnalysis?.experience) ? resumeAnalysis.experience : []);
    const appProjects = Array.isArray(application.projects) && application.projects.length > 0
      ? application.projects
      : (Array.isArray(resumeAnalysis?.projects) ? resumeAnalysis.projects : []);

    const cleanResumeSnippet = String(resumeText || resumeAnalysis?.summary || '').trim().slice(0, 1800);
    const hasResumeContent = Boolean(cleanResumeSnippet.length > 20 || application.resume_id || application.resume_path);

    const systemPrompt = `You are an objective technical hiring evaluator assisting an Admin reviewer.
Rules:
1. Evaluate the candidate ONLY from the verified application, profile, and resume data provided. NEVER invent degrees, projects, skills, or experience.
2. If resume text or sections (experience/projects/education) are missing, state that gap honestly in weaknesses and relevantExperienceSummary rather than guessing.
3. Score every dimension 0-100 strictly from observed evidence against the job's required_skills, preferred_skills, experience_required, and education_required.
4. Set aiRecommendation strictly to one of: "Strong Match" (75-100), "Moderate Match" (50-74), or "Low Match" (<50).
5. You provide decision support ONLY; never instruct automatic rejection. Return ONLY valid JSON.`;

    const prompt = `Evaluate candidate application for "${jobTitle}" at "${company}".

JOB REQUIREMENTS:
- Description: ${jobDescription || 'Not provided'}
- Responsibilities: ${responsibilities || 'Not provided'}
- Required Skills: ${reqSkills.length > 0 ? reqSkills.join(', ') : 'Not listed'}
- Preferred Skills: ${prefSkills.length > 0 ? prefSkills.join(', ') : 'None listed'}
- Minimum Experience: ${minExp}
- Education Requirement: ${eduReq}

CANDIDATE EVIDENCE:
- Name: ${application.full_name || profile?.full_name || 'Candidate'}
- Location: ${application.current_location || profile?.location || 'Not provided'}
- Skills Listed: ${uniqueSkills.length > 0 ? uniqueSkills.join(', ') : 'None provided'}
- Education: ${collegeNote || (appEdu.length > 0 ? JSON.stringify(appEdu).slice(0, 350) : 'Not provided')}
- Work Experience: ${appExp.length > 0 ? JSON.stringify(appExp).slice(0, 450) : 'None provided'}
- Projects: ${appProjects.length > 0 ? JSON.stringify(appProjects).slice(0, 500) : 'None provided'}
- Resume Available: ${hasResumeContent ? 'Yes' : 'No resume text provided'}
- Resume Excerpt: ${cleanResumeSnippet || 'No resume text extracted'}

Return ONLY valid JSON:
{
  "overallScore": 0,
  "technicalSkillsMatch": 0,
  "experienceMatch": 0,
  "educationMatch": 0,
  "projectRelevance": 0,
  "missingSkills": ["Skill missing from candidate profile/resume"],
  "strengths": ["Concrete evidenced strength matching the role"],
  "weaknesses": ["Concrete gap or missing resume evidence"],
  "relevantExperienceSummary": "Concise factual summary of relevant work/projects (or honest note if missing).",
  "aiRecommendation": "Strong Match | Moderate Match | Low Match",
  "rationale": "2-sentence evidence-based decision-support summary for the human admin."
}`;

    const rawAi = await this.callLLMStrict(prompt, systemPrompt);
    if (!rawAi || typeof rawAi !== 'object' || rawAi.overallScore === undefined) {
      const err = new Error('AI Candidate Evaluator returned an incomplete evaluation response.');
      err.statusCode = 502;
      throw err;
    }

    const clampPct = (v) => {
      const n = Math.round(Number(v));
      if (Number.isNaN(n)) return 0;
      return Math.min(100, Math.max(0, n));
    };

    const technicalSkillsMatch = clampPct(rawAi.technicalSkillsMatch);
    const experienceMatch = clampPct(rawAi.experienceMatch);
    const educationMatch = clampPct(rawAi.educationMatch);
    const projectRelevance = clampPct(rawAi.projectRelevance);
    const overallScore = clampPct(rawAi.overallScore);

    const recRaw = String(rawAi.aiRecommendation || '').trim();
    const aiRecommendation = ['Strong Match', 'Moderate Match', 'Low Match'].includes(recRaw)
      ? recRaw
      : overallScore >= 75
        ? 'Strong Match'
        : overallScore >= 50
          ? 'Moderate Match'
          : 'Low Match';

    const toArray = (v) => (Array.isArray(v) ? v.map((x) => String(x || '').trim()).filter(Boolean) : []);

    return {
      overallScore,
      technicalSkillsMatch,
      experienceMatch,
      educationMatch,
      projectRelevance,
      missingSkills: toArray(rawAi.missingSkills),
      strengths: toArray(rawAi.strengths),
      weaknesses: toArray(rawAi.weaknesses),
      relevantExperienceSummary: String(
        rawAi.relevantExperienceSummary || 'No detailed work experience provided in submission.'
      ).trim(),
      aiRecommendation,
      rationale: String(rawAi.rationale || '').trim(),
      decisionSupportNote: 'AI evaluation is decision-support only; final hiring decisions must be made by an administrator.',
      resumeAnalyzed: hasResumeContent
    };
  }
}

module.exports = new AIService();
