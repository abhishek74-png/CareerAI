const express = require('express');
const cors = require('cors');
const path = require('path');
const env = require('./config/env');
const errorHandler = require('./middleware/errorHandler');

// Route imports
const authRoutes = require('./routes/authRoutes');
const resumeRoutes = require('./routes/resumeRoutes');
const jobRoutes = require('./routes/jobRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const roadmapRoutes = require('./routes/roadmapRoutes');
const coachRoutes = require('./routes/coachRoutes');
const interviewRoutes = require('./routes/interviewRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const recruitmentRoutes = require('./routes/recruitmentRoutes');

const app = express();

// Enable CORS & Body Parsing
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173'
];
if (env.CLIENT_URL) {
  env.CLIENT_URL.split(',').forEach(u => {
    const trimmed = u.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) allowedOrigins.push(trimmed);
  });
}

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || env.NODE_ENV === 'development') {
      return callback(null, true);
    }
    return callback(new Error('CORS policy rejection: Origin not allowed.'));
  },
  credentials: true,
  allowedHeaders: ['Authorization', 'Content-Type', 'apikey', 'x-client-info'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static uploads route
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/resumes', resumeRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/skill-gaps', recommendationRoutes);
app.use('/api/roadmap', roadmapRoutes);
app.use('/api/learning-roadmaps', roadmapRoutes);
app.use('/api/career-coach', coachRoutes);
app.use('/api/career-chat', coachRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/recruitment', recruitmentRoutes);
app.use('/api/admin', adminRoutes);

const testRoutes = require('./routes/testRoutes');

// Healthcheck Route
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    system: 'CareerAI REST API Engine',
    aiProvider: env.AI_PROVIDER,
    timestamp: new Date().toISOString()
  });
});

app.use('/api/health', testRoutes);

// Centralized Error Handling Middleware
app.use(errorHandler);

// Start Express Server
const PORT = env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`🚀 CareerAI Server running on port ${PORT} [Mode: ${env.NODE_ENV}, AI Provider: ${env.AI_PROVIDER}]`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the existing process listening on port ${PORT} before running npm start.`);
    process.exit(1);
  }
  throw err;
});

module.exports = app;
