import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Map, Sparkles, CheckSquare, Square, Clock, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';

export default function Roadmap() {
  const [roadmap, setRoadmap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [openWeek, setOpenWeek] = useState(1);

  useEffect(() => {
    fetchRoadmap();
  }, []);

  const fetchRoadmap = async () => {
    setLoading(true);
    try {
      const res = await api.get('/learning-roadmaps');
      if (res.data.success && res.data.roadmap) {
        setRoadmap(res.data.roadmap);
        if (res.data.roadmap.targetRole) {
          setTargetRole(res.data.roadmap.targetRole);
        }
      }
    } catch (err) {
      try {
        const fallbackRes = await api.get('/roadmap');
        if (fallbackRes.data.success) {
          setRoadmap(fallbackRes.data.roadmap);
        }
      } catch (e) {
        console.warn('Failed to load roadmap:', e);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/learning-roadmaps', { targetRole });
      if (res.data.success && res.data.roadmap) {
        setRoadmap(res.data.roadmap);
      }
    } catch (err) {
      try {
        const fallbackRes = await api.post('/roadmap/generate', { targetRole });
        if (fallbackRes.data.success) {
          setRoadmap(fallbackRes.data.roadmap);
        }
      } catch (e) {
        console.warn('Roadmap regeneration error:', e);
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleItem = async (itemId, currentStatus) => {
    const newStatus = !currentStatus;
    if (roadmap && roadmap.weeks) {
      const updatedWeeks = roadmap.weeks.map(week => ({
        ...week,
        items: week.items.map(item => item.id === itemId ? { ...item, isCompleted: newStatus } : item)
      }));
      setRoadmap({ ...roadmap, weeks: updatedWeeks });
    }

    try {
      if (roadmap?.id) {
        await api.put(`/learning-roadmaps/${roadmap.id}/items/${itemId}`, { itemId, isCompleted: newStatus });
      } else {
        await api.put('/roadmap/toggle-item', { itemId, isCompleted: newStatus });
      }
    } catch (err) {
      console.warn('Notice updating roadmap item:', err);
    }
  };

  let totalItems = 0;
  let completedItems = 0;

  if (roadmap?.weeks) {
    roadmap.weeks.forEach(w => {
      w.items.forEach(i => {
        totalItems++;
        if (i.isCompleted) completedItems++;
      });
    });
  }

  const completionPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Map className="w-6 h-6 text-brand-500" /> PERSONALIZED LEARNING ROADMAP
          </h1>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Structured week-by-week curriculum tailored to close skill gaps for {targetRole}.
          </p>
        </div>

        <button
          onClick={handleRegenerate}
          disabled={generating}
          className="btn-primary text-xs flex items-center gap-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'RE-GENERATING...' : 'RE-GENERATE AI ROADMAP'}
        </button>
      </div>

      {/* OVERVIEW BANNER */}
      {roadmap && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-white/10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-500">
                Curriculum Progress
              </span>
              <h2 className="text-lg font-bold uppercase text-slate-900 dark:text-white">{roadmap.title}</h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{roadmap.description}</p>
            </div>

            <div className="flex items-center gap-4 glass-panel px-5 py-3 rounded-xl border border-slate-200 dark:border-white/10">
              <div className="text-center">
                <div className="text-2xl font-black text-brand-500">
                  {completedItems}/{totalItems}
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Items Done</span>
              </div>
              <div className="w-px h-8 bg-slate-200 dark:bg-slate-800" />
              <div className="text-center">
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  {completionPct}%
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Completed</span>
              </div>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden p-0.5">
            <div className="h-full bg-gradient-to-r from-powder-blue to-warm-peach rounded-full transition-all duration-300" style={{ width: `${completionPct}%` }} />
          </div>
        </div>
      )}

      {/* WEEKLY MODULE ACCORDION */}
      {roadmap?.weeks?.map((week) => {
        const isOpen = openWeek === week.weekNumber;
        const weekCompleted = week.items.filter(i => i.isCompleted).length;

        return (
          <div key={week.weekNumber} className="glass-card rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10">
            
            <div
              onClick={() => setOpenWeek(isOpen ? null : week.weekNumber)}
              className="p-5 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-xs text-slate-950 shadow-sm ${
                  weekCompleted === week.items.length
                    ? 'bg-powder-blue text-slate-950'
                    : 'bg-gradient-to-tr from-powder-blue to-warm-peach text-slate-950'
                }`}>
                  W{week.weekNumber}
                </div>
                <div>
                  <h3 className="text-sm font-bold uppercase text-slate-900 dark:text-white">
                    WEEK {week.weekNumber}: {week.topic}
                  </h3>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-3 mt-0.5">
                    <span><Clock className="w-3.5 h-3.5 inline mr-1" /> {week.estimatedHours || 10} Hours</span>
                    <span>• {weekCompleted}/{week.items.length} Modules Completed</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 rounded-md">
                  {week.priority || 'High'} Priority
                </span>
                {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </div>
            </div>

            {isOpen && (
              <div className="p-5 border-t border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300 pb-2">{week.description}</p>

                <div className="space-y-2">
                  {week.items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleToggleItem(item.id, item.isCompleted)}
                      className={`p-4 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                        item.isCompleted
                          ? 'bg-emerald-500/10 border-emerald-500/30'
                          : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-white/10 hover:border-brand-500/40'
                      }`}
                    >
                      <button className="mt-0.5 text-emerald-500">
                        {item.isCompleted ? <CheckSquare className="w-4 h-4 text-emerald-500" /> : <Square className="w-4 h-4 text-slate-400" />}
                      </button>
                      <div className="flex-1">
                        <h4 className={`text-xs font-bold ${item.isCompleted ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {item.title}
                        </h4>
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        );
      })}

    </div>
  );
}
