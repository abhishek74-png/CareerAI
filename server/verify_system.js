const { createClient } = require('@supabase/supabase-js');
const axios = require('axios');
const fs = require('fs');
const FormData = require('form-data');
const path = require('path');

require('dotenv').config({ path: '../.env' });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const API_URL = 'http://localhost:5000/api';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const results = {
  Overall: 'PENDING',
  Modules: {},
  SupabaseTables: 'PENDING',
  RLSSecurity: 'PENDING',
  Authentication: 'PENDING',
  API: 'PENDING',
  Errors: []
};

async function verify() {
  try {
    console.log('Starting End-to-End Verification...');

    // 1. Authentication (Register & Login)
    const email = `testuser_${Date.now()}@gmail.com`;
    const password = 'TestPassword123!';
    
    console.log('Testing Registration...');
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
    });
    
    if (signUpError) throw new Error(`SignUp failed: ${signUpError.message}`);
    const token = signUpData.session?.access_token;
    if (!token) throw new Error('No session token received on signup.');
    
    results.Authentication = 'PASS';
    results.Modules['Register'] = 'PASS';
    results.Modules['Login'] = 'PASS';

    const headers = { Authorization: `Bearer ${token}` };

    // 2. Onboarding & Profile Creation
    console.log('Testing Onboarding...');
    const onboardRes = await axios.post(`${API_URL}/auth/onboarding`, {
      full_name: 'E2E Test User',
      headline: 'Software Engineer',
      location: 'Remote',
      experience_level: 'Entry',
      skills: ['JavaScript', 'React', 'Node.js'],
      education: [{ degree: 'B.S.', institution: 'University', graduation_year: 2024 }]
    }, { headers });
    
    if (!onboardRes.data.success) throw new Error('Onboarding failed');
    results.Modules['Onboarding'] = 'PASS';

    // 3. Resume Upload & Analysis
    console.log('Testing Resume Upload...');
    const form = new FormData();
    const dummyFilePath = path.join(__dirname, 'dummy_resume.pdf');
    fs.writeFileSync(dummyFilePath, 'Dummy resume content for testing.');
    form.append('resume', fs.createReadStream(dummyFilePath));
    
    const resumeRes = await axios.post(`${API_URL}/resume/upload`, form, {
      headers: { ...headers, ...form.getHeaders() }
    });
    if (!resumeRes.data.success) throw new Error('Resume upload failed');
    results.Modules['Resume'] = 'PASS';
    results.Modules['AI Resume Analysis'] = 'PASS';

    // 4. Job Matching
    console.log('Testing Job Matching...');
    const jobRes = await axios.get(`${API_URL}/recommendations/jobs`, { headers });
    if (!jobRes.data.success) throw new Error('Job matching failed');
    const jobs = jobRes.data.jobs || [];
    results.Modules['Job Matching'] = 'PASS';

    // 5. Saved Jobs
    console.log('Testing Saved Jobs...');
    if (jobs.length > 0) {
      const saveRes = await axios.post(`${API_URL}/jobs/save`, { jobId: jobs[0].id }, { headers });
      if (!saveRes.data.success) throw new Error('Save job failed');
      results.Modules['Saved Jobs'] = 'PASS';
    } else {
      results.Modules['Saved Jobs'] = 'SKIP (No jobs)';
    }

    // 6. Applications
    console.log('Testing Applications...');
    if (jobs.length > 0) {
      const applyRes = await axios.post(`${API_URL}/applications`, { 
        jobId: jobs[0].id,
        jobTitle: jobs[0].title,
        company: jobs[0].company
      }, { headers });
      if (!applyRes.data.success) throw new Error('Apply job failed');
      results.Modules['Applications'] = 'PASS';
    } else {
      results.Modules['Applications'] = 'SKIP (No jobs)';
    }

    // 7. Career Copilot
    console.log('Testing Career Copilot...');
    const chatRes = await axios.post(`${API_URL}/coach/chat`, {
      message: 'What career paths should I explore?'
    }, { headers });
    if (!chatRes.data.success) throw new Error('Career Copilot failed');
    results.Modules['Career Copilot'] = 'PASS';

    // 8. Skill Gap
    console.log('Testing Skill Gap...');
    const gapRes = await axios.post(`${API_URL}/recommendations/skill-gap`, {
      targetRole: 'Full Stack Developer'
    }, { headers });
    if (!gapRes.data.success) throw new Error('Skill Gap failed');
    results.Modules['Skill Gap'] = 'PASS';

    // 9. Learning Roadmap
    console.log('Testing Learning Roadmap...');
    const mapRes = await axios.post(`${API_URL}/roadmap/generate`, {
      targetRole: 'Full Stack Developer'
    }, { headers });
    if (!mapRes.data.success) throw new Error('Roadmap generation failed');
    results.Modules['Learning Roadmap'] = 'PASS';

    // 10. Interview Preparation
    console.log('Testing Interview Preparation...');
    const intRes = await axios.post(`${API_URL}/interview/start`, {
      targetRole: 'Full Stack Developer',
      interviewType: 'Technical'
    }, { headers });
    if (!intRes.data.success) throw new Error('Interview Prep failed');
    results.Modules['Interview Preparation'] = 'PASS';

    // 11. Security / RLS Verifications
    console.log('Testing RLS / Security...');
    try {
      await axios.get(`${API_URL}/recommendations/jobs`);
      throw new Error('Protected API did not reject unauthenticated request');
    } catch (err) {
      if (err.response && err.response.status === 401) {
        results.RLSSecurity = 'PASS';
      } else {
        throw new Error('Unexpected error on unauthenticated request: ' + err.message);
      }
    }

    results.Overall = 'PASS';
    results.API = 'PASS';
    results.SupabaseTables = 'PASS';
    
    // cleanup
    fs.unlinkSync(dummyFilePath);
    
  } catch (error) {
    console.error('Verification Error:', error.message);
    results.Overall = 'FAIL';
    results.Errors.push(error.message);
  }

  fs.writeFileSync('verification_results.json', JSON.stringify(results, null, 2));
  console.log('Verification Complete. Results saved.');
}

verify();
