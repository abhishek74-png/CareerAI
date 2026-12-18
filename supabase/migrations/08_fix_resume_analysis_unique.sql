-- Migration 08: Ensure UNIQUE constraint on public.resume_analysis(user_id) for PostgREST upsert
-- Fixes error: "there is no unique or exclusion constraint matching the ON CONFLICT specification"

-- 1. Deduplicate any existing resume_analysis rows by user_id, keeping the latest row
DELETE FROM public.resume_analysis a USING public.resume_analysis b
WHERE a.user_id = b.user_id 
  AND a.created_at < b.created_at;

-- 2. Add UNIQUE constraint on user_id if not present
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conrelid = 'public.resume_analysis'::regclass 
        AND conname = 'resume_analysis_user_id_key'
    ) AND NOT EXISTS (
        SELECT 1 FROM pg_index i
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indrelid = 'public.resume_analysis'::regclass
        AND i.indisunique = true
        AND a.attname = 'user_id'
    ) THEN
        ALTER TABLE public.resume_analysis ADD CONSTRAINT resume_analysis_user_id_key UNIQUE (user_id);
    END IF;
END $$;
