import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';

export default function DashboardLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] relative overflow-x-hidden selection:bg-powder-blue/30 selection:text-powder-blue">
      {/* Background ambient lighting */}
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(141,185,240,0.1),transparent_45%),radial-gradient(circle_at_85%_75%,rgba(245,182,158,0.08),transparent_45%)] pointer-events-none z-0" />

      <div className="relative z-10 flex flex-col min-h-screen">
        <Navbar />
        <div className="flex-1 flex max-w-7xl w-full mx-auto">
          <Sidebar />
          <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-full space-y-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

