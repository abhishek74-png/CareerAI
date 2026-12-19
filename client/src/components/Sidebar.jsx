import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  FileText,
  Briefcase,
  Target,
  Award,
  Map,
  MessageSquare,
  Video,
  BookmarkCheck,
  User,
  ShieldAlert,
  Sparkles,
  Users,
  Tags,
  Layers,
  Calendar
} from 'lucide-react';

export default function Sidebar() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdmin = user?.role === 'admin';

  const candidateNavItems = [
    { label: 'OVERVIEW', path: '/dashboard', icon: LayoutDashboard },
    { label: 'RESUME ANALYZER', path: '/resume', icon: FileText },
    { label: 'JOB DISCOVERY', path: '/jobs', icon: Briefcase },
    { label: 'CAREER MATCH', path: '/career-match', icon: Target },
    { label: 'SKILL GAP ANALYSIS', path: '/skill-gap', icon: Award },
    { label: 'LEARNING ROADMAP', path: '/roadmap', icon: Map },
    { label: 'AI CAREER COACH', path: '/career-coach', icon: MessageSquare },
    { label: 'AI INTERVIEW PREP', path: '/interview', icon: Video },
    { label: 'JOB TRACKER', path: '/applications', icon: BookmarkCheck },
    { label: 'MY PROFILE', path: '/profile', icon: User }
  ];

  const adminNavItems = [
    { label: 'PLATFORM OVERVIEW', path: '/admin/analytics', aliases: ['/admin'], icon: ShieldAlert },
    { label: 'JOB LISTINGS', path: '/admin/jobs', icon: Briefcase },
    { label: 'APPLICATIONS', path: '/admin/applications', icon: BookmarkCheck },
    { label: 'INTERVIEWS', path: '/admin/interviews', icon: Calendar },
    { label: 'CANDIDATE ACCOUNTS', path: '/admin/candidates', icon: Users },
    { label: 'CATEGORIES & LOCATIONS', path: '/admin/taxonomy', icon: Tags },
    { label: 'PLATFORM CONTENT', path: '/admin/content', icon: Layers }
  ];

  const navItems = isAdmin ? adminNavItems : candidateNavItems;

  return (
    <aside className="w-64 hidden lg:flex flex-col border-r border-powder-blue/15 bg-[#090d16]/80 backdrop-blur-xl min-h-[calc(100vh-4rem)] p-4">

      {/* Account Plate */}
      <div className="p-3.5 mb-6 bg-[#141c2e]/80 border border-powder-blue/20 rounded-xl flex items-center gap-3 shadow-lg shadow-black/40">
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center text-slate-950 font-bold text-sm shadow-md ${
            isAdmin
              ? 'bg-gradient-to-br from-warm-peach to-amber-300 shadow-warm-peach/20'
              : 'bg-gradient-to-br from-powder-blue to-warm-peach shadow-powder-blue/20'
          }`}
        >
          {user?.full_name?.charAt(0) || (isAdmin ? 'A' : 'C')}
        </div>
        <div className="overflow-hidden">
          <h4 className="text-xs font-bold text-white uppercase truncate">
            {user?.full_name || (isAdmin ? 'Administrator' : 'Candidate')}
          </h4>
          <p className={`text-[11px] font-medium truncate ${isAdmin ? 'text-warm-peach' : 'text-powder-blue/80'}`}>
            {isAdmin ? 'Platform Administrator' : (user?.experience_level || 'Candidate Account')}
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="space-y-1 flex-1">
        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          {isAdmin ? 'Admin Console' : 'Candidate Workspace'}
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const aliasMatch = Array.isArray(item.aliases) && item.aliases.includes(location.pathname);
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg transition-all ${
                  isActive || aliasMatch
                    ? 'bg-powder-blue/15 text-powder-blue border-l-2 border-powder-blue font-bold shadow-sm shadow-powder-blue/10'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      {/* Role Footer Status Card */}
      {isAdmin ? (
        <div className="p-4 mt-6 rounded-xl bg-gradient-to-br from-[#0b101d] to-[#060913] text-white border border-warm-peach/25 space-y-2 shadow-xl">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-warm-peach">
            <ShieldAlert className="w-3.5 h-3.5" /> Admin Governance
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Verified RBAC session active. Manage listings, candidates, taxonomy, and curated tracks.
          </p>
        </div>
      ) : (
        <div className="p-4 mt-6 rounded-xl bg-gradient-to-br from-[#0b101d] to-[#060913] text-white border border-powder-blue/25 space-y-3 shadow-xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-powder-blue/15 rounded-full filter blur-xl group-hover:bg-warm-peach/20 transition-all pointer-events-none" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-powder-blue">
            <Sparkles className="w-3.5 h-3.5 text-powder-blue" /> Career Readiness
          </div>
          <p className="text-xs text-slate-300">
            Current Score: <strong className="text-warm-peach font-bold text-sm">{user?.resume_score ?? 0}%</strong>
          </p>
          <NavLink
            to="/resume"
            className="glow-brand-button text-[11px] py-2 px-3 w-full text-center block uppercase tracking-wider font-semibold rounded-lg"
          >
            ANALYZE RESUME ›
          </NavLink>
        </div>
      )}

    </aside>
  );
}

