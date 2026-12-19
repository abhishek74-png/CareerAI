import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

// Layouts
import MainLayout from './layouts/MainLayout';
import DashboardLayout from './layouts/DashboardLayout';

// Pages
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import AdminLogin from './pages/AdminLogin';
import AdminRegister from './pages/AdminRegister';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import ResumeAnalyzer from './pages/ResumeAnalyzer';
import JobDiscovery from './pages/JobDiscovery';
import CareerMatch from './pages/CareerMatch';
import SkillGap from './pages/SkillGap';
import Roadmap from './pages/Roadmap';
import CareerCoach from './pages/CareerCoach';
import InterviewPrep from './pages/InterviewPrep';
import MockInterviewRoom from './pages/MockInterviewRoom';
import Applications from './pages/Applications';
import Profile from './pages/Profile';
import AdminDashboard from './pages/AdminDashboard';

// Candidate Only Route Guard (prevents admins from mixing into candidate tools)
function CandidateRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-brand/20 border-t-brand rounded-full animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-brand/80">Authenticating...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/candidate/login" replace />;
  }

  if (user.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
}

// Admin Only Route Guard
function AdminRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-brand/20 border-t-brand rounded-full animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-brand/80">Verifying Access...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  if (user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

// Public Only Route Guard (for /login, /admin/login, and /register)
function PublicOnlyRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-brand/20 border-t-brand rounded-full animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-brand/80">Checking Session...</span>
      </div>
    );
  }

  if (user) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  return <Outlet />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>

            {/* Public Layout Routes */}
            <Route element={<MainLayout />}>
              <Route path="/" element={<LandingPage />} />
              
              {/* Auth Routes (Separate Candidate & Admin Authentication Experiences) */}
              <Route element={<PublicOnlyRoute />}>
                <Route path="/candidate/login" element={<Login />} />
                <Route path="/candidate/register" element={<Register />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/admin/register" element={<AdminRegister />} />
                <Route path="/login" element={<Navigate to="/candidate/login" replace />} />
                <Route path="/register" element={<Navigate to="/candidate/register" replace />} />
              </Route>

              {/* Password Recovery Callback Route */}
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Candidate Onboarding guarded */}
              <Route element={<CandidateRoute />}>
                <Route path="/onboarding" element={<Onboarding />} />
              </Route>
            </Route>

            {/* Candidate Dashboard Protected Workspace Routes */}
            <Route element={<CandidateRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/resume" element={<ResumeAnalyzer />} />
                <Route path="/jobs" element={<JobDiscovery />} />
                <Route path="/career-match" element={<CareerMatch />} />
                <Route path="/skill-gap" element={<SkillGap />} />
                <Route path="/roadmap" element={<Roadmap />} />
                <Route path="/career-coach" element={<CareerCoach />} />
                <Route path="/interview" element={<InterviewPrep />} />
                <Route path="/interview/:id" element={<MockInterviewRoom />} />
                <Route path="/applications" element={<Applications />} />
                <Route path="/profile" element={<Profile />} />
              </Route>
            </Route>

            {/* Separate Admin Console Protected Routes */}
            <Route element={<AdminRoute />}>
              <Route element={<DashboardLayout />}>
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/admin/analytics" element={<AdminDashboard defaultTab="analytics" />} />
                <Route path="/admin/applications" element={<AdminDashboard defaultTab="applications" />} />
                <Route path="/admin/interviews" element={<AdminDashboard defaultTab="interviews" />} />
                <Route path="/admin/candidates" element={<AdminDashboard defaultTab="users" />} />
                <Route path="/admin/jobs" element={<AdminDashboard defaultTab="jobs" />} />
                <Route path="/admin/taxonomy" element={<AdminDashboard defaultTab="taxonomy" />} />
                <Route path="/admin/content" element={<AdminDashboard defaultTab="content" />} />
              </Route>
            </Route>

            {/* Catch All Redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}
