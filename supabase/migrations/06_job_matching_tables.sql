-- Migration 06: Job Matching & Recommendation System Tables & RLS Policies

-- 1. Ensure jobs Table Columns
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS company_name VARCHAR(255);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS job_type VARCHAR(50) DEFAULT 'Full-time';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS experience_level VARCHAR(100) DEFAULT '0-2 years';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_min INT DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_max INT DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS salary_currency VARCHAR(10) DEFAULT '$';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS remote VARCHAR(50) DEFAULT 'Hybrid';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS source VARCHAR(100) DEFAULT 'CareerAI Direct';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Update company_name from company if null
UPDATE jobs SET company_name = company WHERE company_name IS NULL AND company IS NOT NULL;

-- 2. Create job_skills Table
CREATE TABLE IF NOT EXISTS job_skills (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
    skill_name VARCHAR(100) NOT NULL,
    is_required BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Ensure saved_jobs Table Supports user_id
ALTER TABLE saved_jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 4. Create job_matches Table
CREATE TABLE IF NOT EXISTS job_matches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    job_id UUID REFERENCES jobs(id) ON DELETE CASCADE,
    match_score INT NOT NULL DEFAULT 0,
    matched_skills TEXT[] DEFAULT '{}',
    missing_skills TEXT[] DEFAULT '{}',
    match_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(profile_id, job_id)
);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_matches ENABLE ROW LEVEL SECURITY;

-- 6. RLS Policies
-- Jobs & Job Skills are viewable by all users
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public Jobs Read Policy') THEN
    CREATE POLICY "Public Jobs Read Policy" ON jobs FOR SELECT USING (is_active = true OR is_active IS NULL);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Public Job Skills Read Policy') THEN
    CREATE POLICY "Public Job Skills Read Policy" ON job_skills FOR SELECT USING (true);
  END IF;
END $$;

-- Saved Jobs Policies (Users manage their own saved jobs)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own saved_jobs') THEN
    CREATE POLICY "Users access own saved_jobs" ON saved_jobs FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;
END $$;

-- Job Matches Policies (Users view their own job matches)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own job_matches') THEN
    CREATE POLICY "Users access own job_matches" ON job_matches FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;
END $$;

-- Indexes for Fast Query Performance
CREATE INDEX IF NOT EXISTS idx_job_skills_job_id ON job_skills(job_id);
CREATE INDEX IF NOT EXISTS idx_job_matches_user_id ON job_matches(user_id);
CREATE INDEX IF NOT EXISTS idx_job_matches_profile_id ON job_matches(profile_id);
CREATE INDEX IF NOT EXISTS idx_saved_jobs_user_id ON saved_jobs(user_id);
