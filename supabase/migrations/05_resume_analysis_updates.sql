-- Migration 05: Resume Analysis Table Column Additions & RLS Policies

-- Add missing columns to resume_analysis table
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS skills TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS technical_skills TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS soft_skills TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS education JSONB;
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS experience JSONB;
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS projects JSONB;
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS missing_skills TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS recommended_roles TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS improvement_suggestions TEXT[];
ALTER TABLE resume_analysis ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Enable RLS on resume_analysis table
ALTER TABLE resume_analysis ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own resume analysis table') THEN
    CREATE POLICY "Users access own resume analysis table" ON resume_analysis FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;
END $$;
