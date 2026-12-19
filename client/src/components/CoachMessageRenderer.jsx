import React from 'react';
import { ExternalLink, CheckCircle2, AlertTriangle, ArrowRight, BookOpen, Target, Layers, Sparkles } from 'lucide-react';

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text) {
  if (typeof text !== 'string' || !text) return null;

  const nodes = [];
  const tokenRegex = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[2] && match[3]) {
      const href = match[3];
      if (isSafeHttpUrl(href)) {
        nodes.push(
          <a
            key={`link-${key++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-powder-blue hover:underline font-semibold break-all"
          >
            <span>{match[2]}</span>
            <ExternalLink className="w-3 h-3 shrink-0" />
          </a>
        );
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4]) {
      nodes.push(
        <code
          key={`code-${key++}`}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-powder-blue font-mono text-[11px]"
        >
          {match[4]}
        </code>
      );
    } else if (match[5]) {
      nodes.push(
        <strong key={`bold-${key++}`} className="font-bold text-slate-900 dark:text-white">
          {match[5]}
        </strong>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableCells(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function renderMarkdownBlocks(markdown) {
  if (typeof markdown !== 'string' || !markdown.trim()) return null;

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <div key={`pre-${blockKey++}`} className="my-2 rounded-xl overflow-hidden border border-slate-300 dark:border-white/10 bg-slate-900 text-slate-100">
          {lang && (
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-powder-blue bg-slate-950/60 border-b border-white/10">
              {lang}
            </div>
          )}
          <pre className="p-3 overflow-x-auto text-[11px] leading-relaxed font-mono">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(trimmed);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div key={`tbl-${blockKey++}`} className="my-2.5 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-soft-lavender/70 dark:bg-slate-800/90 text-slate-900 dark:text-white">
                {headers.map((header, idx) => (
                  <th key={idx} className="px-3 py-2 font-bold border-b border-slate-200 dark:border-white/10">
                    {renderInlineMarkdown(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/10 bg-white/60 dark:bg-slate-900/40">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-soft-lavender/30 dark:hover:bg-white/5">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-200 align-top">
                      {renderInlineMarkdown(row[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const sizeClass =
        level <= 2
          ? 'text-xs font-extrabold text-slate-900 dark:text-white mt-3 mb-1'
          : 'text-[11px] font-extrabold uppercase tracking-wider text-powder-blue mt-2.5 mb-1';
      blocks.push(
        <h4 key={`h-${blockKey++}`} className={sizeClass}>
          {renderInlineMarkdown(headingText)}
        </h4>
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="my-1.5 space-y-1 pl-4 list-disc marker:text-powder-blue">
          {items.map((item, idx) => (
            <li key={idx} className="text-slate-700 dark:text-slate-200">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${blockKey++}`} className="my-1.5 space-y-1 pl-4 list-decimal marker:font-bold marker:text-powder-blue">
          {items.map((item, idx) => (
            <li key={idx} className="text-slate-700 dark:text-slate-200">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+[.)]\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${blockKey++}`} className="my-1.5 text-slate-700 dark:text-slate-200 leading-relaxed">
        {renderInlineMarkdown(paraLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-1">{blocks}</div>;
}

function getPriorityStyle(priority) {
  const normalized = String(priority || '').toLowerCase();
  if (normalized.includes('high') || normalized.includes('critical')) {
    return 'bg-warm-peach/25 text-amber-900 dark:text-warm-peach border-warm-peach/40';
  }
  if (normalized.includes('medium')) {
    return 'bg-powder-blue/20 text-slate-900 dark:text-powder-blue border-powder-blue/40';
  }
  return 'bg-soft-lavender text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-white/10';
}

function formatListEntry(item) {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object') {
    const title = item.title || item.step || item.name || '';
    const detail = item.detail || item.description || item.reason || '';
    if (title && detail) return `**${title}:** ${detail}`;
    return title || detail || JSON.stringify(item);
  }
  return String(item || '');
}

export default function CoachMessageRenderer({ message, metadata }) {
  const structured = metadata?.structured;
  const hasStructuredContent =
    structured &&
    typeof structured === 'object' &&
    Boolean(
      structured.directAnswer ||
        structured.profileAssessment ||
        (Array.isArray(structured.recommendations) && structured.recommendations.length > 0) ||
        (Array.isArray(structured.actionPlan) && structured.actionPlan.length > 0) ||
        (Array.isArray(structured.skillsToImprove) && structured.skillsToImprove.length > 0) ||
        (Array.isArray(structured.learningResources) && structured.learningResources.length > 0) ||
        (Array.isArray(structured.nextSteps) ? structured.nextSteps.length > 0 : Boolean(structured.nextSteps))
    );

  if (!hasStructuredContent) {
    return renderMarkdownBlocks(message);
  }

  const assessment = structured.profileAssessment || {};
  const strengths = Array.isArray(assessment.strengths) ? assessment.strengths : [];
  const gaps = Array.isArray(assessment.gapsOrMissing) ? assessment.gapsOrMissing : [];
  const recommendations = Array.isArray(structured.recommendations) ? structured.recommendations : [];
  const actionPlan = Array.isArray(structured.actionPlan) ? structured.actionPlan : [];
  const skillsToImprove = Array.isArray(structured.skillsToImprove) ? structured.skillsToImprove : [];
  const learningResources = Array.isArray(structured.learningResources) ? structured.learningResources : [];
  const nextStepsList = Array.isArray(structured.nextSteps)
    ? structured.nextSteps.filter(Boolean)
    : typeof structured.nextSteps === 'string' && structured.nextSteps.trim()
      ? [structured.nextSteps.trim()]
      : [];
  const comparisonTable =
    structured.comparisonTable &&
    Array.isArray(structured.comparisonTable.headers) &&
    structured.comparisonTable.headers.length > 0 &&
    Array.isArray(structured.comparisonTable.rows) &&
    structured.comparisonTable.rows.length > 0
      ? structured.comparisonTable
      : null;

  return (
    <div className="space-y-3.5 text-xs leading-relaxed">
      {/* A. Direct Answer */}
      {structured.directAnswer && (
        <section className="rounded-xl bg-white/75 dark:bg-slate-900/60 border border-powder-blue/30 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-powder-blue mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>A. Direct Answer</span>
          </div>
          <div className="text-slate-800 dark:text-slate-100">{renderMarkdownBlocks(structured.directAnswer)}</div>
        </section>
      )}

      {/* B. Current Profile Assessment */}
      {(assessment.summaryNote || strengths.length > 0 || gaps.length > 0) && (
        <section className="rounded-xl bg-soft-lavender/45 dark:bg-slate-800/60 border border-slate-200 dark:border-white/10 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-powder-blue">
            <Target className="w-3.5 h-3.5" />
            <span>B. Current Profile Assessment</span>
          </div>
          {assessment.summaryNote && (
            <div className="text-slate-700 dark:text-slate-200">{renderInlineMarkdown(assessment.summaryNote)}</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-white/70 dark:bg-slate-900/50 border border-emerald-500/20 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1.5">
                <CheckCircle2 className="w-3 h-3" />
                <span>Verified Strengths</span>
              </div>
              {strengths.length > 0 ? (
                <ul className="space-y-1 pl-3.5 list-disc marker:text-emerald-500">
                  {strengths.map((item, idx) => (
                    <li key={idx} className="text-[11px] text-slate-700 dark:text-slate-200">
                      {renderInlineMarkdown(formatListEntry(item))}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">No verified resume or skill strengths recorded yet.</p>
              )}
            </div>

            <div className="rounded-lg bg-white/70 dark:bg-slate-900/50 border border-warm-peach/30 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-warm-peach mb-1.5">
                <AlertTriangle className="w-3 h-3" />
                <span>Gaps & Missing Profile Info</span>
              </div>
              {gaps.length > 0 ? (
                <ul className="space-y-1 pl-3.5 list-disc marker:text-warm-peach">
                  {gaps.map((item, idx) => (
                    <li key={idx} className="text-[11px] text-slate-700 dark:text-slate-200">
                      {renderInlineMarkdown(formatListEntry(item))}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">No critical gaps detected for this query.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* C. Recommendations */}
      {recommendations.length > 0 && (
        <section className="space-y-1.5">
          <h4 className="text-[10px] font-black uppercase tracking-wider text-powder-blue">
            C. Recommendations
          </h4>
          <ul className="space-y-1.5 pl-4 list-disc marker:text-powder-blue">
            {recommendations.map((rec, idx) => (
              <li key={idx} className="text-slate-700 dark:text-slate-200">
                {renderInlineMarkdown(formatListEntry(rec))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* D. Step-by-Step Action Plan */}
      {actionPlan.length > 0 && (
        <section className="space-y-1.5">
          <h4 className="text-[10px] font-black uppercase tracking-wider text-powder-blue">
            D. Step-by-Step Action Plan
          </h4>
          <ol className="space-y-1.5">
            {actionPlan.map((step, idx) => (
              <li key={idx} className="flex items-start gap-2 rounded-lg bg-white/55 dark:bg-slate-900/40 border border-slate-200/80 dark:border-white/10 px-2.5 py-2">
                <span className="w-5 h-5 rounded-md bg-powder-blue/20 text-slate-900 dark:text-powder-blue font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-slate-700 dark:text-slate-200">{renderInlineMarkdown(formatListEntry(step))}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* E. Skills to Improve */}
      {skillsToImprove.length > 0 && (
        <section className="space-y-1.5">
          <h4 className="text-[10px] font-black uppercase tracking-wider text-powder-blue">
            E. Skills to Improve
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-soft-lavender/70 dark:bg-slate-800 text-slate-900 dark:text-white">
                  <th className="px-3 py-2 font-bold border-b border-slate-200 dark:border-white/10">Skill</th>
                  <th className="px-3 py-2 font-bold border-b border-slate-200 dark:border-white/10">Priority</th>
                  <th className="px-3 py-2 font-bold border-b border-slate-200 dark:border-white/10">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10 bg-white/60 dark:bg-slate-900/40">
                {skillsToImprove.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {item.skill || 'Skill'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${getPriorityStyle(item.priority)}`}>
                        {item.priority || 'Medium'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-200">
                      {renderInlineMarkdown(item.reason || '')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Optional Comparison Table */}
      {comparisonTable && (
        <section className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-powder-blue">
            <Layers className="w-3.5 h-3.5" />
            <span>{comparisonTable.title || 'Comparison Overview'}</span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-soft-lavender/70 dark:bg-slate-800 text-slate-900 dark:text-white">
                  {comparisonTable.headers.map((header, idx) => (
                    <th key={idx} className="px-3 py-2 font-bold border-b border-slate-200 dark:border-white/10">
                      {renderInlineMarkdown(String(header))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/10 bg-white/60 dark:bg-slate-900/40">
                {comparisonTable.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {comparisonTable.headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-200 align-top">
                        {renderInlineMarkdown(String((Array.isArray(row) ? row[cIdx] : '') ?? ''))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* F. Learning Resources */}
      {learningResources.length > 0 && (
        <section className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-powder-blue">
            <BookOpen className="w-3.5 h-3.5" />
            <span>F. Learning Resources</span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {learningResources.map((res, idx) => {
              const hasValidUrl = isSafeHttpUrl(res.url);
              return (
                <div key={idx} className="rounded-lg bg-white/65 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 p-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-white">{res.title || 'Resource'}</span>
                      {res.type && (
                        <span className="px-1.5 py-0.5 rounded bg-soft-lavender dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                          {res.type}
                        </span>
                      )}
                    </div>
                    {res.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                        {renderInlineMarkdown(res.description)}
                      </p>
                    )}
                  </div>
                  {hasValidUrl && (
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-powder-blue/20 hover:bg-powder-blue/30 text-slate-900 dark:text-powder-blue font-bold text-[10px] shrink-0 transition"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* G. Next Steps */}
      {nextStepsList.length > 0 && (
        <section className="rounded-xl bg-gradient-to-r from-powder-blue/15 via-soft-lavender/40 to-warm-peach/20 border border-powder-blue/30 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-900 dark:text-warm-peach mb-1.5">
            <ArrowRight className="w-3.5 h-3.5" />
            <span>G. Next Steps</span>
          </div>
          {nextStepsList.length === 1 ? (
            <div className="text-slate-800 dark:text-slate-100 font-medium">
              {renderMarkdownBlocks(formatListEntry(nextStepsList[0]))}
            </div>
          ) : (
            <ul className="space-y-1 pl-4 list-disc marker:text-powder-blue text-slate-800 dark:text-slate-100 font-medium">
              {nextStepsList.map((step, idx) => (
                <li key={idx}>{renderInlineMarkdown(formatListEntry(step))}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
