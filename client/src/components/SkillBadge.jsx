import React from 'react';

export default function SkillBadge({ skill, variant = 'default', size = 'sm' }) {
  let styles = 'bg-slate-900/60 text-slate-300 border-powder-blue/20';

  if (variant === 'matched') {
    styles = 'bg-powder-blue/15 text-powder-blue border-powder-blue/30';
  } else if (variant === 'missing') {
    styles = 'bg-warm-peach/15 text-warm-peach border-warm-peach/30';
  } else if (variant === 'brand') {
    styles = 'bg-powder-blue/20 text-powder-blue border-powder-blue/40 shadow-sm shadow-powder-blue/15';
  } else if (variant === 'accent') {
    styles = 'bg-warm-peach/20 text-warm-peach border-warm-peach/40 shadow-sm shadow-warm-peach/15';
  }

  const sizeStyles = size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';

  return (
    <span className={`inline-flex items-center font-semibold uppercase tracking-wider rounded-md border ${sizeStyles} ${styles}`}>
      {skill}
    </span>
  );
}

