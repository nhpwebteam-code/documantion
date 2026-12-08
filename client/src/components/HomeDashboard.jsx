import React from 'react';
import {
  ArrowRight,
  Play,
  GraduationCap,
  Briefcase,
  FileText,
  FileCode2,
  BookOpen,
  CheckSquare,
  Presentation,
  GitBranch,
  BarChart3,
  CalendarClock,
  Lightbulb,
  Settings2,
  ShieldCheck,
  Receipt,
  Handshake,
  Files,
  Users,
  Lock,
  Sparkles,
} from 'lucide-react';
import { Reveal } from './Reveal.jsx';

const STUDENT_CARDS = [
  { id: 'project-report', name: 'Project Report', icon: FileText, color: 'text-rose-600 bg-rose-50' },
  { id: 'synopsis', name: 'Synopsis', icon: FileText, color: 'text-blue-600 bg-blue-50' },
  { id: 'srs', name: 'SRS', icon: FileCode2, color: 'text-emerald-600 bg-emerald-50' },
  { id: 'sds', name: 'SDS', icon: Settings2, color: 'text-violet-600 bg-violet-50' },
  { id: 'user-manual', name: 'User Manual', icon: BookOpen, color: 'text-orange-600 bg-orange-50' },
  { id: 'test-cases', name: 'Test Cases', icon: CheckSquare, color: 'text-teal-600 bg-teal-50' },
  { id: 'viva-notes', name: 'Viva / Presentation Notes', icon: Presentation, color: 'text-amber-600 bg-amber-50' },
  { id: 'readme', name: 'README', icon: GitBranch, color: 'text-zinc-700 bg-zinc-100' },
  { id: 'ppt', name: 'Project PPT (.pptx)', icon: Presentation, color: 'text-orange-600 bg-orange-50' },
];

const EMPLOYEE_CARDS = [
  { id: 'status-report', name: 'Status Report', icon: BarChart3, color: 'text-blue-600 bg-blue-50' },
  { id: 'meeting-minutes', name: 'Meeting Minutes', icon: CalendarClock, color: 'text-emerald-600 bg-emerald-50' },
  { id: 'project-proposal', name: 'Project Proposal', icon: Lightbulb, color: 'text-amber-600 bg-amber-50' },
  { id: 'sop', name: 'Standard Operating Procedures (SOPs)', icon: Settings2, color: 'text-orange-600 bg-orange-50' },
  { id: 'policy', name: 'Policy Documents', icon: ShieldCheck, color: 'text-teal-600 bg-teal-50' },
  { id: 'invoice', name: 'Invoice', icon: Receipt, color: 'text-violet-600 bg-violet-50' },
  { id: 'contract', name: 'Contract', icon: Handshake, color: 'text-cyan-600 bg-cyan-50' },
];

