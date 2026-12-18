-- Migration 03: Profile Additions & RLS Policies

-- Add missing columns to profiles table if they don't exist
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS headline VARCHAR(255);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS github_url VARCHAR(500);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(500);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS portfolio_url VARCHAR(500);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS work_preference VARCHAR(50) DEFAULT 'Remote';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS preferred_technologies TEXT[];

-- Add missing columns to education table if they don't exist
ALTER TABLE education ADD COLUMN IF NOT EXISTS start_date VARCHAR(50);
ALTER TABLE education ADD COLUMN IF NOT EXISTS end_date VARCHAR(50);
ALTER TABLE education ADD COLUMN IF NOT EXISTS description TEXT;

-- Add missing columns to experience table if they don't exist
ALTER TABLE experience ADD COLUMN IF NOT EXISTS start_date VARCHAR(50);
ALTER TABLE experience ADD COLUMN IF NOT EXISTS end_date VARCHAR(50);

-- Enable RLS on sub-tables
ALTER TABLE education ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE experience ENABLE ROW LEVEL SECURITY;

-- Add policies for sub-tables if they don't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own education') THEN
    CREATE POLICY "Users access own education" ON education FOR ALL USING (
      profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own user_skills') THEN
    CREATE POLICY "Users access own user_skills" ON user_skills FOR ALL USING (
      profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own projects') THEN
    CREATE POLICY "Users access own projects" ON projects FOR ALL USING (
      profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own experience') THEN
    CREATE POLICY "Users access own experience" ON experience FOR ALL USING (
      profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;
END $$;
