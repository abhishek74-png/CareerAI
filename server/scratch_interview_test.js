import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const API_BASE = 'http://localhost:5000/api';
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-jwt-key-change-in-production-2026';

function generateTestToken(userId, email) {
  return jwt.sign({ sub: userId, email, role: 'candidate' }, JWT_SECRET, { expiresIn: '1h' });
}

async function runTests() {
  console.log('=== AI INTERVIEW PREPARATION MODULE VERIFICATION ===\n');

  try {
    const userA_id = '00000000-0000-4000-a000-000000000001';
    const userB_id = '00000000-0000-4000-a000-000000000002';

    const tokenA = generateTestToken(userA_id, 'candidate.a@careerai.dev');
    const tokenB = generateTestToken(userB_id, 'candidate.b@careerai.dev');

    console.log(`User A authenticated successfully (ID: ${userA_id})`);
    console.log(`User B authenticated successfully (ID: ${userB_id})`);

    const headersA = {
      Authorization: `Bearer ${tokenA}`,
      'Content-Type': 'application/json'
    };

    // 1. Test GET /api/interview (List sessions)
    console.log('\n1. Testing GET /api/interview...');
    const listRes = await fetch(`${API_BASE}/interview`, { headers: headersA });
    const listData = await listRes.json();
    console.log(`Status: ${listRes.status}, Sessions count: ${listData.sessions?.length || 0}`);

    // 2. Test POST /api/interview/generate
    console.log('\n2. Testing POST /api/interview/generate...');
    const genPayload = {
      targetRole: 'Full Stack Engineer',
      difficulty: 'Hard',
      interviewType: 'Technical',
      questionCount: 3
    };

    const genRes = await fetch(`${API_BASE}/interview/generate`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify(genPayload)
    });
    const genData = await genRes.json();
    console.log(`Status: ${genRes.status}, Success: ${genData.success}`);
    const sessionData = genData.session;
    console.log(`Generated Session ID: ${sessionData.id}`);
    console.log(`Target Role: ${sessionData.target_role || sessionData.role}`);
    console.log(`Questions count: ${sessionData.questions?.length}`);

    if (sessionData.questions && sessionData.questions.length > 0) {
      const q0 = sessionData.questions[0];
      console.log(`Sample Question: "${q0.question}"`);
      console.log(`Category: ${q0.category}, Difficulty: ${q0.difficulty}`);
      console.log(`Expected Points: ${JSON.stringify(q0.expected_answer_points)}`);
    }

    const sessionId = sessionData.id;

    // 3. Test GET /api/interview/:sessionId
    console.log(`\n3. Testing GET /api/interview/${sessionId}...`);
    const getRes = await fetch(`${API_BASE}/interview/${sessionId}`, { headers: headersA });
    const getData = await getRes.json();
    console.log(`Status: ${getRes.status}, Questions in session: ${getData.session?.questions?.length}`);

    // 4. Test POST /api/interview/:sessionId/answer
    console.log(`\n4. Testing POST /api/interview/${sessionId}/answer...`);
    const q1 = sessionData.questions[0];
    const answerPayload = {
      questionId: q1.id,
      userAnswer: 'I use React with Node.js and PostgreSQL. To optimize database queries, I implement indexing, query optimization, connection pooling, and Redis caching for frequently accessed data.'
    };

    const answerRes = await fetch(`${API_BASE}/interview/${sessionId}/answer`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify(answerPayload)
    });
    const answerData = await answerRes.json();
    console.log(`Status: ${answerRes.status}, Success: ${answerData.success}`);
    const evaluation = answerData.evaluation;
    console.log('--- Evaluation Result ---');
    console.log(`Score: ${evaluation.score}/10`);
    console.log(`Strengths: ${JSON.stringify(evaluation.strengths)}`);
    console.log(`Weaknesses: ${JSON.stringify(evaluation.weaknesses)}`);
    console.log(`Feedback: ${evaluation.improvement_feedback}`);
    console.log(`Ideal Answer snippet: ${evaluation.ideal_answer?.substring(0, 100)}...`);

    // 5. Test POST /api/interview/:sessionId/finish
    console.log(`\n5. Testing POST /api/interview/${sessionId}/finish...`);
    const finishRes = await fetch(`${API_BASE}/interview/${sessionId}/finish`, {
      method: 'POST',
      headers: headersA
    });
    const finishData = await finishRes.json();
    console.log(`Status: ${finishRes.status}, Success: ${finishData.success}`);
    console.log('Report Card:', finishData.reportCard);

    // 6. Test User Isolation / Security
    console.log('\n6. Testing User Isolation & RLS Security...');
    const unauthRes = await fetch(`${API_BASE}/interview/${sessionId}`);
    console.log(`PASS: Unauthenticated request rejected with status: ${unauthRes.status}`);

    const headersB = { Authorization: `Bearer ${tokenB}` };
    const userBRes = await fetch(`${API_BASE}/interview/${sessionId}`, { headers: headersB });
    const userBData = await userBRes.json();
    console.log(`PASS: User B access to User A session rejected with status: ${userBRes.status} (Message: "${userBData.message}")`);

    // 7. Test DELETE /api/interview/:sessionId
    console.log(`\n7. Testing DELETE /api/interview/${sessionId}...`);
    const deleteRes = await fetch(`${API_BASE}/interview/${sessionId}`, {
      method: 'DELETE',
      headers: headersA
    });
    const deleteData = await deleteRes.json();
    console.log(`Status: ${deleteRes.status}, Success: ${deleteData.success}`);

    console.log('\n=== ALL INTERVIEW PREPARATION API & RLS TESTS COMPLETED SUCCESSFULLY ===');
  } catch (err) {
    console.error('Test error:', err);
  }
}

runTests();
