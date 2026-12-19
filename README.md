# CareerAI – AI-Powered Career Guidance & Job Recommendation System
live - https://careerai-web.netlify.app/
> **B.Tech Final-Year Capstone Project**  
> A production-quality full-stack AI SaaS platform that analyzes candidate resumes, extracts technical & soft skills, scores ATS readiness, recommends matching job roles, visualizes skill gaps, generates personalized learning roadmaps, conducts interactive AI mock interviews, and tracks job applications.

---

## 🌟 Key Features & Core Intelligence

1. **AI Resume Parser & ATS Scorer**: Drag-and-drop PDF/DOCX resume processing. Extracts contact info, education, categorized technical skills, and project experience. Outputs ATS readiness scores, formatting ratings, strengths, weaknesses, and improvement tips.
2. **Multi-Factor Job Matching Engine**: Algorithmic scoring evaluating Skill Match (40%), Experience (20%), Education (10%), Projects (10%), Career Interest (10%), and Work Mode/Location (10%). Generates "Why this job matches you" rationales and explicit skill gap highlights.
3. **Skill Gap Analyzer**: Visual target role matrix comparing candidate skills vs required industry specs. Displays skill importance and learning priorities (Critical, High, Medium).
4. **Personalized Learning Roadmap**: AI-generated 4-week structured curriculum with checkable modules, estimated hours, and topic descriptions.
5. **AI Career Coach Chat**: Context-aware AI guidance assistant pre-loaded with candidate profile, resume scores, and target preferences.
6. **Interactive AI Mock Interview Room**: Configurable technical & HR interview practice. Provides live audio/text response inputs and instant 0-10 score feedback with ideal model answers and full session report cards.
7. **Job Application Tracker**: Kanban board and status manager (Saved, Applied, Screening, Interview, Offer, Rejected) with pipeline response rates.
8. **Admin Management & Analytics**: Metrics dashboard with user growth trends, top demanded skills charts, AI token usage, candidate lists, and Job posting CRUD.

---

## 🛠️ Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Lucide Icons, Recharts, Framer Motion, Axios, React Router v6
- **Backend**: Node.js, Express.js, Multer, `pdf-parse`, `mammoth`, `jsonwebtoken`, `bcryptjs`
- **Database & Security**: Supabase PostgreSQL schema, Row Level Security (RLS) policies, UUID primary keys
- **AI Integration**: Dual-mode architecture supporting OpenAI-compatible LLM APIs (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`) and an offline **Mock AI Engine** (`AI_PROVIDER=mock`) for zero-dependency evaluation.

---

## 📁 Repository Monorepo Structure

```
Powered career/
├── client/                     # React + Vite Frontend
│   ├── src/
│   │   ├── components/         # Navbar, Sidebar, JobCard, SkillBadge
│   │   ├── context/            # AuthContext, ThemeContext
│   │   ├── layouts/            # DashboardLayout, MainLayout
│   │   ├── pages/              # LandingPage, Login, Register, Onboarding, Dashboard, ResumeAnalyzer, JobDiscovery, CareerMatch, SkillGap, Roadmap, CareerCoach, InterviewPrep, MockInterviewRoom, Applications, Profile, AdminDashboard
│   │   ├── services/           # api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
├── server/                     # Express REST API Backend
│   ├── config/                 # env.js
│   ├── controllers/            # auth, resume, job, recommendation, roadmap, coach, interview, application, admin
│   ├── middleware/             # authMiddleware, uploadMiddleware, errorHandler
│   ├── routes/                 # Express API routes
│   ├── services/               # aiService, resumeParserService, matchingEngine, mockDataStore
│   ├── uploads/                # Resume temp storage
│   ├── app.js
│   └── package.json
├── supabase/                   # PostgreSQL Schema & Seed
│   ├── migrations/             # 01_schema.sql, 02_rls.sql
│   └── seed/                   # seed_data.sql (30+ jobs, 10+ roles, 50+ skills)
├── .env.example
├── .env
├── package.json
└── README.md
```

---

## ⚙️ Environment Configuration

Copy `.env.example` to `.env` in the root folder:

```env
# Client Environment Variables
VITE_API_URL=http://localhost:5000/api

# Server Environment Variables
PORT=5000
NODE_ENV=development

# Supabase Configuration
SUPABASE_URL=https://your-supabase-url.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# AI Provider Configuration
# Options: mock, openai, deepseek, groq
AI_PROVIDER=mock
AI_API_KEY=your_ai_api_key_here
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini

# Authentication
JWT_SECRET=super-secret-jwt-key-change-in-production-2026
```

---

## 🚀 How to Run the Project

### 1. Install All Dependencies

```bash
npm run install:all
```

### 2. Run Client & Backend Concurrently

In Terminal 1 (Backend Express Server):
```bash
npm run dev:server
```

In Terminal 2 (Client Vite React):
```bash
npm run dev:client
```

Access the application in your browser at:
- **Frontend App**: `http://localhost:3000`
- **Backend API**: `http://localhost:5000/api/health`

---

