# CareerAI Design System & Visual Specification

Version: 2.0 (Redesign - Linear / Vercel / Raycast / Stripe Inspired)
Name: CareerAI Intelligence System

## 1. Visual Philosophy & Core Aesthetics

CareerAI is a premium AI career intelligence platform. The design balances precision engineering with cinematic refinement:
- **Tone**: Sophisticated, intelligent, technical, minimal, trustworthy.
- **Inspiration**: Apple (editorial clarity), Linear (sharp layout & dark-mode precision), Vercel (monochrome typography & high contrast), Raycast (keyboard-centric micro-interactions & sleek borders), Stripe (subtle gradient fills & rich data visualizations).
- **Surfaces**: Ultra-clean monochrome foundation with deep slate/indigo canvas in dark mode (`#07090e` / `#0d111a`), crisp white in light mode (`#ffffff`), and sharp subtle borders (`1px solid rgba(255,255,255,0.08)` or `rgba(0,0,0,0.08)`).
- **Accent Palette**: Refined Electric Blue (`#3b82f6` / `#60a5fa`) paired with Indigo (`#6366f1`), Emerald (`#10b981` for high readiness/matches), Amber (`#f59e0b` for warnings/gaps), and Crimson (`#ef4444` for alerts).

---

## 2. Design Tokens

### Color Tokens

```css
:root {
  /* Canvas & Base Surfaces */
  --bg-canvas: #ffffff;
  --bg-surface-1: #f8fafc;
  --bg-surface-2: #f1f5f9;
  --bg-surface-elevated: #ffffff;
  
  /* Text & Ink */
  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #94a3b8;
  
  /* Hairline Borders */
  --border-subtle: #e2e8f0;
  --border-strong: #cbd5e1;

  /* Primary Brand Action */
  --brand-primary: #2563eb;
  --brand-primary-hover: #1d4ed8;
  --brand-accent: #4f46e5;
  --brand-glow: rgba(37, 99, 235, 0.15);

  /* Status Colors */
  --status-success: #10b981;
  --status-warning: #f59e0b;
  --status-error: #ef4444;
  --status-info: #06b6d4;
}

.dark {
  /* Dark Canvas & Base Surfaces */
  --bg-canvas: #07090e;
  --bg-surface-1: #0d111a;
  --bg-surface-2: #141a27;
  --bg-surface-elevated: #1a2234;
  
  /* Text & Ink */
  --text-primary: #f8fafc;
  --text-secondary: #94a3b8;
  --text-muted: #64748b;
  
  /* Hairline Borders */
  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.16);

  /* Primary Brand Action */
  --brand-primary: #3b82f6;
  --brand-primary-hover: #60a5fa;
  --brand-accent: #6366f1;
  --brand-glow: rgba(59, 130, 246, 0.25);
}
```

### Typography Scale (Fluid `clamp()`)

- **Display XL**: `clamp(2.5rem, 5vw, 4.5rem)` | Weight: 800 | Line-height: 1.05 | Letter-spacing: -0.03em
- **Display LG**: `clamp(2rem, 3.5vw, 3rem)` | Weight: 700 | Line-height: 1.1 | Letter-spacing: -0.02em
- **Display MD**: `clamp(1.5rem, 2.5vw, 2.25rem)` | Weight: 700 | Line-height: 1.15 | Letter-spacing: -0.015em
- **Title LG**: `1.25rem` (20px) | Weight: 600 | Line-height: 1.3
- **Title MD**: `1rem` (16px) | Weight: 600 | Line-height: 1.4
- **Body LG**: `1.125rem` (18px) | Weight: 400 | Line-height: 1.6
- **Body MD**: `0.9375rem` (15px) | Weight: 400 | Line-height: 1.55
- **Body SM**: `0.8125rem` (13px) | Weight: 400 | Line-height: 1.5
- **Caption / Label**: `0.6875rem` (11px) | Weight: 700 | Letter-spacing: 0.08em | Text-transform: uppercase

### Spacing & Grid System

- Base Unit: 4px / 8px grid
- Radii System:
  - `radius-sm`: `6px` (Badge, Chip)
  - `radius-md`: `10px` (Buttons, Inputs)
  - `radius-lg`: `16px` (Cards, Containers)
  - `radius-xl`: `24px` (Hero Cards, Modals)
  - `radius-full`: `9999px` (Pills, Avatars)

---

## 3. Component Design System Guidelines

1. **Header & Navigation**:
   - Translucent glass background with `backdrop-filter: blur(12px)`.
   - Subtle hover highlight pills for links.
   - Clean active states with micro glow indicators.

2. **Buttons**:
   - `btn-primary`: High-contrast electric blue fill, subtle hover translateY(-1px), scale feedback on click (0.98), refined inner border shadow.
   - `btn-secondary`: Subtle slate background with crisp hairline border, smooth hover elevation.
   - `btn-ghost`: Subtle hover fill without border.

3. **Cards & Glass Containers**:
   - Subtle top-edge light highlight (`border-t border-white/10`).
   - Clean micro-hover tilt or glow on high-value action cards.
   - No excessive drop shadows; clear spatial separation using subtle border lines and multi-shade surfaces.

4. **Data Visualizations & Readiness Gauge**:
   - Ring gauges and score cards rendered with sleek SVG arcs, subtle glows, and clear numeric callouts.
   - Progress bars with smooth CSS/GSAP transitions.

5. **AI Pipeline Section**:
   - Connected visual timeline/stepper with active glowing nodes, hover interactive tooltips, and clear step-by-step progress cards.

6. **Interactive Forms & Inputs**:
   - Focus ring using `--brand-glow` and `--brand-primary`.
   - Floating label alignment and crisp icon indicators.

---

## 4. Animation & Motion Guidelines

- **GSAP & Framer Motion**: Used for page entry reveals, staggered card loading, scroll-triggered section highlights, and micro-hover states.
- **Accessibility**: All animations wrapped with `prefers-reduced-motion` checks or fallback state `duration: 0.01s`.
