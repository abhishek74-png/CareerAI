-- CareerAI Supabase Database Schema
-- Migration 01: Core Tables & Relationships

-- Enable UUID Extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles Table
CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE, -- References auth.users(id) in Supabase
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(50),
    location VARCHAR(255),
    headline VARCHAR(255),
    role VARCHAR(50) DEFAULT 'candidate', -- 'candidate', 'admin'
    bio TEXT,
    github_url VARCHAR(500),
    linkedin_url VARCHAR(500),
    portfolio_url VARCHAR(500),
    preferred_roles TEXT[], -- e.g. Array of target titles
    preferred_locations TEXT[],
    work_preference VARCHAR(50) DEFAULT 'Remote',
    experience_level VARCHAR(50) DEFAULT 'Fresh Graduate', -- 'Entry', 'Fresh Graduate', 'Mid', 'Senior'
    preferred_technologies TEXT[],
    resume_score INT DEFAULT 0,
    career_readiness INT DEFAULT 0,
    profile_completion INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Education Table
CREATE TABLE IF NOT EXISTS education (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    degree VARCHAR(255) NOT NULL,
    institution VARCHAR(255) NOT NULL,
    graduation_year INT,
    field_of_study VARCHAR(255),
    start_date VARCHAR(50),
    end_date VARCHAR(50),
    description TEXT,
    grade_gpa VARCHAR(50),
    coursework TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Skills Master Table
CREATE TABLE IF NOT EXISTS skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    category VARCHAR(100) NOT NULL, -- 'Programming', 'Frontend', 'Backend', 'Database', 'Cloud', 'Tools', 'Soft Skills'
    demand_level VARCHAR(50) DEFAULT 'High',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. User Skills Junction Table
CREATE TABLE IF NOT EXISTS user_skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    skill_name VARCHAR(100) NOT NULL,
    proficiency VARCHAR(50) DEFAULT 'Intermediate', -- 'Beginner', 'Intermediate', 'Advanced', 'Expert'
    category VARCHAR(100) DEFAULT 'Technical',
    verified_by_resume BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Projects Table
CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    technologies TEXT[],
    repo_url VARCHAR(500),
    live_url VARCHAR(500),
    impact TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Experience Table
CREATE TABLE IF NOT EXISTS experience (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    company VARCHAR(255) NOT NULL,
    role VARCHAR(255) NOT NULL,
    start_date VARCHAR(50),
    end_date VARCHAR(50),
    duration VARCHAR(100),
    description TEXT,
    skills_used TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. Resumes Table
CREATE TABLE IF NOT EXISTS resumes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size INT,
    file_type VARCHAR(100),
    raw_text TEXT,
    uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. Resume Analysis Table
CREATE TABLE IF NOT EXISTS resume_analysis (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    resume_id UUID REFERENCES resumes(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    overall_score INT NOT NULL DEFAULT 85,
    ats_score INT DEFAULT 80,
    skill_score INT DEFAULT 85,
    experience_score INT DEFAULT 80,
    formatting_score INT DEFAULT 90,
    summary TEXT,
    skills TEXT[],
    technical_skills TEXT[],
    soft_skills TEXT[],
    education JSONB,
    experience JSONB,
    projects JSONB,
    strengths TEXT[],
    weaknesses TEXT[],
    missing_skills TEXT[],
    recommended_roles TEXT[],
    improvement_suggestions TEXT[],
    suggestions TEXT[],
    extracted_data JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. Jobs Table
CREATE TABLE IF NOT EXISTS jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) NOT NULL,
    company VARCHAR(255) NOT NULL,
    company_logo VARCHAR(500),
    location VARCHAR(255) NOT NULL,
    work_mode VARCHAR(50) DEFAULT 'Hybrid', -- 'Remote', 'Onsite', 'Hybrid'
    employment_type VARCHAR(50) DEFAULT 'Full-time', -- 'Full-time', 'Internship', 'Contract'
    experience_required VARCHAR(100) DEFAULT '0-2 years',
    salary_range VARCHAR(100),
    description TEXT NOT NULL,
    required_skills TEXT[] NOT NULL,
    preferred_skills TEXT[],
    education_required VARCHAR(255) DEFAULT 'B.Tech / B.E / B.Sc Computer Science',
    application_url VARCHAR(500),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. Saved Jobs Table
CREATE TABLE IF NOT EXISTS saved_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(profile_id, job_id)
);

-- 11. Applications Table
CREATE TABLE IF NOT EXISTS applications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
    job_title VARCHAR(255) NOT NULL,
    company VARCHAR(255) NOT NULL,
    status VARCHAR(50) DEFAULT 'Applied', -- 'Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Rejected'
    applied_date DATE DEFAULT CURRENT_DATE,
    interview_date DATE,
    notes TEXT,
    job_url VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 12. Career Roles Master Table
CREATE TABLE IF NOT EXISTS career_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title VARCHAR(255) UNIQUE NOT NULL,
    category VARCHAR(100) NOT NULL,
    description TEXT,
    avg_salary VARCHAR(100),
    growth_rate VARCHAR(50),
    required_skills TEXT[] NOT NULL,
    recommended_projects TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 13. Skill Gaps Table
CREATE TABLE IF NOT EXISTS skill_gaps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    target_role VARCHAR(255) NOT NULL,
    gap_percentage INT NOT NULL,
    matching_skills TEXT[],
    missing_skills JSONB, -- Array of objects: { skill, importance, currentLevel, requiredLevel, priority }
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 14. Learning Roadmaps Table
CREATE TABLE IF NOT EXISTS learning_roadmaps (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    target_role VARCHAR(255) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    duration_weeks INT DEFAULT 4,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 15. Roadmap Items Table
CREATE TABLE IF NOT EXISTS roadmap_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    roadmap_id UUID REFERENCES learning_roadmaps(id) ON DELETE CASCADE,
    week_number INT NOT NULL,
    topic VARCHAR(255) NOT NULL,
    description TEXT,
    resources TEXT[],
    estimated_hours INT,
    priority VARCHAR(50) DEFAULT 'High',
    is_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 16. Interview Sessions Table
CREATE TABLE IF NOT EXISTS interview_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    target_role VARCHAR(255) NOT NULL,
    technology VARCHAR(100),
    interview_type VARCHAR(50) DEFAULT 'Technical', -- 'Technical', 'HR', 'Behavioral', 'System Design', 'Mixed'
    overall_score NUMERIC(3, 1) DEFAULT 0.0,
    technical_score NUMERIC(3, 1) DEFAULT 0.0,
    communication_score NUMERIC(3, 1) DEFAULT 0.0,
    confidence_score NUMERIC(3, 1) DEFAULT 0.0,
    status VARCHAR(50) DEFAULT 'In Progress', -- 'In Progress', 'Completed'
    summary_feedback TEXT,
    strong_areas TEXT[],
    weak_areas TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 17. Interview Questions & Answers
CREATE TABLE IF NOT EXISTS interview_questions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES interview_sessions(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    category VARCHAR(100),
    difficulty VARCHAR(50) DEFAULT 'Intermediate',
    expected_key_points TEXT[],
    user_answer TEXT,
    score NUMERIC(3, 1),
    feedback TEXT,
    ideal_answer TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 18. Career Chat Sessions & Messages
CREATE TABLE IF NOT EXISTS career_chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    title VARCHAR(255) DEFAULT 'Career Guidance',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS career_chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID REFERENCES career_chat_sessions(id) ON DELETE CASCADE,
    sender VARCHAR(50) NOT NULL, -- 'user', 'ai'
    message TEXT NOT NULL,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for Fast Query Performance
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_user_skills_profile ON user_skills(profile_id);
CREATE INDEX IF NOT EXISTS idx_jobs_active ON jobs(is_active);
CREATE INDEX IF NOT EXISTS idx_applications_profile ON applications(profile_id);
CREATE INDEX IF NOT EXISTS idx_saved_jobs_profile ON saved_jobs(profile_id);
