import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  Sparkles, 
  ArrowRight, 
  FileText, 
  Target, 
  Award, 
  Map, 
  MessageSquare, 
  Check, 
  Zap, 
  ChevronRight,
  TrendingUp,
  BrainCircuit,
  Bot
} from 'lucide-react';
import { motion } from 'framer-motion';
import ThreeDTiltCard from '../components/ThreeDTiltCard';
import Scene from '../components/Scene';

export default function LandingPage() {
  const pipelineSteps = [
    { step: "01", label: "UPLOAD RESUME", icon: FileText, desc: "PDF / DOCX Parsing" },
    { step: "02", label: "AI ANALYSIS", icon: BrainCircuit, desc: "ATS & Skill Scoring" },
    { step: "03", label: "JOB MATCHING", icon: Target, desc: "Multi-Factor Engine" },
    { step: "04", label: "SKILL GAP", icon: Award, desc: "Missing Requirements" },
    { step: "05", label: "AI ROADMAP", icon: Map, desc: "4-Week Learning Path" }
  ];

  return (
    <div className="space-y-28 pb-20 overflow-x-hidden bg-ambient-glow">
      
      {/* EXACT HERO SECTION FROM SCREENSHOT WITH 3D ORBGALLERY BACKGROUND */}
      <section id="career-signals" className="relative pt-8 lg:pt-16 pb-12 overflow-hidden min-h-[640px] flex items-center">
        
        {/* 3D OrbGallery Interactive Background */}
        <div className="absolute inset-0 pointer-events-auto z-0 opacity-45 sm:opacity-55 lg:opacity-65 mix-blend-screen scale-110 lg:scale-105 flex items-center justify-center">
          <Scene background={true} className="w-full h-full" />
        </div>

        {/* Ambient Radial Vignette & Glow Overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#090d16]/50 via-transparent to-[#090d16] pointer-events-none z-[1]" />
        <div className="absolute top-1/3 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[650px] bg-powder-blue/15 rounded-full blur-[140px] pointer-events-none z-[1]" />
        <div className="absolute top-1/2 right-10 w-[500px] h-[500px] bg-warm-peach/10 rounded-full blur-[120px] pointer-events-none z-[1]" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 lg:gap-8 items-center relative z-10 w-full">
          
          {/* LEFT COLUMN: HERO HEADLINE & CTAs */}
          <motion.div 
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="lg:col-span-6 space-y-7"
          >
            {/* Eyebrow Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/80 border border-powder-blue/30 text-[11px] font-bold tracking-wider text-powder-blue shadow-inner">
              <span className="w-2 h-2 rounded-full bg-warm-peach animate-ping" />
              <span>CAREER INTELLIGENCE FOR YOUR NEXT MOVE</span>
            </div>

            {/* Headline matching new color palette */}
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white leading-[1.05]">
              Your career, <br />
              <span className="bg-gradient-to-r from-powder-blue via-soft-lavender to-warm-peach bg-clip-text text-transparent">
                decoded.
              </span>
            </h1>

            {/* Subtitle text */}
            <p className="text-base sm:text-lg font-normal text-slate-300 leading-relaxed max-w-xl">
              CareerAI connects your real skills, projects, and ambitions to the roles worth pursuing next — then turns the gaps into a plan you can actually follow.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
              <Link to="/candidate/register" className="glow-brand-button text-sm py-3.5 px-6 rounded-full font-bold flex items-center justify-center gap-2">
                Analyze my profile <ArrowRight className="w-4 h-4" />
              </Link>
              <a href="#features" onClick={(e) => { e.preventDefault(); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }} className="pill-border-button text-sm py-3.5 px-6 rounded-full font-semibold flex items-center justify-center gap-2">
                Explore the system <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            {/* Sub-ticks */}
            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs font-semibold text-slate-400">
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-powder-blue" /> Built for final-year students
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-powder-blue" /> No generic chatbot answers
              </span>
            </div>
          </motion.div>

          {/* RIGHT COLUMN: 3D HERO PROFILE INTELLIGENCE CARD */}
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
            className="lg:col-span-6"
          >
            <ThreeDTiltCard depth={16}>
              <div className="glass-card p-6 sm:p-8 rounded-3xl space-y-6 border border-powder-blue/25 shadow-2xl relative overflow-hidden preserve-3d">
                
                {/* Card Header: Profile Intelligence & Analyzed Badge */}
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      PROFILE INTELLIGENCE
                    </span>
                    <h3 className="text-xl font-bold text-white tracking-tight">Alex Morgan</h3>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-powder-blue/15 border border-powder-blue/30 text-[10px] font-bold text-powder-blue tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-warm-peach animate-pulse" />
                    ANALYZED
                  </span>
                </div>

                {/* Main Dashboard Section: Circular Ring Gauge + Progress Bars */}
                <div className="grid sm:grid-cols-12 gap-6 items-center">
                  
                  {/* Left: Circular Readiness Ring Gauge */}
                  <div className="sm:col-span-5 glass-card-inner p-5 rounded-2xl text-center space-y-2 flex flex-col items-center justify-center">
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                        {/* Background Ring */}
                        <path
                          className="text-slate-800"
                          strokeWidth="3.5"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                        {/* Powder Blue Progress Ring */}
                        <path
                          className="text-powder-blue"
                          strokeDasharray="74, 100"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          stroke="currentColor"
                          fill="none"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-3xl font-black text-white">74</span>
                        <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">READINESS</span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-300">Career readiness</span>
                  </div>

                  {/* Right: Role fit, Resume signal, Skill momentum Progress Bars & Next Best Move */}
                  <div className="sm:col-span-7 space-y-4">
                    
                    {/* Role fit */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-300">
                        <span>Role fit</span>
                        <span className="text-powder-blue font-bold">91%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-powder-blue rounded-full" style={{ width: '91%' }} />
                      </div>
                    </div>

                    {/* Resume signal */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-300">
                        <span>Resume signal</span>
                        <span className="text-warm-peach font-bold">82</span>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-warm-peach rounded-full" style={{ width: '82%' }} />
                      </div>
                    </div>

                    {/* Skill momentum */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-300">
                        <span>Skill momentum</span>
                        <span className="text-soft-lavender font-bold">68</span>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden">
                        <div className="h-full bg-powder-blue/70 rounded-full" style={{ width: '68%' }} />
                      </div>
                    </div>

                    {/* NEXT BEST MOVE Box */}
                    <div className="p-3.5 rounded-xl bg-slate-900/90 border border-white/10 space-y-1">
                      <span className="text-[9px] font-bold uppercase tracking-widest text-warm-peach block">
                        NEXT BEST MOVE
                      </span>
                      <p className="text-xs font-medium text-slate-200">
                        Close your SQL gap to unlock 12 more roles.
                      </p>
                    </div>

                  </div>

                </div>

                {/* Bottom Metric Row: 24 MATCHES | 18 SKILLS MAPPED | 04 WEEKS PLANNED */}
                <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                  <div>
                    <div className="text-xl sm:text-2xl font-black text-white">24</div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">MATCHES</span>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-black text-white">18</div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">SKILLS MAPPED</span>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-black text-white">04</div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">WEEKS PLANNED</span>
                  </div>
                </div>

              </div>
            </ThreeDTiltCard>
          </motion.div>

        </div>
      </section>

      {/* PIPELINE PROCESS DIAGRAM */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="glass-card p-8 rounded-3xl space-y-8 border border-powder-blue/20"
        >
          <div className="text-center space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-powder-blue">
              END-TO-END AI INTELLIGENCE PIPELINE
            </span>
            <h3 className="text-2xl font-bold text-white">Seamless Career Acceleration Steps</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
            {pipelineSteps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <div key={idx} className="p-5 glass-card-inner rounded-2xl flex flex-col items-center text-center group hover:border-powder-blue/50 hover:shadow-lg transition-all duration-300">
                  <div className="text-xs font-black text-slate-500 mb-2 tracking-widest">{step.step}</div>
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-powder-blue to-warm-peach text-slate-950 flex items-center justify-center mb-3 shadow-md shadow-powder-blue/20 group-hover:scale-110 transition-transform">
                    <Icon className="w-5 h-5 text-slate-950" />
                  </div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-1">{step.label}</h4>
                  <p className="text-[11px] font-medium text-slate-400">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      </section>

      {/* FEATURES SECTION */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-powder-blue">System Capabilities</span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white uppercase tracking-tight">ENGINEERED CAREER PLATFORM</h2>
          <p className="text-xs sm:text-sm font-medium text-slate-400">Built specifically for final-year students and candidates targeting high-growth engineering roles.</p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          
          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">AI RESUME PARSING</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Extract technical skills, education, projects, and work experience automatically. Receive an instant ATS readiness score with targeted improvement tips.
            </p>
            <Link to="/resume" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <Target className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">MULTI-FACTOR JOB MATCHING</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Go beyond keyword search. Our engine evaluates skills (40%), experience (20%), education (10%), projects (10%), and career interest (10%) to calculate accurate match scores.
            </p>
            <Link to="/jobs" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <Award className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">SKILL GAP ANALYSIS</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Compare your current profile against target market roles. See exactly which missing tools, frameworks, or database concepts stand between you and top salaries.
            </p>
            <Link to="/skill-gap" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <Map className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">PERSONALIZED ROADMAP</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Generate structured 4-week step-by-step learning modules with checkable topics, estimated study hours, and resource links tailored to your target job role.
            </p>
            <Link to="/roadmap" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <Bot className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">AI CAREER COACH</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Ask any career or interview question. Our AI assistant uses your candidate profile and resume context to give actionable, customized career guidance.
            </p>
            <Link to="/career-coach" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

          <div className="glass-card p-6 rounded-2xl space-y-3 hover:border-powder-blue/40 transition-all group">
            <div className="w-10 h-10 rounded-xl bg-powder-blue/15 text-powder-blue flex items-center justify-center font-bold">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white uppercase">MOCK INTERVIEW ROOM</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Simulate technical & HR interview rounds. Answer questions live and receive detailed 0-10 score evaluations, key missed points, and ideal model answers.
            </p>
            <Link to="/interview" className="inline-flex items-center gap-1 text-xs font-bold text-powder-blue hover:text-warm-peach pt-2">LEARN MORE ›</Link>
          </div>

        </div>
      </section>

      {/* DARK CTA BAND */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#090d16] to-slate-950 text-white p-10 lg:p-16 text-center space-y-6 border border-powder-blue/25 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-powder-blue/15 rounded-full blur-[100px] pointer-events-none" />
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight uppercase">
            BUILD A CAREER PATH DESIGNED FOR YOU
          </h2>
          <p className="text-xs sm:text-sm font-medium text-slate-300 max-w-xl mx-auto">
            Stop sending generic applications. Unlock your personalized AI career copilot today.
          </p>
          <div className="pt-2">
            <Link to="/candidate/register" className="glow-brand-button text-xs py-3.5 px-6 rounded-full font-bold inline-flex items-center gap-2">
              Analyze my profile <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
