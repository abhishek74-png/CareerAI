import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import SkillBadge from '../components/SkillBadge';
import { Award, AlertCircle, CheckCircle2, ArrowRight, Sparkles, Map } from 'lucide-react';

export default function SkillGap() {
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [gapData, setGapData] = useState(null);
  const [loading, setLoading] = useState(true);

  const availableRoles = [
    'Full Stack Developer',
    'Frontend Developer',
    'Backend Developer',
    'MERN Stack Developer',
    'DevOps Engineer',
    'Data Analyst'
  ];

  const fetchSkillGap = async (isInitial = false) => {
    setLoading(true);
    try {
      let res;
      if (isInitial) {
        res = await api.get('/skill-gaps');
      } else {
        res = await api.post('/skill-gaps/analyze', { targetRole });
      }

      if (res.data.success && res.data.skillGap) {
        setGapData(res.data.skillGap);
        if (res.data.skillGap.targetRole && isInitial) {
          setTargetRole(res.data.skillGap.targetRole);
        }
      }
    } catch (err) {
      console.warn('Notice loading skill gap analysis:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSkillGap(true);
  }, []);

  const handleRoleChange = (newRole) => {
    setTargetRole(newRole);
    setLoading(true);
    api.post('/skill-gaps/analyze', { targetRole: newRole })
      .then(res => {
        if (res.data.success && res.data.skillGap) {
          setGapData(res.data.skillGap);
        }
      })
      .catch(err => console.warn('Notice analyzing skill gap:', err))
      .finally(() => setLoading(false));
  };

  return (
    <div className="space-y-6">
      
      {/* Header & Target Role Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-6 h-6 text-warm-peach" /> SKILL GAP ANALYSIS ENGINE
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Compare candidate skill profiles against industry role specifications.
          </p>
        </div>

        {/* Role Selector */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Target Role:</label>
          <select
            value={targetRole}
            onChange={(e) => handleRoleChange(e.target.value)}
            className="input-field max-w-[220px] text-xs font-bold uppercase"
          >
            {availableRoles.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      {/* OVERVIEW SUMMARY CARD */}
      <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-6">
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-warm-peach">
              Gap Evaluation Summary
            </span>
            <h2 className="text-xl font-black uppercase text-slate-900 dark:text-white">
              TARGET POSITION: <span className="text-brand-500">{targetRole}</span>
            </h2>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {gapData?.recommendationSummary || `You match 75% of core requirements for ${targetRole}.`}
            </p>
          </div>

          <div className="flex items-center gap-4 glass-panel p-4 rounded-xl border border-slate-200 dark:border-white/10">
            <div className="text-center">
              <div className="text-3xl font-black text-warm-peach">
                {gapData?.gapPercentage || 25}%
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Skill Gap</span>
            </div>
            <div className="w-px h-8 bg-slate-200 dark:bg-slate-800" />
            <div className="text-center">
              <div className="text-3xl font-black text-powder-blue">
                {100 - (gapData?.gapPercentage || 25)}%
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Role Match</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Match Progress</span>
            <span>{100 - (gapData?.gapPercentage || 25)}% Ready</span>
          </div>
          <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex p-0.5">
            <div className="h-full bg-powder-blue rounded-l-full" style={{ width: `${100 - (gapData?.gapPercentage || 25)}%` }} />
            <div className="h-full bg-warm-peach rounded-r-full" style={{ width: `${gapData?.gapPercentage || 25}%` }} />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end">
          <Link to="/roadmap" className="btn-primary text-xs">
            GENERATE LEARNING ROADMAP ›
          </Link>
        </div>

      </div>

      {/* DETAILED MISSING SKILLS TABLE */}
      <div className="glass-card p-6 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
        <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
          <AlertCircle className="w-4 h-4 text-warm-peach" /> MISSING REQUIRED SKILLS & PRIORITY MATRIX
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40">
                <th className="py-3 px-4 rounded-l-lg">SKILL NAME</th>
                <th className="py-3 px-4">IMPORTANCE</th>
                <th className="py-3 px-4">CURRENT LEVEL</th>
                <th className="py-3 px-4">REQUIRED LEVEL</th>
                <th className="py-3 px-4 rounded-r-lg">PRIORITY</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(gapData?.missingSkills || [
                { skill: "Docker", importance: "High", currentLevel: "None", requiredLevel: "Intermediate", priority: "High" },
                { skill: "AWS Cloud", importance: "High", currentLevel: "Beginner", requiredLevel: "Intermediate", priority: "High" },
                { skill: "TypeScript", importance: "Medium", currentLevel: "Beginner", requiredLevel: "Advanced", priority: "Medium" }
              ]).map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white uppercase">
                    {item.skill}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-medium">
                    {item.importance}
                  </td>
                  <td className="py-3.5 px-4 text-slate-400 font-medium">
                    {item.currentLevel}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                    {item.requiredLevel}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2.5 py-1 font-bold uppercase text-[10px] rounded-md border ${
                      item.priority === 'High' || item.priority === 'Critical'
                        ? 'bg-red-500/10 text-red-600 dark:text-red-300 border-red-500/20'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-300 border-amber-500/20'
                    }`}>
                      {item.priority}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
