import React, { useCallback, useEffect, useState } from 'react';
import { Search, Sun, Moon, Bell, Shield, HelpCircle, User } from 'lucide-react';
import { api } from './api.js';
import { Sidebar } from './components/Sidebar.jsx';
import { HomeDashboard } from './components/HomeDashboard.jsx';
import { StudentPortal } from './components/StudentPortal.jsx';
import { EditorWorkspace } from './components/EditorWorkspace.jsx';
import { DocumentsListView } from './components/DocumentsListView.jsx';

export function App() {
  const [activeView, setActiveView] = useState('home');
  const [selectedDocType, setSelectedDocType] = useState('project-report');
  const [activeDocumentId, setActiveDocumentId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [darkHeader, setDarkHeader] = useState(false);

  const [dashboard, setDashboard] = useState({
    stats: { totalDocuments: 0, totalProjects: 0, userGroups: 2 },
    activities: [],
    projects: [],
    documents: [],
  });
  const [templates, setTemplates] = useState(null);

  const refreshData = useCallback(async () => {
    try {
      const [dash, tmpl] = await Promise.all([api.getDashboard(), api.getTemplates()]);
      setDashboard(dash);
      setTemplates(tmpl);
    } catch {
      // Backend starting up
    }
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleOpenDocument = (docId) => {
    setActiveDocumentId(docId);
    setActiveView('editor');
  };

  const handleOpenStudentPortal = (docType = 'project-report') => {
    setSelectedDocType(docType);
    setActiveView('student-portal');
  };

  const handleOpenEmployeePortal = (docType = 'status-report') => {
    setSelectedDocType(docType);
    setActiveView('employee-portal');
  };

  const handleTrySample = async () => {
    try {
      await api.createSampleProject('Student');
      await refreshData();
      setSelectedDocType('project-report');
      setActiveView('student-portal');
    } catch {
      setActiveView('student-portal');
    }
  };

  const handleDeleteDocument = async (id) => {
    await api.deleteDocument(id);
    await refreshData();
  };

  const pendingReviews = (dashboard.documents || []).filter((d) => !d.reviewed).length;

  return (
    <div className={`flex min-h-screen ${darkHeader ? 'bg-zinc-900' : 'bg-[#F6F5F3]'}`}>
      <Sidebar
        activeView={activeView}
        onNavigate={(view) => {
          if (view === 'search') {
            setActiveView('my-documents');
          } else {
            setActiveView(view);
          }
        }}
        notificationCount={pendingReviews}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200/70 bg-white/90 px-6 py-3.5 backdrop-blur">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeView === 'home' && e.target.value.trim()) {
                  setActiveView('my-documents');
                }
              }}
              placeholder="Search for documents... (e.g. SRS, Project Report, Invoice)"
              className="w-full rounded-full border border-zinc-200 bg-zinc-50 py-2 pl-10 pr-4 text-xs text-zinc-800 focus:border-orange-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden rounded-full bg-zinc-100 px-3 py-1 text-[11px] font-medium text-zinc-600 md:inline-flex">
              DB: {dashboard.stats?.dbMode || 'local'} • Queue: {dashboard.stats?.queueMode || 'in-process'}
            </span>
            <button
              type="button"
              onClick={() => setDarkHeader((d) => !d)}
              className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100"
              title="Toggle theme contrast"
            >
              {darkHeader ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <div className="flex items-center gap-2 border-l border-zinc-200 pl-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0F0F13] text-orange-400">
                <User className="h-4 w-4" />
              </div>
              <span className="hidden text-xs font-semibold text-zinc-800 sm:inline">
                Workspace
              </span>
            </div>
          </div>
        </header>

        {/* Main View */}
        <main key={activeView} className="animate-view-enter flex-1 p-6">
          {activeView === 'home' && (
            <HomeDashboard
              stats={dashboard.stats}
              activities={dashboard.activities}
              onOpenStudentPortal={handleOpenStudentPortal}
              onOpenEmployeePortal={handleOpenEmployeePortal}
              onOpenDocument={handleOpenDocument}
              onTrySample={handleTrySample}
              onExploreDocuments={() => setActiveView('my-documents')}
            />
          )}

          {activeView === 'student-portal' && (
            <StudentPortal
              portal="student"
              projects={dashboard.projects}
              selectedDocType={selectedDocType}
              onSelectDocType={setSelectedDocType}
              onProjectUpdated={refreshData}
              onOpenDocument={handleOpenDocument}
              templates={templates}
            />
          )}

          {activeView === 'employee-portal' && (
            <StudentPortal
              portal="employee"
              projects={dashboard.projects}
              selectedDocType={selectedDocType}
              onSelectDocType={setSelectedDocType}
              onProjectUpdated={refreshData}
              onOpenDocument={handleOpenDocument}
              templates={templates}
            />
          )}

          {activeView === 'editor' && (
            <EditorWorkspace
              documentId={activeDocumentId}
              onBack={() => setActiveView('my-documents')}
              onSelectVersion={handleOpenDocument}
              onChanged={refreshData}
            />
          )}

          {activeView === 'my-documents' && (
            <DocumentsListView
              documents={dashboard.documents}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenDocument={handleOpenDocument}
              onDeleteDocument={handleDeleteDocument}
              onCreateNew={() => setActiveView('student-portal')}
            />
          )}

          {activeView === 'shared' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">Shared With Me</h2>
              <p className="mt-1 text-xs text-slate-500">
                Team &amp; faculty guide review links will appear here once shared.
              </p>
            </div>
          )}

          {activeView === 'notifications' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-slate-900">
                <Bell className="h-5 w-5 text-indigo-600" />
                <span>Notifications &amp; Review Alerts</span>
              </h2>
              {pendingReviews === 0 ? (
                <p className="text-xs text-slate-500">All drafts have been reviewed.</p>
              ) : (
                <div className="space-y-2">
                  {dashboard.documents
                    .filter((d) => !d.reviewed)
                    .map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3"
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {d.title} (v{d.versionNumber}) awaits your review
                          </p>
                          <p className="text-[11px] text-amber-800">
                            {d.todoCount || 0} TODO item(s) flagged for student confirmation.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenDocument(d.id)}
                          className="rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Review Now
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {activeView === 'settings' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
                <Shield className="h-5 w-5 text-indigo-600" />
                <span>System &amp; GitHub Webhook Settings</span>
              </h2>
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  <strong>GitHub Webhook URL:</strong>{' '}
                  <code className="rounded bg-slate-100 px-2 py-1">
                    POST http://localhost:4000/api/webhooks/github
                  </code>
                </p>
                <p>
                  <strong>Storage Backend:</strong> {dashboard.stats?.dbMode || 'local-json'} (configured via{' '}
                  <code>MONGODB_URI</code> in <code>server/.env</code>)
                </p>
                <p>
                  <strong>Job Queue:</strong> {dashboard.stats?.queueMode || 'in-process'} (configured via{' '}
                  <code>REDIS_URL</code> in <code>server/.env</code>)
                </p>
              </div>
            </div>
          )}

          {activeView === 'help' && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
                <HelpCircle className="h-5 w-5 text-indigo-600" />
                <span>DocuHub Workflow Guide</span>
              </h2>
              <ol className="list-decimal space-y-2 pl-5 text-xs text-slate-600">
                <li>Push code via .zip upload, GitHub URL, or load the sample MERN project.</li>
                <li>Provide a short text or voice explanation and answer any follow-up questions.</li>
                <li>Generate your prioritized student document (Project Report, Synopsis, SRS, SDS, etc.).</li>
                <li>Review and edit the draft in TipTap, resolve any TODO markers, and click Mark Draft Reviewed.</li>
                <li>Export to Word (.docx) or PDF with enforced A4, 1.5&quot; binding margins, and Roman/Arabic numbering.</li>
              </ol>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
