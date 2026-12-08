import React, { useEffect, useState } from 'react';
import {
  Upload,
  Github,
  Mic,
  MicOff,
  Sparkles,
  FolderTree,
  Database,
  Route,
  Code2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Webhook,
  FileText,
  ArrowRight,
} from 'lucide-react';
import { api } from '../api.js';
import { Reveal } from './Reveal.jsx';

export function StudentPortal({
  portal = 'student',
  projects = [],
  selectedDocType,
  onSelectDocType,
  onProjectUpdated,
  onOpenDocument,
  templates,
}) {
  const [activeProjectId, setActiveProjectId] = useState(projects[0]?.id || '');
  const [projectDetail, setProjectDetail] = useState(null);
  const [versions, setVersions] = useState([]);

  // Code push states
  const [pushTab, setPushTab] = useState('zip');
  const [projectName, setProjectName] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [zipFile, setZipFile] = useState(null);
  const [pushLoading, setPushLoading] = useState(false);

  // Explanation & follow-up states
  const [summary, setSummary] = useState('');
  const [answers, setAnswers] = useState({});
  const [meta, setMeta] = useState({
    ownerName: '',
    rollNumber: '',
    institution: '',
    department: 'Department of Computer Science & Engineering',
    guideName: '',
    academicYear: '2026-2027',
  });
  const [listening, setListening] = useState(false);
  const [savingExp, setSavingExp] = useState(false);

  // Generation states
  const [fontFamily, setFontFamily] = useState('Times New Roman');
  const [jobState, setJobState] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const docChoices =
    portal === 'employee'
      ? templates?.employeeDocuments || []
      : templates?.studentDocuments || [];

  useEffect(() => {
    if (!activeProjectId && projects.length > 0) {
      setActiveProjectId(projects[0].id);
    }
  }, [projects, activeProjectId]);

  useEffect(() => {
    if (!activeProjectId) {
      setProjectDetail(null);
      setVersions([]);
      return;
    }
    let cancelled = false;
    api
      .getProject(activeProjectId)
      .then((res) => {
        if (cancelled) return;
        setProjectDetail(res.project);
        setVersions(res.versions || []);
        setSummary(res.project.explanation?.summary || '');
        setAnswers(res.project.questionnaire?.answers || {});
        setMeta({
          ownerName: res.project.ownerName || '',
          rollNumber: res.project.rollNumber || '',
          institution: res.project.institution || '',
          department: res.project.department || 'Department of Computer Science & Engineering',
          guideName: res.project.guideName || '',
          academicYear: res.project.academicYear || '2026-2027',
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  const handleUploadZip = async (e) => {
    e.preventDefault();
    if (!zipFile) {
      setErrorMsg('Please choose a .zip file of your project code.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setPushLoading(true);
    try {
      const fd = new FormData();
      fd.append('archive', zipFile);
      fd.append('name', projectName);
      fd.append('portal', portal);
      fd.append('ownerName', meta.ownerName);
      fd.append('summary', summary);
      const res = await api.uploadProjectZip(fd);
      setActiveProjectId(res.project.id);
      setProjectDetail(res.project);
      setStatusMsg(`Parsed ${res.codeFacts.fileCount} files from zip archive.`);
      setZipFile(null);
      onProjectUpdated?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handleConnectGithub = async (e) => {
    e.preventDefault();
    if (!repoUrl.trim()) {
      setErrorMsg('Enter a public GitHub repository URL.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setPushLoading(true);
    try {
      const res = await api.connectGithub({
        repoUrl,
        branch,
        name: projectName,
        portal,
        ownerName: meta.ownerName,
        summary,
      });
      setActiveProjectId(res.project.id);
      setProjectDetail(res.project);
      setStatusMsg(`Cloned and parsed ${res.codeFacts.fileCount} files from GitHub.`);
      onProjectUpdated?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handleCreateSample = async () => {
    setErrorMsg('');
    setPushLoading(true);
    try {
      const res = await api.createSampleProject(meta.ownerName);
      setActiveProjectId(res.project.id);
      setProjectDetail(res.project);
      setStatusMsg('Loaded sample MERN project (Campus Hostel Portal).');
      onProjectUpdated?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handlePushNewZipVersion = async (file) => {
    if (!projectDetail || !file) return;
    setErrorMsg('');
    setPushLoading(true);
    try {
      const fd = new FormData();
      fd.append('archive', file);
      fd.append('autoGenerate', 'true');
      fd.append('docType', selectedDocType || 'project-report');
      fd.append('fontFamily', fontFamily);
      const res = await api.pushProjectZip(projectDetail.id, fd);
      setProjectDetail(res.project);
      setStatusMsg('New code push parsed and new document version queued.');
      if (res.job) pollJob(res.job.id);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPushLoading(false);
    }
  };

  const handleSimulateWebhook = async () => {
    if (!projectDetail) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await api.simulateGithubWebhook({
        repoUrl: projectDetail.repoUrl || `https://github.com/demo/${projectDetail.name}`,
        branch: projectDetail.branch || 'main',
        after: Math.random().toString(16).slice(2, 10),
        docType: selectedDocType || 'project-report',
        pusher: { name: meta.ownerName || 'Student' },
      });
      setStatusMsg('GitHub push webhook processed — creating new immutable version!');
      if (res.job) pollJob(res.job.id);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleVoiceToggle = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Voice recognition is not supported in this browser; please type your explanation.');
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setSummary((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.start();
  };

  const handleSaveExplanation = async () => {
    if (!projectDetail) return;
    setSavingExp(true);
    setErrorMsg('');
    try {
      const res = await api.saveExplanation(projectDetail.id, {
        explanation: { summary },
        answers,
        metadata: meta,
      });
      setProjectDetail(res.project);
      setStatusMsg('Saved project explanation and questionnaire answers.');
      onProjectUpdated?.();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSavingExp(false);
    }
  };

  const pollJob = (jobId) => {
    const interval = setInterval(async () => {
      try {
        const { job } = await api.getJob(jobId);
        setJobState(job);
        if (job.status === 'completed') {
          clearInterval(interval);
          onProjectUpdated?.();
          if (projectDetail?.id) {
            const refreshed = await api.getProject(projectDetail.id);
            setVersions(refreshed.versions || []);
          }
          if (job.documentId) {
            onOpenDocument(job.documentId);
          }
        } else if (job.status === 'failed') {
          clearInterval(interval);
          setErrorMsg(job.error || 'Document generation failed.');
        }
      } catch {
        clearInterval(interval);
      }
    }, 600);
  };

  const handleGenerate = async () => {
    if (!projectDetail) {
      setErrorMsg('Upload a zip, connect a repo, or load the sample project first.');
      return;
    }
    setErrorMsg('');
    try {
      // Save latest explanation & metadata before generating
      await api.saveExplanation(projectDetail.id, {
        explanation: { summary },
        answers,
        metadata: meta,
      });
      const { job } = await api.generateDocument(projectDetail.id, {
        docType: selectedDocType || 'project-report',
        fontFamily,
      });
      setJobState(job);
      if (job.status === 'completed' && job.documentId) {
        onProjectUpdated?.();
        onOpenDocument(job.documentId);
      } else {
        pollJob(job.id);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const codeFacts = projectDetail?.latestCodeFacts;
  const questions = projectDetail?.questionnaire?.questions || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
            <Sparkles className="h-3.5 w-3.5" />
            {portal === 'employee' ? 'Employee Documentation Portal' : 'Student Documentation Studio'}
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Code-Grounded Document Pipeline
          </h1>
          <p className="text-sm text-slate-500">
            Push project code + explain missing context. Unclear details are flagged as{' '}
            <code className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
              TODO: student to confirm
            </code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {projects.length > 0 && (
            <select
              value={activeProjectId}
              onChange={(e) => setActiveProjectId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sourceType})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleCreateSample}
            disabled={pushLoading}
            className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100"
          >
            <Code2 className="h-4 w-4" />
            <span>Load Sample MERN Project</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
          {projectDetail && (
            <button
              type="button"
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-orange-400 hover:to-amber-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generate Draft Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main 2-column pipeline */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Input 1 (Code Push) & Input 2 (Explanation) */}
        <div className="space-y-6 lg:col-span-7">
          {/* Input 1: Code Push */}
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">1. Code Push (Source of Truth)</h2>
              <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPushTab('zip')}
                  className={`rounded-lg px-3 py-1.5 ${
                    pushTab === 'zip' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Zip Upload
                </button>
                <button
                  type="button"
                  onClick={() => setPushTab('github')}
                  className={`rounded-lg px-3 py-1.5 ${
                    pushTab === 'github' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  GitHub Repo
                </button>
              </div>
            </div>

            {pushTab === 'zip' ? (
              <form key="zip" onSubmit={handleUploadZip} className="animate-tab-enter space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Project Name (optional — auto-detected)"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/40">
                    <Upload className="h-4 w-4 text-indigo-600" />
                    <span className="truncate">
                      {zipFile ? zipFile.name : 'Choose project .zip archive'}
                    </span>
                    <input
                      type="file"
                      accept=".zip"
                      className="hidden"
                      onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={pushLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {pushLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span>Analyze Zip & Extract Facts</span>
                </button>
              </form>
            ) : (
              <form key="github" onSubmit={handleConnectGithub} className="animate-tab-enter space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="url"
                    placeholder="https://github.com/user/repo"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm sm:col-span-2 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Branch (main)"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pushLoading}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {pushLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
                  <span>Clone & Analyze Repository</span>
                </button>
              </form>
            )}

            {/* Existing project version-push actions */}
            {projectDetail && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-600">
                  Active Project: <strong className="text-slate-900">{projectDetail.name}</strong> (
                  {versions.length} version{versions.length === 1 ? '' : 's'})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Push Updated .zip (New Version)</span>
                    <input
                      type="file"
                      accept=".zip"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handlePushNewZipVersion(f);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleSimulateWebhook}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Webhook className="h-3.5 w-3.5" />
                    <span>Test GitHub Webhook Push</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Code Fact Sheet */}
          {codeFacts && (
            <Reveal>
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm transition-shadow duration-300 hover:shadow-md">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Extracted Code Fact Sheet ({codeFacts.fileCount} files)
                </h3>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-orange-400 hover:to-amber-400"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate {docChoices.find((d) => d.id === selectedDocType)?.name || 'Document'}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(codeFacts.techStack || []).map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700"
                  >
                    {t}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Route className="h-3.5 w-3.5 text-emerald-600" />
                    <span>API Routes ({codeFacts.routes?.length || 0})</span>
                  </div>
                  <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-slate-600">
                    {(codeFacts.routes || []).length === 0 ? (
                      <li>No HTTP routes detected</li>
                    ) : (
                      codeFacts.routes.map((r, i) => (
                        <li key={i} className="font-mono">
                          <span className="font-bold text-indigo-700">{r.method}</span> {r.path}
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Database className="h-3.5 w-3.5 text-violet-600" />
                    <span>DB Models ({codeFacts.models?.length || 0})</span>
                  </div>
                  <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-slate-600">
                    {(codeFacts.models || []).length === 0 ? (
                      <li>No schemas detected</li>
                    ) : (
                      codeFacts.models.map((m, i) => (
                        <li key={i}>
                          <strong>{m.name}</strong> ({m.orm}) — {m.fields?.length || 0} fields
                        </li>
                      ))
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl bg-slate-50 p-3">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FolderTree className="h-3.5 w-3.5 text-amber-600" />
                    <span>Modules ({codeFacts.modules?.length || 0})</span>
                  </div>
                  <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-slate-600">
                    {(codeFacts.modules || []).map((m, i) => (
                      <li key={i}>
                        <strong>{m.name}</strong> ({m.files?.length || 0} files)
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            </Reveal>
          )}

          {/* Input 2: Explanation + Voice + Follow-up Questionnaire */}
          <Reveal delay={90}>
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                2. Project Explanation &amp; Follow-up Questions
              </h2>
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  listening
                    ? 'bg-rose-600 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                <span>{listening ? 'Stop Voice' : 'Explain by Voice'}</span>
              </button>
            </div>

            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Explain in your own words what your project does, who uses it, and why you built it..."
              className="w-full rounded-2xl border border-slate-200 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />

            {/* Cover Page / Academic Metadata */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Student Name"
                value={meta.ownerName}
                onChange={(e) => setMeta({ ...meta, ownerName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Roll / ID Number"
                value={meta.rollNumber}
                onChange={(e) => setMeta({ ...meta, rollNumber: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Faculty Guide Name"
                value={meta.guideName}
                onChange={(e) => setMeta({ ...meta, guideName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="College / Institution Name"
                value={meta.institution}
                onChange={(e) => setMeta({ ...meta, institution: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Academic Year (2026-2027)"
                value={meta.academicYear}
                onChange={(e) => setMeta({ ...meta, academicYear: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            {/* Dynamic Follow-up Questions */}
            {questions.length > 0 && (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                  Follow-up Questions (Missing Details)
                </p>
                {questions.map((q) => (
                  <div key={q.id} className="rounded-2xl bg-slate-50 p-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{q.category}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          (answers[q.id] || '').trim()
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {(answers[q.id] || '').trim() ? 'Answered' : 'Optional / TODO if blank'}
                      </span>
                    </div>
                    <p className="mb-2 text-xs text-slate-600">{q.question}</p>
                    <input
                      type="text"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      placeholder={q.placeholder}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {projectDetail && (
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveExplanation}
                  disabled={savingExp}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {savingExp ? 'Saving...' : 'Save Explanation & Answers'}
                </button>
              </div>
            )}
          </div>
          </Reveal>
        </div>

        {/* Right: Document Selector, Academic Spec & Generate */}
        <div className="space-y-6 lg:col-span-5">
          {/* Document Selector */}
          <Reveal delay={120}>
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                3. Choose Document &amp; Generate
              </h2>
            </div>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!projectDetail || (jobState && jobState.status === 'processing')}
              className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:from-orange-400 hover:to-amber-400 disabled:opacity-50"
            >
              {jobState && jobState.status === 'processing' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {jobState.stage} ({jobState.progress}%)
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Generate Draft &amp; Diagrams</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {docChoices.map((doc) => {
                const active = selectedDocType === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSelectDocType(doc.id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? 'border-orange-500 bg-orange-50/70 shadow-sm'
                        : 'border-slate-100 bg-slate-50/60 hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{doc.name}</span>
                      {doc.priority && (
                        <span className="text-[10px] font-semibold text-orange-600">
                          P{doc.priority}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                      {doc.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Font Selection */}
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-slate-50 p-3">
              <span className="text-xs font-semibold text-slate-700">Academic Font Family</span>
              <div className="flex gap-2">
                {['Times New Roman', 'Arial'].map((font) => (
                  <button
                    key={font}
                    type="button"
                    onClick={() => setFontFamily(font)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                      fontFamily === font
                        ? 'bg-[#0F172A] text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {font}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </Reveal>

          {/* Academic Formatting Rules Reference */}
          <Reveal delay={180}>
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h3 className="mb-2 text-sm font-bold text-slate-900">
              Enforced Academic Formatting Rules
            </h3>
            <p className="mb-3 text-xs text-slate-500">
              Applied directly inside the TipTap preview, Word (.docx), and PDF exports:
            </p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-700">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Element</th>
                    <th className="px-2.5 py-2 font-semibold">Size</th>
                    <th className="px-2.5 py-2 font-semibold">Style</th>
                    <th className="px-2.5 py-2 font-semibold">Align</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-600">
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Chapter heading</td>
                    <td className="px-2.5 py-1.5">16 pt</td>
                    <td className="px-2.5 py-1.5">Bold, UPPERCASE</td>
                    <td className="px-2.5 py-1.5">Centered</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Section heading</td>
                    <td className="px-2.5 py-1.5">14 pt</td>
                    <td className="px-2.5 py-1.5">Bold</td>
                    <td className="px-2.5 py-1.5">Left</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Sub-section</td>
                    <td className="px-2.5 py-1.5">12 pt</td>
                    <td className="px-2.5 py-1.5">Bold</td>
                    <td className="px-2.5 py-1.5">Left</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Body text</td>
                    <td className="px-2.5 py-1.5">12 pt</td>
                    <td className="px-2.5 py-1.5">Regular</td>
                    <td className="px-2.5 py-1.5">Justified</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Code snippets</td>
                    <td className="px-2.5 py-1.5">10.5 pt</td>
                    <td className="px-2.5 py-1.5">Courier New</td>
                    <td className="px-2.5 py-1.5">Left</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 font-medium">Captions</td>
                    <td className="px-2.5 py-1.5">10.5 pt</td>
                    <td className="px-2.5 py-1.5">Regular</td>
                    <td className="px-2.5 py-1.5">Centered</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ul className="mt-3 space-y-1 text-[11px] text-slate-600">
              <li>• Paper: A4 | Margins: Top/Bottom/Right 1&quot;, Left 1.5&quot; (binding)</li>
              <li>• Line spacing: 1.5 body text, 1.0 tables &amp; code</li>
              <li>• Page numbers: Bottom center — Roman (i, ii, iii) front, Arabic (1, 2, 3) main</li>
              <li>• Each chapter starts on a new page</li>
            </ul>
          </div>
          </Reveal>

          {/* Version History for Active Project */}
          {versions.length > 0 && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-slate-900">
                Saved Document Versions ({versions.length})
              </h3>
              <div className="space-y-2">
                {versions.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onOpenDocument(v.id)}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
                  >
                    <div className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-indigo-600" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {v.title} (v{v.versionNumber})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Trigger: {v.pushTrigger} • {v.todoCount} TODO(s)
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        v.reviewed
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {v.reviewed ? 'Reviewed' : 'Draft'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
