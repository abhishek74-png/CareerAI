import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Briefcase,
  DollarSign,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Sparkles,
  Calendar,
  Clock
} from 'lucide-react';
import SkillBadge from './SkillBadge';
import ThreeDTiltCard from './ThreeDTiltCard';

function formatSalary(job) {
  if (job.salary_range) return job.salary_range;
  if (job.salary_min || job.salary_max) {
    const currency = job.salary_currency || '$';
    if (job.salary_min && job.salary_max) {
      return `${currency}${Number(job.salary_min).toLocaleString()} - ${currency}${Number(job.salary_max).toLocaleString()}`;
    }
    return `${currency}${Number(job.salary_min || job.salary_max).toLocaleString()}`;
  }
  return null;
}

export default function JobCard({ job, onSave, onUnsave, onViewDetails, onApply }) {
  const [saved, setSaved] = useState(Boolean(job.isSaved));

  useEffect(() => {
    setSaved(Boolean(job.isSaved));
  }, [job.isSaved]);

  const handleSaveToggle = (e) => {
    e.stopPropagation();
    if (saved) {
      setSaved(false);
      if (onUnsave) onUnsave(job.id);
    } else {
      setSaved(true);
      if (onSave) onSave(job.id);
    }
  };

  const hasMatchScore = typeof job.matchPercentage === 'number' && Number.isFinite(job.matchPercentage);
  const matchPercent = hasMatchScore ? job.matchPercentage : null;
  const matchColor =
    matchPercent >= 85
      ? 'from-powder-blue to-brand-600'
      : matchPercent >= 70
        ? 'from-powder-blue to-warm-peach text-slate-950'
        : 'from-warm-peach to-amber-500 text-slate-950';

  const companyName = job.company || job.company_name;
  const workMode = job.work_mode || job.remote;
  const employmentType = job.employment_type || job.job_type;
  const experience = job.experience_required || job.experience_level;
  const salaryDisplay = formatSalary(job);
  const postedRaw = job.posted_at || job.created_at;
  const postedDate = postedRaw ? new Date(postedRaw).toLocaleDateString() : null;
  const deadlineRaw = job.expires_at;
  const deadlineDate = deadlineRaw && !Number.isNaN(new Date(deadlineRaw).getTime())
    ? new Date(deadlineRaw).toLocaleDateString()
    : null;
  const lastUpdatedRaw = job.last_synced_at || job.updated_at;
  const lastUpdatedDate = lastUpdatedRaw ? new Date(lastUpdatedRaw).toLocaleDateString() : null;
  const sourceLabel = job.source || 'CareerAI Direct';
  const isImported = Boolean(job.isImported || job.is_imported || (sourceLabel !== 'CareerAI Direct' && sourceLabel !== 'Manual'));
  const hasExternalUrl = /^https?:\/\//i.test(String(job.application_url || '').trim());

  const matchedSkills = Array.isArray(job.matchedSkills) ? job.matchedSkills : [];
  const missingSkills = Array.isArray(job.missingSkills) ? job.missingSkills : [];
  const requiredSkills = Array.isArray(job.required_skills) ? job.required_skills : [];

  return (
    <ThreeDTiltCard depth={12}>
      <div className="glass-card rounded-2xl p-5 space-y-4 flex flex-col justify-between hover:border-powder-blue/40 transition-all duration-300 group h-full relative overflow-hidden">

        <div>
          {/* Top Header */}
          <div className="flex items-start justify-between gap-4 mb-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-slate-900/80 border border-powder-blue/20 flex items-center justify-center p-1.5 overflow-hidden flex-shrink-0 shadow-sm">
                <img
                  src={job.company_logo || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=60'}
                  alt={companyName || job.title}
                  className="w-full h-full object-cover rounded-lg"
                  onError={(e) => {
                    e.target.src = 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100&auto=format&fit=crop&q=60';
                  }}
                />
              </div>
              <div>
                <h3 className="text-base font-bold text-white group-hover:text-powder-blue transition-colors line-clamp-1">
                  {job.title}
                </h3>
                {companyName && (
                  <p className="text-xs font-semibold text-powder-blue/80 uppercase tracking-wider">
                    {companyName}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={handleSaveToggle}
              className={`p-2 rounded-lg transition-all border ${
                saved
                  ? 'text-warm-peach bg-warm-peach/15 border-warm-peach/30'
                  : 'text-slate-400 hover:text-white border-slate-800 bg-slate-900/60'
              }`}
              title={saved ? 'Unsave job' : 'Save job'}
            >
              <Bookmark className={`w-4 h-4 ${saved ? 'fill-current text-warm-peach' : ''}`} />
            </button>
          </div>

          {/* Match Badge / Experience Row */}
          {(hasMatchScore || experience || employmentType) && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {hasMatchScore ? (
                  <div className={`px-3 py-1 bg-gradient-to-r ${matchColor} text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 rounded-full shadow-sm`}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{matchPercent}% AI Match</span>
                  </div>
                ) : employmentType ? (
                  <span className="px-2.5 py-1 bg-powder-blue/10 border border-powder-blue/25 text-powder-blue text-[11px] font-bold uppercase tracking-wider rounded-full flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {employmentType}
                  </span>
                ) : null}

                <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border ${
                  isImported
                    ? 'bg-slate-800/80 border-slate-700 text-slate-300'
                    : 'bg-powder-blue/15 border-powder-blue/30 text-powder-blue'
                }`}>
                  {sourceLabel}
                </span>

                {job.isIndia && (
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
                    {job.isRemoteIndia ? 'Remote India' : (job.city || 'India')}
                  </span>
                )}
              </div>

              {experience && (
                <span className="text-xs font-medium text-slate-400">
                  {experience}
                </span>
              )}
            </div>
          )}

          {/* Metadata Chips */}
          <div className="flex flex-wrap items-center gap-y-1.5 gap-x-3 text-xs text-slate-300 mb-4">
            {job.location && (
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" /> {job.location}
              </span>
            )}
            {workMode && (
              <span className="flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" /> {workMode}
              </span>
            )}
            {hasMatchScore && employmentType && (
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> {employmentType}
              </span>
            )}
            {salaryDisplay && (
              <span className="flex items-center gap-1 font-bold text-powder-blue">
                <DollarSign className="w-3.5 h-3.5 text-powder-blue" /> {salaryDisplay}
              </span>
            )}
            {postedDate && (
              <span className="flex items-center gap-1 text-slate-400" title={lastUpdatedDate ? `Last synced: ${lastUpdatedDate}` : undefined}>
                <Calendar className="w-3.5 h-3.5 text-slate-400" /> Posted {postedDate}
              </span>
            )}
            {deadlineDate && (
              <span className="flex items-center gap-1 text-warm-peach" title="Application deadline">
                <Clock className="w-3.5 h-3.5 text-warm-peach" /> Apply by {deadlineDate}
              </span>
            )}
            {job.education_required && (
              <span className="text-[11px] text-slate-400">
                • {job.education_required}
              </span>
            )}
          </div>

          {job.description && !hasMatchScore && (
            <p className="text-xs text-slate-400 line-clamp-2 mb-3 leading-relaxed">
              {job.description}
            </p>
          )}

          {/* Skills Section: Matched/Missing when analyzed, otherwise Required Skills */}
          {hasMatchScore ? (
            <>
              {matchedSkills.length > 0 && (
                <div className="space-y-2 mb-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-powder-blue flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Matched Skills:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {matchedSkills.map((skill, idx) => (
                      <SkillBadge key={idx} skill={skill} variant="matched" />
                    ))}
                  </div>
                </div>
              )}

              {missingSkills.length > 0 && (
                <div className="space-y-1.5 mb-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-warm-peach flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> Skill Gap:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {missingSkills.slice(0, 3).map((skill, idx) => (
                      <SkillBadge key={idx} skill={skill} variant="missing" />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : requiredSkills.length > 0 ? (
            <div className="space-y-2 mb-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-powder-blue flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Required Skills:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {requiredSkills.slice(0, 5).map((skill, idx) => (
                  <SkillBadge key={idx} skill={skill} variant="brand" />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-powder-blue/15 flex items-center justify-between gap-3">
          <button
            onClick={() => onViewDetails && onViewDetails(job)}
            className="text-xs font-bold text-slate-300 hover:text-powder-blue uppercase tracking-wider transition-colors"
          >
            VIEW DETAILS ›
          </button>
          {isImported && hasExternalUrl ? (
            <a
              href={job.application_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (onApply && !job.isApplied) onApply(job);
              }}
              className={`glow-brand-button text-[11px] py-1.5 px-3.5 flex items-center gap-1 font-semibold rounded-lg ${
                job.isApplied ? 'bg-powder-blue/20 border-powder-blue/40 text-powder-blue' : ''
              }`}
            >
              {job.isApplied ? 'APPLIED' : 'APPLY NOW'} <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <button
              type="button"
              disabled={Boolean(job.isApplied)}
              onClick={() => {
                if (onApply && !job.isApplied) onApply(job);
              }}
              className={`glow-brand-button text-[11px] py-1.5 px-3.5 flex items-center gap-1 font-semibold rounded-lg disabled:opacity-75 ${
                job.isApplied ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : ''
              }`}
            >
              {job.isApplied ? 'APPLIED' : 'APPLY NOW'}
            </button>
          )}
        </div>
      </div>
    </ThreeDTiltCard>
  );
}
