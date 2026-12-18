-- CareerAI Supabase Row Level Security (RLS) Policies

-- Enable RLS on all sensitive user tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE education ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE experience ENABLE ROW LEVEL SECURITY;
ALTER TABLE resumes ENABLE ROW LEVEL SECURITY;
ALTER TABLE resume_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_gaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE career_chat_sessions ENABLE ROW LEVEL SECURITY;

-- Public tables viewable by all authenticated users
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE career_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills ENABLE ROW LEVEL SECURITY;

-- 1. Jobs & Skills Public Access Policy
CREATE POLICY "Public Jobs Read Policy" ON jobs FOR SELECT USING (true);
CREATE POLICY "Public Roles Read Policy" ON career_roles FOR SELECT USING (true);
CREATE POLICY "Public Skills Read Policy" ON skills FOR SELECT USING (true);

-- Admin CRUD Access for Jobs
CREATE POLICY "Admin Job Manage Policy" ON jobs FOR ALL USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.user_id = auth.uid() AND profiles.role = 'admin'
  )
);

-- 2. Profiles Access Policy (Users manage their own profile)
CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 3. Education Access Policy
CREATE POLICY "Users access own education" ON education FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 4. User Skills Access Policy
CREATE POLICY "Users access own user_skills" ON user_skills FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 5. Projects Access Policy
CREATE POLICY "Users access own projects" ON projects FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 6. Experience Access Policy
CREATE POLICY "Users access own experience" ON experience FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 7. Skills Master Insert Policy for Authenticated Users
CREATE POLICY "Authenticated users can insert skills" ON skills FOR INSERT WITH CHECK (
  auth.role() = 'authenticated'
);

-- 8. Applications Access Policy
CREATE POLICY "Users access own applications" ON applications FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 9. Saved Jobs Access Policy
CREATE POLICY "Users access own saved jobs" ON saved_jobs FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 10. Resume & Analysis Access Policy
CREATE POLICY "Users access own resumes" ON resumes FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);
CREATE POLICY "Users access own resume analysis" ON resume_analysis FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);

-- 11. Interview & Chat Access Policy
CREATE POLICY "Users access own interviews" ON interview_sessions FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);
CREATE POLICY "Users access own chats" ON career_chat_sessions FOR ALL USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
);
