import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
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
  ArrowRight
} from 'lucide-react';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isPublicPage = ['/', '/login', '/register'].includes(location.pathname);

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
        <Link to={user ? "/dashboard" : "/"} className="flex items-center gap-2.5 group">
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
              {user.role === 'admin' && (
                <Link
                  to="/admin"
                  className="hidden sm:flex items-center gap-1 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg"
                >
                  <ShieldAlert className="w-3.5 h-3.5" /> Admin
                </Link>
              )}
              <Link
                to="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-powder-blue/25 bg-slate-900/80 text-xs font-semibold text-white hover:border-warm-peach transition-colors"
              >
                <div className="w-5 h-5 rounded-full bg-powder-blue text-slate-950 flex items-center justify-center text-[10px] font-bold">
                  {user.full_name?.charAt(0) || 'U'}
                </div>
                <span className="hidden sm:inline truncate max-w-[100px]">{user.full_name?.split(' ')[0] || 'User'}</span>
              </Link>
              <button
                onClick={() => { logout(); navigate('/login'); }}
                className="p-2 rounded-lg text-slate-400 hover:text-red-400 border border-white/10 transition-colors"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link to="/login" className="hidden sm:inline-block px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors">
                View demo
              </Link>
              <Link to="/register" className="pill-border-button text-xs py-1.5 px-4 rounded-full flex items-center gap-1.5 font-semibold">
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
            <div className="space-y-1 text-xs font-semibold uppercase tracking-wider">
              <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Dashboard</Link>
              <Link to="/jobs" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Jobs</Link>
              <Link to="/resume" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Resume Analyzer</Link>
              <Link to="/career-match" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Career Match</Link>
              <Link to="/skill-gap" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Skill Gap</Link>
              <Link to="/roadmap" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">Learning Roadmap</Link>
              <Link to="/career-coach" onClick={() => setMobileMenuOpen(false)} className="block py-2.5 px-3 rounded-lg text-slate-200 hover:bg-slate-800">AI Coach</Link>
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              <div className="space-y-1 pb-2 border-b border-white/10 text-xs font-semibold">
                <a href="#features" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'features'); }} className="block py-2 px-3 text-slate-300 hover:text-white">Features</a>
                <a href="#how-it-works" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'how-it-works'); }} className="block py-2 px-3 text-slate-300 hover:text-white">How it works</a>
                <a href="#career-signals" onClick={(e) => { setMobileMenuOpen(false); handleNavClick(e, 'career-signals'); }} className="block py-2 px-3 text-slate-300 hover:text-white">Career signals</a>
              </div>
              <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="block py-2 px-3 text-xs font-semibold text-slate-200">View demo</Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="block glow-brand-button text-center w-full rounded-full py-2 text-xs font-semibold">For candidates →</Link>
            </div>
          )}

        </div>
      )}
    </header>
  );
}
