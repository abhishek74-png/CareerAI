-- Migration 04: Supabase Resume Storage Bucket & RLS Policies

-- Add columns to resumes table if not exists
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE resumes ADD COLUMN IF NOT EXISTS uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Create resumes storage bucket if not exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('resumes', 'resumes', false)
ON CONFLICT (id) DO NOTHING;

-- RLS Policy for Database Table 'resumes'
ALTER TABLE resumes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users access own resumes table') THEN
    CREATE POLICY "Users access own resumes table" ON resumes FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
    );
  END IF;
END $$;

-- Storage RLS Policies for Bucket 'resumes'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can upload own resume storage') THEN
    CREATE POLICY "Users can upload own resume storage"
    ON storage.objects FOR INSERT
    WITH CHECK (
      bucket_id = 'resumes' AND
      auth.uid()::text = (storage.foldername(name))[1]
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own resume storage') THEN
    CREATE POLICY "Users can view own resume storage"
    ON storage.objects FOR SELECT
    USING (
      bucket_id = 'resumes' AND
      auth.uid()::text = (storage.foldername(name))[1]
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can update own resume storage') THEN
    CREATE POLICY "Users can update own resume storage"
    ON storage.objects FOR UPDATE
    USING (
      bucket_id = 'resumes' AND
      auth.uid()::text = (storage.foldername(name))[1]
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can delete own resume storage') THEN
    CREATE POLICY "Users can delete own resume storage"
    ON storage.objects FOR DELETE
    USING (
      bucket_id = 'resumes' AND
      auth.uid()::text = (storage.foldername(name))[1]
    );
  END IF;
END $$;