export function HomeDashboard({
  stats,
  activities = [],
  onOpenStudentPortal,
  onOpenEmployeePortal,
  onOpenDocument,
  onTrySample,
  onExploreDocuments,
}) {
  return (
    <div className="space-y-6">
      {/* Hero Banner — Obsidian + Warm Orange Glow */}
      <Reveal>
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B0B0F] via-[#19120E] to-[#2B170A] px-8 py-8 text-white shadow-lg">
        <div className="animate-glow-breath pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-orange-500/25 blur-3xl" />
        <div className="animate-glow-breath pointer-events-none absolute -bottom-16 right-16 h-48 w-72 rounded-full bg-amber-500/25 blur-2xl" />

        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
              Documentation <span className="text-orange-500">Hub</span>
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-300 md:text-base">
              A centralized platform to manage your academic and professional documents with ease —
              grounded directly in your project codebase.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onExploreDocuments}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-950/40 transition hover:from-orange-400 hover:to-amber-400"
              >
                <span>Explore Documents</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onTrySample}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15"
              >
                <Play className="h-4 w-4 fill-current text-orange-400" />
                <span>Try Sample MERN Project</span>
              </button>
            </div>
          </div>

          <div className="hidden shrink-0 items-center gap-3 md:flex">
            <div className="animate-float-slow flex flex-col items-center rounded-2xl border border-orange-500/25 bg-black/40 px-6 py-5 backdrop-blur">
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                <span className="rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white shadow">PDF</span>
                <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow">DOCX</span>
                <span className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow">UML</span>
              </div>
              <p className="mt-3 text-xs font-medium text-zinc-300">
                10-Chapter Academic Format • Inline Diagrams
              </p>
            </div>
          </div>
        </div>
      </div>
      </Reveal>

      {/* Students & Employees Portals */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Students Portal */}
        <Reveal delay={80}>
        <section className="h-full rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-zinc-900">Students</h2>
                <p className="text-xs text-zinc-500">
                  Access and manage your academic documents
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenStudentPortal('project-report')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F0F13] px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              <span>Go to Student Portal</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STUDENT_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onOpenStudentPortal(card.id)}
                  className="group flex flex-col items-center justify-center rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3.5 text-center transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:bg-orange-50/40 hover:shadow-md"
                >
                  <div className="mb-2 flex w-full items-center justify-between">
                    <span className="text-[10px] font-semibold text-zinc-400">#{idx + 1}</span>
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.color}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="w-3" />
                  </div>
                  <span className="text-xs font-semibold text-zinc-800 group-hover:text-orange-600">
                    {card.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        </Reveal>

        {/* Employees Portal */}
        <Reveal delay={160}>
        <section className="h-full rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-zinc-900">Employees</h2>
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600">
                    Later Phase
                  </span>
                </div>
                <p className="text-xs text-zinc-500">Manage your professional documents</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenEmployeePortal('status-report')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0F0F13] px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              <span>Go to Employee Portal</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {EMPLOYEE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onOpenEmployeePortal(card.id)}
                  className="group flex flex-col items-center justify-center rounded-2xl border border-zinc-100 bg-zinc-50/70 p-3.5 text-center transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:bg-orange-50/40 hover:shadow-md"
                >
                  <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-xl ${card.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-xs font-semibold text-zinc-800 group-hover:text-orange-600">
                    {card.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
        </Reveal>
      </div>

      {/* Bottom Stats, Recent Activity & Feature Callout */}
      <Reveal delay={220}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Quick Stats — Obsidian + Orange Glow */}
        <div className="relative overflow-hidden rounded-3xl bg-[#0B0B0F] p-6 text-white shadow-sm lg:col-span-4">
          <div className="pointer-events-none absolute -bottom-10 inset-x-0 h-24 bg-gradient-to-t from-orange-500/30 to-transparent blur-xl" />
          <div className="relative z-10 mb-4 flex items-center gap-2 text-sm font-semibold text-orange-400">
            <BarChart3 className="h-4 w-4" />
            <span className="text-white">Quick Stats</span>
          </div>
          <div className="relative z-10 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <Files className="mx-auto mb-1.5 h-5 w-5 text-violet-400" />
              <div className="text-xl font-bold">{stats?.totalDocuments ?? 0}</div>
              <div className="text-[11px] text-zinc-400">Total Documents</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <Users className="mx-auto mb-1.5 h-5 w-5 text-emerald-400" />
              <div className="text-xl font-bold">{stats?.userGroups ?? 2}</div>
              <div className="text-[11px] text-zinc-400">User Groups</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <Lock className="mx-auto mb-1.5 h-5 w-5 text-sky-400" />
              <div className="text-xl font-bold">100%</div>
              <div className="text-[11px] text-zinc-400">Secure &amp; Grounded</div>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-900">Recent Activity</h3>
            <button
              type="button"
              onClick={onExploreDocuments}
              className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {activities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-200 p-5 text-center text-xs text-zinc-500">
              No documents generated yet. Click <strong>Try Sample MERN Project</strong> or open the{' '}
              <strong>Student Portal</strong> to upload your `.zip`!
            </div>
          ) : (
            <div className="space-y-2.5">
              {activities.slice(0, 4).map((act) => (
                <div
                  key={act.id}
                  onClick={() => act.documentId && onOpenDocument(act.documentId)}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-100 px-3 py-2 transition hover:bg-orange-50/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-800">{act.fileName}</p>
                    <p className="text-[11px] text-zinc-500">
                      {act.action} • {act.actor}
                    </p>
                  </div>
                  <span
                    className={`ml-3 shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      act.portal === 'Employee'
                        ? 'bg-violet-50 text-violet-700'
                        : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {act.portal}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Work Smarter Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-orange-100 bg-gradient-to-br from-white via-orange-50/40 to-amber-50/70 p-6 shadow-sm lg:col-span-3">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 text-[11px] font-semibold text-orange-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>10-Chapter Spec</span>
            </div>
            <h3 className="text-base font-bold text-zinc-900">Work Smarter with DocuHub</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
              Inline UML, DFD &amp; ER diagrams, A4 1.5&quot; binding margins, and mandatory review before export.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenStudentPortal('project-report')}
            className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#0F0F13] px-4 py-2 text-xs font-semibold text-white transition-transform duration-200 hover:-translate-y-0.5 hover:bg-zinc-800"
          >
            <span>Explore Features</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      </Reveal>
    </div>
  );
}
