import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../services/api';
import { 
  Sparkles, 
  Sun, 
  Moon, 
  LogOut, 
  Menu, 
  X, 
  Briefcase, 
  Target, 
  Map, 
  MessageSquare, 
  Award,
  BookmarkCheck,
  ShieldAlert,
  ArrowRight,
  Users,
  Tags,
  Layers,
  Bell
} from 'lucide-react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();

  const isPublicPage = ['/', '/login', '/admin/login', '/admin/register', '/candidate/login', '/candidate/register', '/register', '/reset-password'].includes(location.pathname);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!user || isAdmin) {
      setUnreadNotifications(0);
      return;
    }
    let mounted = true;
    api.get('/recruitment/notifications')
      .then((res) => {
        if (mounted && res.data?.success) {
          setUnreadNotifications(res.data.unreadCount || 0);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user, isAdmin, location.pathname]);

  // Dynamic Scroll Effect for Navbar
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavClick = (e, sectionId) => {
    e.preventDefault();
    if (location.pathname === '/') {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate('/');
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 150);
    }
  };


  return (
    <header className={`sticky top-0 z-50 w-full h-16 glass-nav ${scrolled ? 'scrolled' : ''}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between">
        
        {/* Brand Logo matching new theme */}
        <Link to={user ? (isAdmin ? '/admin' : '/dashboard') : '/'} className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-powder-blue to-warm-peach flex items-center justify-center text-slate-950 shadow-lg shadow-powder-blue/25 group-hover:scale-105 transition-transform">
            <Sparkles className="w-4 h-4 text-slate-950" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">
            Career<span className="text-powder-blue font-black">AI</span>
          </span>
        </Link>

        {/* Desktop Links matching theme */}
        {isPublicPage ? (
          <nav className="hidden md:flex items-center gap-8 text-xs font-semibold text-slate-300">
            <a href="#features" onClick={(e) => handleNavClick(e, 'features')} className="hover:text-powder-blue transition-colors">Features</a>
            <a href="#how-it-works" onClick={(e) => handleNavClick(e, 'how-it-works')} className="hover:text-powder-blue transition-colors">How it works</a>
            <a href="#career-signals" onClick={(e) => handleNavClick(e, 'career-signals')} className="hover:text-powder-blue transition-colors">Career signals</a>
          </nav>
        ) : isAdmin ? (
          <div className="hidden lg:flex items-center gap-4 text-xs font-semibold text-slate-300">
            <Link to="/admin/analytics" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/admin' || location.pathname === '/admin/analytics' ? 'text-warm-peach bg-warm-peach/10 border border-warm-peach/25' : 'hover:text-warm-peach'}`}>
              <ShieldAlert className="w-3.5 h-3.5" /> Overview
            </Link>
            <Link to="/admin/candidates" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/admin/candidates' ? 'text-warm-peach bg-warm-peach/10 border border-warm-peach/25' : 'hover:text-warm-peach'}`}>
              <Users className="w-3.5 h-3.5" /> Candidates
            </Link>
            <Link to="/admin/jobs" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/admin/jobs' ? 'text-warm-peach bg-warm-peach/10 border border-warm-peach/25' : 'hover:text-warm-peach'}`}>
              <Briefcase className="w-3.5 h-3.5" /> Jobs
            </Link>
            <Link to="/admin/taxonomy" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/admin/taxonomy' ? 'text-warm-peach bg-warm-peach/10 border border-warm-peach/25' : 'hover:text-warm-peach'}`}>
              <Tags className="w-3.5 h-3.5" /> Categories &amp; Locations
            </Link>
            <Link to="/admin/content" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/admin/content' ? 'text-warm-peach bg-warm-peach/10 border border-warm-peach/25' : 'hover:text-warm-peach'}`}>
              <Layers className="w-3.5 h-3.5" /> Platform Content
            </Link>
          </div>
        ) : (
          <div className="hidden lg:flex items-center gap-5 text-xs font-semibold text-slate-300">
            <Link to="/jobs" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/jobs' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <Briefcase className="w-3.5 h-3.5" /> Jobs
            </Link>
            <Link to="/career-match" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/career-match' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <Target className="w-3.5 h-3.5" /> Roles
            </Link>
            <Link to="/skill-gap" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/skill-gap' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <Award className="w-3.5 h-3.5" /> Skill Gap
            </Link>
            <Link to="/roadmap" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/roadmap' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <Map className="w-3.5 h-3.5" /> Roadmap
            </Link>
            <Link to="/career-coach" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/career-coach' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <MessageSquare className="w-3.5 h-3.5" /> AI Coach
            </Link>
            <Link to="/applications" className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${location.pathname === '/applications' ? 'text-powder-blue bg-powder-blue/10 border border-powder-blue/25' : 'hover:text-powder-blue'}`}>
              <BookmarkCheck className="w-3.5 h-3.5" /> Tracker
            </Link>
          </div>
        )}

        {/* Action Controls matching screenshot */}
        <div className="flex items-center gap-3">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800/80 transition-colors border border-white/10"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-200" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              {isAdmin ? (
                <Link
                  to="/admin"
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-warm-peach bg-warm-peach/10 border border-warm-peach/30 rounded-xl"
                >
                  <ShieldAlert className="w-3.5 h-3.5" /> Admin Console
                </Link>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/applications"
                    title="Recruitment Notifications & Interviews"
                    className="relative p-2 rounded-xl border border-powder-blue/25 bg-slate-900/80 text-slate-300 hover:text-powder-blue transition-colors"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifications > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-warm-peach text-slate-950 text-[10px] font-black flex items-center justify-center">
                        {unreadNotifications > 9 ? '9+' : unreadNotifications}
                      </span>
                    )}
                  </Link>
                  <Link
                    to="/profile"
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-powder-blue/25 bg-slate-900/80 text-xs font-semibold text-white hover:border-warm-peach transition-colors"
                  >
                    <div className="w-5 h-5 rounded-full bg-powder-blue text-slate-950 flex items-center justify-center text-[10px] font-bold">
                      {user.full_name?.charAt(0) || 'U'}
                    </div>
                    <span className="hidden sm:inline truncate max-w-[100px]">{user.full_name?.split(' ')[0] || 'User'}</span>
                  </Link>
                </div>
              )}
              <button
                onClick={() => {
                  const targetLogin = isAdmin ? '/admin/login' : '/login';
                  logout();
                  navigate(targetLogin);
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-red-400 border border-white/10 transition-colors"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link to="/admin/login" className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-warm-peach/90 hover:text-warm-peach transition-colors">
                <ShieldAlert className="w-3.5 h-3.5" /> Admin
              </Link>
              <Link to="/candidate/login" className="hidden sm:inline-block px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors">
                Sign in
              </Link>
              <Link to="/candidate/register" className="pill-border-button text-xs py-1.5 px-4 rounded-full flex items-center gap-1.5 font-semibold">
                For candidates <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg text-white border border-white/10"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-white/10 bg-[#090d16]/95 backdrop-blur-xl px-4 pt-3 pb-6 space-y-2 animate-in slide-in-from-top duration-200">
          {user ? (
            isAdmin ? (
              <div className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                <Link to="/admin/analytics" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Platform Overview</Link>
                <Link to="/admin/candidates" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Candidate Accounts</Link>
                <Link to="/admin/jobs" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Job Listings</Link>
                <Link to="/admin/taxonomy" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Categories &amp; Locations</Link>
                <Link to="/admin/content" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Platform Content</Link>
              </div>
            ) : (
              <div className="space-y-1 text-xs font-semibold uppercase tracking-wider">
                <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Dashboard</Link>
                <Link to="/jobs" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Jobs</Link>
                <Link to="/resume" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Resume Analyzer</Link>
                <Link to="/career-match" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Career Match</Link>
                <Link to="/skill-gap" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Skill Gap</Link>
                <Link to="/roadmap" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Learning Roadmap</Link>
                <Link to="/career-coach" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">AI Coach</Link>
                <Link to="/applications" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Job Tracker</Link>
              </div>
            )
          ) : (
            <div className="space-y-2 pt-2">
              <div className="space-y-1 pb-2 border-b border-white/10 text-xs font-semibold">
                <a href="#features" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'features'); }} className="block py-2 px-3 text-slate-300 hover:text-white">Features</a>
                <a href="#how-it-works" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'how-it-works'); }} className="block py-2 px-3 text-slate-300 hover:text-white">How it works</a>
                <a href="#career-signals" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'career-signals'); }} className="block py-2 px-3 text-slate-300 hover:text-white">Career signals</a>
              </div>
              <Link to="/admin/login" onClick={() => setMobileMenuOpen(false)} className="block py-2 px-3 text-xs font-semibold text-warm-peach">Admin Portal</Link>
              <Link to="/candidate/login" onClick={() => setMobileMenuOpen(false)} className="block py-2 px-3 text-xs font-semibold text-slate-200">Candidate Sign In</Link>
              <Link to="/candidate/register" onClick={() => setMobileMenuOpen(false)} className="block glow-brand-button text-center w-full rounded-full py-2 text-xs font-semibold">For candidates →</Link>
            </div>
          )}

        </div>
      )}
    </header>
  );
}
