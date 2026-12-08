import React from 'react';
import {
  Home,
  FileText,
  Users,
  Search,
  Bell,
  Settings,
  HelpCircle,
  Rocket,
  GraduationCap,
  Briefcase,
  ArrowRight,
} from 'lucide-react';

export function Sidebar({ activeView, onNavigate, notificationCount = 0 }) {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'student-portal', label: 'Student Portal', icon: GraduationCap },
    { id: 'employee-portal', label: 'Employee Portal', icon: Briefcase },
    { id: 'my-documents', label: 'My Documents', icon: FileText },
    { id: 'shared', label: 'Shared With Me', icon: Users },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: notificationCount },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help & Support', icon: HelpCircle },
  ];

  return (
    <aside className="relative flex w-64 shrink-0 flex-col justify-between overflow-hidden bg-[#0B0B0F] px-4 py-6 text-zinc-300">
      {/* Subtle bottom warm orange ambient glow */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-orange-600/20 via-amber-500/5 to-transparent" />

      <div className="relative z-10">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="mb-8 flex w-full flex-col items-center text-center"
        >
          <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-orange-500/30 bg-gradient-to-br from-[#1B1D26] to-[#0E0F14] shadow-lg shadow-black/50">
            <FileText className="h-6 w-6 text-orange-400" />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">DocuHub</span>
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-zinc-400">
            Manage • Create • Share
          </span>
        </button>

        {/* Nav */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-950/60'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-semibold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Promo Card */}
      <div className="relative z-10 mt-6 overflow-hidden rounded-2xl border border-orange-500/20 bg-[#141318] p-4 text-center shadow-lg">
        <div className="pointer-events-none absolute -bottom-8 -right-8 h-24 w-24 rounded-full bg-orange-500/20 blur-xl" />
        <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
          <Rocket className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-white">Your Documentation Made Easy</p>
        <p className="mt-1 text-[11px] text-zinc-400">
          Organize. Generate. Export.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('student-portal')}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-2 text-xs font-semibold text-white shadow hover:from-orange-400 hover:to-amber-400"
        >
          <span>Get Started</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}
