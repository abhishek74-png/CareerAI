import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { Sparkles } from 'lucide-react';

export default function MainLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] relative overflow-x-hidden selection:bg-powder-blue/30 selection:text-powder-blue">
      {/* Ambient Radial Background Glow */}
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(141,185,240,0.1),transparent_50%),radial-gradient(circle_at_75%_80%,rgba(245,182,158,0.08),transparent_50%)] pointer-events-none z-0" />

      <div className="relative z-10 flex flex-col min-h-screen">
        <Navbar />
        <main className="flex-1">
          <Outlet />
        </main>
        <footer className="border-t border-powder-blue/15 bg-[#090d16]/80 backdrop-blur-xl py-14 px-4 sm:px-6 lg:px-8 mt-16">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-powder-blue/15 border border-powder-blue/30 flex items-center justify-center text-powder-blue">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-white uppercase">
                Career<span className="text-powder-blue font-black">AI</span>
              </span>
              <span className="text-xs text-slate-400 font-normal ml-2">© 2026 Career Intelligence Engine</span>
            </div>
            <div className="flex items-center gap-6 text-xs font-medium text-slate-400">
              <a href="#features" className="hover:text-powder-blue transition-colors">Features</a>
              <a href="#how-it-works" className="hover:text-powder-blue transition-colors">How It Works</a>
              <a href="#signals" className="hover:text-powder-blue transition-colors">Career Signals</a>
              <a href="#privacy" className="hover:text-powder-blue transition-colors">Privacy</a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

