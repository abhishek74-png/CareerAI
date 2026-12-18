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

  // 4. Interview Question Generator
  async generateInterviewQuestions(role = "Frontend Developer", technology = "React", difficulty = "Intermediate", interviewType = "Technical", context = {}, questionCount = 5) {
    const skills = context.skills || [];
    const resume = context.resume_analysis || {};
    const topSkills = skills.length > 0 ? skills.slice(0, 5).join(', ') : technology;

    const prompt = `Generate ${questionCount} realistic ${interviewType} interview questions for candidate targeting role "${role}" with technology stack "${technology}".
Candidate Context:
- Verified Skills: ${topSkills}
- Skill Gaps / Missing Skills: ${Array.isArray(resume.missing_skills) ? resume.missing_skills.join(', ') : 'Docker, Cloud Deployment'}
- Difficulty Level: ${difficulty}

Return JSON matching this exact schema:
{
  "questions": [
    {
      "id": "q1",
      "question": "Question text here...",
      "category": "${technology}",
      "difficulty": "${difficulty}",
      "expected_answer_points": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`;

    const apiResult = await this.callLLM(prompt);
    if (apiResult && Array.isArray(apiResult.questions) && apiResult.questions.length > 0) {
      const normalizedQs = apiResult.questions.map((q, idx) => ({
        id: q.id || `q-${idx + 1}`,
        question: q.question || q.questionText || "Explain core concepts in modern web architecture.",
        category: q.category || technology,
        difficulty: q.difficulty || difficulty,
        expected_answer_points: Array.isArray(q.expected_answer_points) ? q.expected_answer_points : (Array.isArray(q.expectedKeyPoints) ? q.expectedKeyPoints : ["Core concept explanation", "Technical details", "Tradeoffs"])
      }));
      return { questions: normalizedQs };
    }

    // Fallback Mock Questions tailored to role & candidate tech
    const questions = [
      {
        id: "q1",
        question: `What are the core performance considerations when building scalable web applications with ${technology}?`,
        category: technology,
        difficulty: difficulty,
        expected_answer_points: [
          `Optimizing state rendering and bundling in ${technology}`,
          "Database query indexing and connection pooling",
          "Caching strategies and asynchronous execution"
        ]
      },
      {
        id: "q2",
        question: `Explain how you handle asynchronous state management and REST API integrations in a ${role} workflow.`,
        category: "Web Architecture",
        difficulty: difficulty,
        expected_answer_points: [
          "Non-blocking async/await execution and Promise error handling",
          "JWT bearer token authorization middleware",
          "Graceful error boundary and fallbacks"
        ]
      },
      {
        id: "q3",
        question: `How do foreign key constraints and relational database indexes improve query performance for ${role} applications?`,
        category: "PostgreSQL & Databases",
        difficulty: difficulty,
        expected_answer_points: [
          "B-Tree index lookups for rapid SELECT queries",
          "Referential integrity enforcement across relational schemas",
          "Preventing N+1 query overhead with explicit JOIN queries"
        ]
      },
      {
        id: "q4",
        question: `Walk me through your process for troubleshooting and resolving a production issue in a ${role} codebase.`,
        category: interviewType === 'HR' ? 'Behavioral' : 'Debugging & Systems',
        difficulty: difficulty,
        expected_answer_points: [
          "Isolating stack trace error logs and empirical log extraction",
          "Reproducing issues in sandbox environments",
          "Deploying regression tests alongside hotfixes"
        ]
      },
      {
        id: "q5",
        question: `What strategies do you use to bridge skill gaps when adopting new tools like ${Array.isArray(resume.missing_skills) && resume.missing_skills[0] ? resume.missing_skills[0] : 'Docker containerization'} in your projects?`,
        category: "Career & Skill Growth",
        difficulty: difficulty,
        expected_answer_points: [
          "Building hands-on proof-of-concept portfolio applications",
          "Studying official documentation and architectural best practices",
          "Integrating automated CI/CD pipelines"
        ]
      }
    ].slice(0, Math.min(10, Math.max(1, Number(questionCount) || 5)));

    return { questions };
  }

  // 5. Evaluate Interview Answer
  async evaluateInterviewAnswer(questionText, userAnswer, role = "Full Stack Developer", context = {}) {
    const prompt = `Evaluate the candidate's answer for question: "${questionText}".
Candidate Answer: "${userAnswer}"
Role: "${role}"

Return JSON:
{
  "score": 8.5,
  "clarity": 8.8,
  "technicalDepth": 8.2,
  "completeness": 8.5,
  "strengths": ["Directly answered the main mechanism", "Used precise technical terminology"],
  "weaknesses": ["Could mention edge case scenarios"],
  "improvement_feedback": "Give a real code example in your response",
  "ideal_answer": "Ideal explanation of the concept..."
}`;

    const apiResult = await this.callLLM(prompt);
    if (apiResult && apiResult.score) {
      return {
        score: typeof apiResult.score === 'number' ? apiResult.score : 8,
        clarity: apiResult.clarity || 8,
        technicalDepth: apiResult.technicalDepth || 8,
        completeness: apiResult.completeness || 8,
        strengths: Array.isArray(apiResult.strengths) ? apiResult.strengths : ["Structured technical response"],
        weaknesses: Array.isArray(apiResult.weaknesses) ? apiResult.weaknesses : ["Could expand on edge cases"],
        improvement_feedback: apiResult.improvement_feedback || apiResult.improvementTips || "Include practical production examples.",
        ideal_answer: apiResult.ideal_answer || apiResult.idealAnswer || "State core principles, implementation details, and error handling."
      };
    }

    // Fallback Mock Evaluator
    const lengthFactor = Math.min(10, Math.max(4, Math.round((userAnswer || '').length / 25)));
    const score = Math.min(9.8, Number((6.5 + (lengthFactor * 0.3)).toFixed(1)));

    return {
      score: score,
      clarity: Math.min(9.8, Number((score + 0.2).toFixed(1))),
      technicalDepth: Math.min(9.8, Number((score - 0.1).toFixed(1))),
      completeness: Math.min(9.8, Number(score.toFixed(1))),
      strengths: [
        "Structured explanation addressing the core technical topic",
        "Accurate usage of software engineering terminology"
      ],
      weaknesses: [
        "Could provide more specific production code examples or edge-case handling"
      ],
      improvement_feedback: "Reference a concrete portfolio project and explain how you handle edge cases or error states in production.",
      ideal_answer: `An ideal answer for ${role} candidates should clearly state the core mechanism, outline real-world implementation steps, discuss performance tradeoffs, and highlight error-handling best practices.`
    };
  }

  // 6. Career Coach AI Assistant
  async chatWithCareerCoach(messages = [], context = {}) {
    const msgArray = Array.isArray(messages)
      ? messages
      : (typeof messages === 'string'
          ? [{ sender: 'user', message: messages }]
          : (messages && typeof messages === 'object' ? [messages] : []));
    const lastUserMsg = msgArray[msgArray.length - 1]?.message || msgArray[msgArray.length - 1]?.content || (typeof messages === 'string' ? messages : "Hello coach");
    const profile = context.profile || {};
    const skills = context.skills || [];
    const resume = context.resume_analysis || {};
    const preferredRoles = context.preferred_roles || profile.preferred_roles || ['Full Stack Developer', 'Software Engineer'];
    const targetRole = Array.isArray(preferredRoles) ? preferredRoles[0] : 'Full Stack Developer';
    const topSkills = skills.length > 0 ? skills.slice(0, 5).join(', ') : 'React, Node.js, JavaScript, PostgreSQL';
    const atsScore = resume.overall_score ?? profile.resume_score ?? 0;
    const missingSkills = Array.isArray(resume.missing_skills) && resume.missing_skills.length > 0
      ? resume.missing_skills.slice(0, 3).join(', ')
      : 'Docker, AWS, CI/CD';
    const candidateName = (profile.full_name || '').split(' ')[0] || 'there';

    const candidateSummary = `
Candidate Profile Context:
- Candidate Name: ${candidateName}
- Target Role: ${targetRole}
- Verified Skills: ${topSkills}
- Resume ATS Score: ${atsScore}/100
- Recommended Roles: ${Array.isArray(resume.recommended_roles) ? resume.recommended_roles.join(', ') : targetRole}
- Strengths: ${Array.isArray(resume.strengths) ? resume.strengths.join('; ') : 'Strong core technical foundation'}
- Skill Gaps / Missing Skills: ${missingSkills}
`;

    const prompt = `${candidateSummary}
Recent Chat Messages:
${msgArray.slice(-6).map(m => `${m.sender || m.role || 'user'}: ${m.message || m.content || ''}`).join('\n')}

User Question: "${lastUserMsg}".

Instructions:
Provide a clear, practical, highly customized career guidance answer based ONLY on the candidate's actual profile details above.
Do not invent unprovided background or claim facts outside their profile.
Return JSON:
{
  "message": "Detailed personalized response text..."
}`;

    const apiResult = await this.callLLM(prompt, "You are CareerAI Coach, an expert personalized career guidance counselor. Provide clear, encouraging, concise, actionable career advice tailored strictly to the candidate's verified profile data.");
    if (apiResult && apiResult.message) return apiResult;

    // Fallback Mock Assistant responses strictly tailored to candidate profile context
    let reply = `Based on your profile as a ${targetRole} with skills in ${topSkills} (ATS Score: ${atsScore}/100), focusing on hands-on project demonstrations and mastering data structures alongside full-stack framework skills will give you a significant advantage in technical interviews.`;

    const lowerMsg = lastUserMsg.toLowerCase();

    if (lowerMsg.includes('suitable') || lowerMsg.includes('roles') || lowerMsg.includes('matches')) {
      reply = `Based on your verified skills in ${topSkills} and ATS score of ${atsScore}/100, your top suitable roles are ${Array.isArray(resume.recommended_roles) ? resume.recommended_roles.join(', ') : targetRole}. Your experience aligns best with junior to mid-level full-stack and web development positions.`;
    } else if (lowerMsg.includes('learn next') || lowerMsg.includes('skills should i learn') || lowerMsg.includes('skill')) {
      reply = `To raise your ATS readiness score (${atsScore}/100) and maximize job match percentages, I recommend learning ${missingSkills}. Adding these technologies to your portfolio projects will fill key industry gaps.`;
    } else if (lowerMsg.includes('resume') || lowerMsg.includes('improve')) {
      reply = `Your current resume ATS score is ${atsScore}/100. To improve it: 1) Explicitly highlight ${topSkills} in project bullet points. 2) Add metrics showing impact (e.g. API response time improvements). 3) Bridge skill gaps by adding projects with ${missingSkills}.`;
    } else if (lowerMsg.includes('interview') || lowerMsg.includes('prepare') || lowerMsg.includes('full stack')) {
      reply = `To prepare for a ${targetRole} interview: 1) Be ready to explain your React & Node.js architecture choices out loud using the STAR method. 2) Review system design fundamentals like REST API design, database indexing, and state management. 3) Practice with our Mock Interview module!`;
    } else if (lowerMsg.includes('matching') || lowerMsg.includes('not matching') || lowerMsg.includes('why')) {
      reply = `When job matching is lower, it's usually because job descriptions require specific tools like ${missingSkills}. Adding even foundational practice with these tools to your profile will quickly boost your recommendation scores.`;
    }

    return { message: reply };
  }
}

module.exports = new AIService();
