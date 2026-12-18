-- ====================================================================
-- Migration 10: Fix PostgreSQL Table Grants, Sequence Privileges, and RLS Coverage
-- Scope: Exactly the 19 existing application tables
-- ====================================================================

-- 1. Ensure user_id foreign key columns exist on user-owned tables
ALTER TABLE public.saved_jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.applications ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.career_chat_sessions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.skill_gaps ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.learning_roadmaps ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.interview_sessions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. GRANT TABLE PRIVILEGES TO authenticated ROLE (19 APPLICATION TABLES)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.education TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.experience TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.projects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.skills TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_skills TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resumes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.resume_analysis TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.saved_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.applications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.career_chat_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.career_chat_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.skill_gaps TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.learning_roadmaps TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.roadmap_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.interview_questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.career_roles TO authenticated;

-- 3. GRANT MINIMUM REQUIRED PRIVILEGES TO anon ROLE (SELECT ONLY ON PUBLIC DATA)
GRANT SELECT ON TABLE public.jobs TO anon;
GRANT SELECT ON TABLE public.skills TO anon;
GRANT SELECT ON TABLE public.career_roles TO anon;

-- 4. GRANT SEQUENCE PRIVILEGES FOR IDENTITY/SERIAL SEQUENCES
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 5. ENABLE ROW LEVEL SECURITY ON ALL 19 EXISTING TABLES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.education ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.experience ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resume_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_gaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_roles ENABLE ROW LEVEL SECURITY;

-- 6. VERIFY & ENSURE RLS POLICIES FOR ALL TABLES

-- Public Read Catalog Policies
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'jobs' AND policyname = 'Public Jobs Read Policy') THEN
    CREATE POLICY "Public Jobs Read Policy" ON public.jobs FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'skills' AND policyname = 'Public Skills Read Policy') THEN
    CREATE POLICY "Public Skills Read Policy" ON public.skills FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'career_roles' AND policyname = 'Public Roles Read Policy') THEN
    CREATE POLICY "Public Roles Read Policy" ON public.career_roles FOR SELECT USING (true);
  END IF;
END $$;

-- User-Owned Table Policies
DO $$ BEGIN
  -- Skill Gaps
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'skill_gaps' AND policyname = 'Users access own skill_gaps') THEN
    CREATE POLICY "Users access own skill_gaps" ON public.skill_gaps FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    );
  END IF;

  -- Learning Roadmaps
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'learning_roadmaps' AND policyname = 'Users access own learning_roadmaps') THEN
    CREATE POLICY "Users access own learning_roadmaps" ON public.learning_roadmaps FOR ALL USING (
      auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    );
  END IF;

  -- Roadmap Items
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'roadmap_items' AND policyname = 'Users access own roadmap_items') THEN
    CREATE POLICY "Users access own roadmap_items" ON public.roadmap_items FOR ALL USING (
      roadmap_id IN (
        SELECT id FROM public.learning_roadmaps 
        WHERE auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
      )
    );
  END IF;

  -- Career Chat Messages
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'career_chat_messages' AND policyname = 'Users access own career_chat_messages') THEN
    CREATE POLICY "Users access own career_chat_messages" ON public.career_chat_messages FOR ALL USING (
      session_id IN (
        SELECT id FROM public.career_chat_sessions 
        WHERE auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
      )
    );
  END IF;

  -- Saved Jobs
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'saved_jobs' AND policyname = 'Users access own saved_jobs_all') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'saved_jobs' AND policyname LIKE '%own%') THEN
      CREATE POLICY "Users access own saved_jobs_all" ON public.saved_jobs FOR ALL USING (
        auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
      );
    END IF;
  END IF;

  -- Applications
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'applications' AND policyname = 'Users access own applications_all') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'applications' AND policyname LIKE '%own%') THEN
      CREATE POLICY "Users access own applications_all" ON public.applications FOR ALL USING (
        auth.uid() = user_id OR profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
      );
    END IF;
  END IF;
END $$;
