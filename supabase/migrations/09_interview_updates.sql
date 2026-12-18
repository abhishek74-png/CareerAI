-- 09_interview_updates.sql
ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS difficulty VARCHAR(50) DEFAULT 'Intermediate';

ALTER TABLE interview_questions ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'interview_questions' AND policyname = 'Users access own interview questions'
    ) THEN
        CREATE POLICY "Users access own interview questions" ON interview_questions FOR ALL USING (
            session_id IN (
                SELECT id FROM interview_sessions WHERE profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
            )
        );
    END IF;
END $$;
