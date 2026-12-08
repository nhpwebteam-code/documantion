import JSZip from 'jszip';
import mermaid from 'mermaid';
import PptxGenJS from 'pptxgenjs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  NumberFormat,
  Packer,
  PageNumber,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });

const STORAGE_KEY = 'docuhub_standalone_v1';

const IGNORE_PARTS = ['node_modules/', '.git/', 'dist/', 'build/', '.next/', '__pycache__/'];
const CODE_EXTS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.py', '.java', '.go',
  '.rb', '.php', '.cs', '.sql', '.prisma', '.json', '.md', '.yml', '.yaml',
]);

export const STUDENT_DOC_TYPES = [
  { id: 'project-report', name: 'Project Report', priority: 1, portal: 'student', description: 'Full academic project report with Roman/Arabic pagination, diagrams, routes, schemas, and testing.' },
  { id: 'synopsis', name: 'Synopsis', priority: 2, portal: 'student', description: 'Concise project proposal & objective summary for college committee approval.' },
  { id: 'srs', name: 'SRS', fullName: 'Software Requirement Specification (SRS)', priority: 3, portal: 'student', description: 'IEEE-structured functional & non-functional requirements grounded in detected endpoints and models.' },
  { id: 'sds', name: 'SDS', fullName: 'Software Design Specification (SDS)', priority: 4, portal: 'student', description: 'System architecture, ER schemas, sequence flows, and module-level component design.' },
  { id: 'user-manual', name: 'User Manual', priority: 5, portal: 'student', description: 'Installation, environment setup, role workflows, and troubleshooting guide.' },
  { id: 'test-cases', name: 'Test Cases', priority: 6, portal: 'student', description: 'Structured test matrix covering detected API routes, models, and validation paths.' },
  { id: 'viva-notes', name: 'Viva / Presentation Notes', priority: 7, portal: 'student', description: 'Detailed viva Q&A, speaker script, and codebase defense grounded in your routes and schemas.' },
  { id: 'readme', name: 'README', priority: 8, portal: 'student', description: 'Developer-ready README covering setup, scripts, directory tree, APIs, and models.' },
  { id: 'ppt', name: 'Project PPT', fullName: 'Project Presentation (PPTX)', priority: 9, portal: 'student', description: '10-slide presentation deck with embedded diagrams, exportable directly as PowerPoint (.pptx).' },
];

export const EMPLOYEE_DOC_TYPES = [
  { id: 'status-report', name: 'Status Report', portal: 'employee', phase: 'later', description: 'Weekly or sprint engineering status update.' },
  { id: 'meeting-minutes', name: 'Meeting Minutes', portal: 'employee', phase: 'later', description: 'Structured discussion notes, decisions, and action items.' },
  { id: 'project-proposal', name: 'Project Proposal', portal: 'employee', phase: 'later', description: 'Scope, architecture, milestones, and deliverables proposal.' },
  { id: 'sop', name: 'Standard Operating Procedures (SOPs)', portal: 'employee', phase: 'later', description: 'Repeatable operational runbook and deployment checklist.' },
  { id: 'policy', name: 'Policy Documents', portal: 'employee', phase: 'later', description: 'Engineering security, data retention, and compliance policy.' },
  { id: 'invoice', name: 'Invoice', portal: 'employee', phase: 'later', description: 'Itemized client billing statement.' },
  { id: 'contract', name: 'Contract', portal: 'employee', phase: 'later', description: 'Statement of work and service agreement.' },
];

function uid() {
  return (crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        projects: parsed.projects || [],
        documents: parsed.documents || [],
        activities: parsed.activities || [],
        jobs: parsed.jobs || {},
      };
    }
  } catch {
    // ignore corrupted localStorage
  }
  return { projects: [], documents: [], activities: [], jobs: {} };
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Trim older activities/files if localStorage quota is tight
    const trimmed = {
      ...state,
      activities: (state.activities || []).slice(0, 10),
      projects: (state.projects || []).slice(0, 5).map((p) => ({
        ...p,
        latestCodeFacts: p.latestCodeFacts
          ? { ...p.latestCodeFacts, files: (p.latestCodeFacts.files || []).slice(0, 60), keySnippets: [] }
          : null,
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  }
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeHtml(str = '') {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripTags(html = '') {
  return decodeHtml(String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

function extractTodos(htmlOrText = '') {
  const lines = String(htmlOrText)
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((l) => decodeHtml(l).trim())
    .filter(Boolean);
  return Array.from(new Set(lines.filter((l) => /TODO:\s*student to confirm/i.test(l))));
}

function analyzeFileEntries(entries, nameHint = '') {
  const files = [];
  const packageJsons = [];
  const routes = [];
  const models = [];
  const functions = [];
  const envVariables = new Set();
  const keySnippets = [];
  let readme = '';

  for (const entry of entries.slice(0, 300)) {
    const relPath = entry.relPath.replace(/^\/+/, '');
    if (IGNORE_PARTS.some((p) => relPath.includes(p))) continue;
    const name = relPath.split('/').pop();
    const dot = name.lastIndexOf('.');
    const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
    if (!CODE_EXTS.has(ext) && name !== '.env.example' && name !== 'requirements.txt') continue;

    files.push({ relPath, ext, size: entry.content.length });
    const content = entry.content;

    if (name.toLowerCase() === 'readme.md' && !readme) {
      readme = content.slice(0, 3000);
    }

    if (name === 'package.json') {
      try {
        const pkg = JSON.parse(content);
        packageJsons.push({
          relPath,
          name: pkg.name || '',
          version: pkg.version || '',
          scripts: pkg.scripts || {},
          dependencies: Object.keys(pkg.dependencies || {}),
          devDependencies: Object.keys(pkg.devDependencies || {}),
        });
      } catch {
        // skip
      }
    }

    if (name === '.env.example') {
      content.split('\n').forEach((line) => {
        const t = line.trim();
        if (t && !t.startsWith('#') && t.includes('=')) envVariables.add(t.split('=')[0].trim());
      });
    }

    // Express routes
    const routeRe = /\b(?:app|router|server)\.(get|post|put|patch|delete|all)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*([^)\n]{1,60})/gi;
    let m;
    while ((m = routeRe.exec(content)) !== null) {
      routes.push({ method: m[1].toUpperCase(), path: m[2], handler: m[3].trim(), file: relPath });
    }

    // Mongoose schemas
    const schemaRe = /(?:const|let|var)\s+(\w+)\s*=\s*new\s+(?:mongoose\.)?Schema\s*\(\s*\{([\s\S]*?)\}\s*(?:,|\))/g;
    while ((m = schemaRe.exec(content)) !== null) {
      const fields = [];
      const fieldRe = /^\s*([a-zA-Z_]\w*)\s*:\s*(?:\{([^}]*)\}|([A-Za-z0-9_.\[\]]+))/gm;
      let fm;
      while ((fm = fieldRe.exec(m[2])) !== null) {
        if (['type', 'required', 'default', 'ref', 'enum', 'unique', 'trim', 'timestamps'].includes(fm[1])) continue;
        let fType = 'Mixed';
        let ref = null;
        if (fm[2]) {
          const tm = /type\s*:\s*([A-Za-z0-9_.]+)/.exec(fm[2]);
          if (tm) fType = tm[1].replace('mongoose.Schema.Types.', '');
          const rm = /ref\s*:\s*['"`](\w+)['"`]/.exec(fm[2]);
          if (rm) ref = rm[1];
        } else if (fm[3]) {
          fType = fm[3].replace(/,$/, '');
        }
        fields.push({ name: fm[1], type: fType, ref });
      }
      models.push({
        name: m[1].replace(/Schema$/i, ''),
        orm: 'Mongoose',
        file: relPath,
        fields,
      });
    }

    // Key functions
    const fnRe = /(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_]\w*)\s*\(([^)]{0,60})\)/g;
    while ((m = fnRe.exec(content)) !== null) {
      functions.push({ name: m[1], params: m[2].trim(), file: relPath });
    }

    if (keySnippets.length < 3 && (routes.length > 0 || models.length > 0 || /index|server|app/i.test(name))) {
      keySnippets.push({ file: relPath, code: content.split('\n').slice(0, 22).join('\n') });
    }
  }

  const modMap = new Map();
  for (const f of files) {
    const parts = f.relPath.split('/');
    const key = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join('/') : 'root';
    if (!modMap.has(key)) modMap.set(key, { name: key, files: [], routes: [], models: [], functions: [] });
    modMap.get(key).files.push(f.relPath);
  }
  for (const r of routes) modMap.forEach((mod) => mod.files.includes(r.file) && mod.routes.push(r));
  for (const modl of models) modMap.forEach((mod) => mod.files.includes(modl.file) && mod.models.push(modl));
  for (const fn of functions) modMap.forEach((mod) => mod.files.includes(fn.file) && mod.functions.push(fn));

  const stack = new Set();
  const deps = new Set(packageJsons.flatMap((p) => [...p.dependencies, ...p.devDependencies]).map((d) => d.toLowerCase()));
  if (deps.has('react') || files.some((f) => f.ext === '.jsx' || f.ext === '.tsx')) stack.add('React');
  if (deps.has('express')) stack.add('Express.js');
  if (deps.has('mongoose') || deps.has('mongodb')) stack.add('MongoDB / Mongoose');
  if (deps.has('tailwindcss')) stack.add('Tailwind CSS');
  if (deps.has('jsonwebtoken') || deps.has('bcryptjs')) stack.add('JWT / Auth');
  if (packageJsons.length > 0) stack.add('Node.js');
  if (files.some((f) => f.ext === '.py')) stack.add('Python');

  const directoryTree = files
    .slice(0, 80)
    .map((f) => `📄 ${f.relPath}`)
    .join('\n');

  return {
    analyzedAt: new Date().toISOString(),
    projectName: nameHint || packageJsons[0]?.name || 'Uploaded Project',
    fileCount: files.length,
    directoryTree,
    files,
    readme,
    packageJsons,
    techStack: Array.from(stack),
    routes,
    models,
    functions: functions.slice(0, 40),
    modules: Array.from(modMap.values()).slice(0, 16),
    envVariables: Array.from(envVariables),
    authDetected: routes.some((r) => /auth|login|register/i.test(r.path)) || deps.has('jsonwebtoken'),
    keySnippets,
  };
}

function buildQuestions(codeFacts, explanation = {}, answers = {}) {
  const q = [
    {
      id: 'purpose',
      category: 'Purpose & Problem Statement',
      question: 'What real-world problem does this project solve, and what is its primary objective?',
      placeholder: 'e.g., Automates college hostel complaint tracking...',
    },
    {
      id: 'targetUsers',
      category: 'Target Users & Actors',
      question: 'Who are the target users/roles and what can each role do?',
      placeholder: 'e.g., Students submit requests; Wardens assign technicians.',
    },
    {
      id: 'modulesSummary',
      category: 'Module Responsibilities',
      question: `Explain the workflow across detected modules (${(codeFacts?.modules || []).slice(0, 4).map((m) => m.name).join(', ') || 'app modules'}).`,
      placeholder: 'e.g., React calls Express API routes which store data in MongoDB.',
    },
    {
      id: 'technologiesNote',
      category: 'Technologies & Constraints',
      question: `Parser detected [${(codeFacts?.techStack || []).join(', ') || 'none'}]. Any hosting or runtime notes?`,
      placeholder: 'e.g., Node 20+, MongoDB Atlas.',
    },
    {
      id: 'testingNote',
      category: 'Testing & Verification',
      question: 'What manual or automated test cases did you run?',
      placeholder: 'e.g., Tested CRUD routes and login flow in browser.',
    },
  ];
  return q.map((item) => ({
    ...item,
    answer: answers[item.id] || explanation[item.id] || '',
    answered: Boolean((answers[item.id] || explanation[item.id] || '').trim()),
  }));
}

function sanitizeId(str) {
  return String(str || 'Node').replace(/[^a-zA-Z0-9_]/g, '_').replace(/^_+/, '').slice(0, 32) || 'Node';
}

function generateDiagrams(codeFacts, explanation = {}) {
  const routes = codeFacts?.routes || [];
  const models = codeFacts?.models || [];
  const modules = codeFacts?.modules || [];
  const stack = codeFacts?.techStack || [];

  const hasFrontend = stack.some((s) => /React|Next|Vue|Tailwind/i.test(s)) || modules.some((m) => /client|frontend|pages/i.test(m.name));
  const hasBackend = routes.length > 0 || stack.some((s) => /Express|Node|Python/i.test(s));
  const hasDb = models.length > 0 || stack.some((s) => /Mongo|Prisma|SQL/i.test(s));

  const actors = (explanation.targetUsers || 'Primary User, Administrator')
    .split(/[,;.\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 32)
    .slice(0, 3);
  if (actors.length === 0) actors.push('User', 'Admin');

  // 1. Architecture Diagram
  const archLines = ['flowchart TD', '  U["End User / Browser"]'];
  if (hasFrontend) {
    archLines.push('  FE["Presentation Layer (Frontend UI)"]', '  U --> FE');
  }
  if (hasBackend) {
    archLines.push('  API["Application & REST API Layer"]');
    archLines.push(hasFrontend ? '  FE -->|"HTTP / JSON"| API' : '  U -->|"HTTP"| API');
  }
  if (hasDb) {
    archLines.push(`  DB[("Database (${models.map((m) => m.name).slice(0, 3).join(', ') || 'Store'})")]`);
    archLines.push(hasBackend ? '  API --> DB' : '  FE --> DB');
  }
  if (!hasFrontend && !hasBackend && !hasDb) {
    archLines.push('  CORE["Application Modules"]', '  U --> CORE');
  }

  // 2. Data Flow Diagram (DFD)
  const dfd = [
    'flowchart LR',
    `  EXT["${actors[0].replace(/"/g, "'")}"]`,
    '  P1(("1.0 Validate Input"))',
    '  P2(("2.0 Process Request"))',
    '  D1[("D1: Data Store")]',
    '  EXT -->|"Request"| P1',
    '  P1 -->|"Valid Data"| P2',
    '  P2 -->|"Save / Query"| D1',
    '  D1 -->|"Records"| P2',
    '  P2 -->|"Response"| EXT',
  ].join('\n');

  // 3. Use Case Diagram
  const ucItems = routes.slice(0, 5).map((r) => `${r.method} ${r.path}`);
  if (ucItems.length === 0) {
    modules.slice(0, 4).forEach((m) => ucItems.push(`Manage ${m.name}`));
  }
  if (ucItems.length === 0) ucItems.push('Use Core Application');
  const uc = [
    'flowchart LR',
    ...actors.map((a, i) => `  A${i}(["${a.replace(/"/g, "'")}"])`),
    '  subgraph System ["System Boundary"]',
    ...ucItems.map((u, i) => `    UC${i}("${u.replace(/"/g, "'")}")`),
    '  end',
    ...ucItems.map((_, i) => `  A${i === ucItems.length - 1 && actors.length > 1 ? 1 : 0} --> UC${i}`),
  ].join('\n');

  // 4. Activity Diagram
  const activity = [
    'flowchart TD',
    '  Start(["Start"]) --> Input["Submit User Input"]',
    codeFacts?.authDetected ? '  Input --> Auth{"Authenticated?"}\n  Auth -->|"No"| Login["Login Required"]\n  Auth -->|"Yes"| Valid["Validate Request"]' : '  Input --> Valid["Validate Request"]',
    '  Valid --> Exec["Execute Business Logic"]',
    hasDb ? '  Exec --> DB[("Read / Write DB")]\n  DB --> Done(["Return Output"])' : '  Exec --> Done(["Return Output"])',
  ].join('\n');

  // 5. Sequence Diagram
  const r0 = routes[0];
  const seq = [
    'sequenceDiagram',
    '  actor User',
    '  participant UI as Frontend',
    '  participant Server as Backend API',
    '  participant DB as Database',
    r0 ? `  User->>UI: Trigger ${r0.path}` : '  User->>UI: Perform action',
    r0 ? `  UI->>Server: ${r0.method} ${r0.path}` : '  UI->>Server: API Request',
    '  Server->>DB: Read / Write Record',
    '  DB-->>Server: Result',
    '  Server-->>UI: JSON Response',
  ].join('\n');

  // 6. Class Diagram
  const classLines = ['classDiagram'];
  if (models.length > 0) {
    models.slice(0, 6).forEach((m) => {
      const cls = sanitizeId(m.name);
      classLines.push(`  class ${cls} {`);
      (m.fields || []).slice(0, 6).forEach((f) => {
        classLines.push(`    +${sanitizeId(f.type || 'String')} ${sanitizeId(f.name)}`);
      });
      classLines.push('  }');
      (m.fields || []).forEach((f) => {
        if (f.ref) classLines.push(`  ${cls} --> ${sanitizeId(f.ref)} : ${sanitizeId(f.name)}`);
      });
    });
  } else {
    classLines.push('  class AppController {\n    +handleRequest()\n  }');
  }

  // 7. ER Diagram
  const erLines = ['erDiagram'];
  if (models.length > 0) {
    models.slice(0, 6).forEach((m) => {
      const entity = sanitizeId(m.name).toUpperCase();
      erLines.push(`  ${entity} {`);
      (m.fields || []).slice(0, 6).forEach((f) => {
        erLines.push(`    ${sanitizeId(f.type || 'string').toLowerCase()} ${sanitizeId(f.name)}`);
      });
      erLines.push('  }');
      (m.fields || []).forEach((f) => {
        if (f.ref) erLines.push(`  ${sanitizeId(f.ref).toUpperCase()} ||--o{ ${entity} : "${sanitizeId(f.name)}"`);
      });
    });
  } else {
    erLines.push('  ENTITY {\n    string id "TODO student to confirm"\n  }');
  }

  return {
    architecture: { title: 'System Architecture Diagram', caption: 'Figure 4.1: System Architecture Diagram', code: archLines.join('\n') },
    dfd: { title: 'Data Flow Diagram (DFD)', caption: 'Figure 4.2: Data Flow Diagram (DFD)', code: dfd },
    useCase: { title: 'Use Case Diagram', caption: 'Figure 4.3: Use Case Diagram', code: uc },
    activity: { title: 'Activity Diagram', caption: 'Figure 4.4: Activity Diagram', code: activity },
    sequence: { title: 'Sequence Diagram', caption: 'Figure 4.5: Sequence Diagram', code: seq },
    classDiagram: { title: 'Class Diagram', caption: 'Figure 4.6: Class Diagram', code: classLines.join('\n') },
    er: { title: 'Entity-Relationship (ER) Diagram', caption: 'Figure 4.7: Entity-Relationship (ER) Diagram', code: erLines.join('\n') },
  };
}

function buildHtml(project, docType, codeFacts, diagrams) {
  const exp = project.explanation || {};
  const ans = project.questionnaire?.answers || {};
  const todo = (val, label) => (val && val.trim() ? val.trim() : `TODO: student to confirm ${label}.`);
  const purpose = todo(ans.purpose || exp.purpose || exp.summary, 'project purpose and problem statement');
  const users = todo(ans.targetUsers || exp.targetUsers, 'target user roles');
  const modNote = todo(ans.modulesSummary || exp.modulesSummary, 'module workflow');
  const techNote = todo(ans.technologiesNote || exp.technologiesNote, 'deployment constraints');
  const testNote = todo(ans.testingNote || exp.testingNote, 'test results');
  const stack = (codeFacts?.techStack || []).join(', ') || 'TODO: student to confirm stack';

  const fileCount = codeFacts?.fileCount || 0;
  const routeCount = codeFacts?.routes?.length || 0;
  const modelCount = codeFacts?.models?.length || 0;
  const modCount = codeFacts?.modules?.length || 0;
  const modelNames = (codeFacts?.models || []).map((m) => m.name).join(', ') || 'application entities';
  const modNames = (codeFacts?.modules || []).slice(0, 5).map((m) => m.name).join(', ') || 'core modules';
  const routeSample = (codeFacts?.routes || []).slice(0, 4).map((r) => `${r.method} ${r.path}`).join(', ') || 'core workflows';
  const scripts = (codeFacts?.packageJsons?.[0]?.scripts && Object.entries(codeFacts.packageJsons[0].scripts)) || [];
  const envVars = codeFacts?.envVariables || [];

  const routeRows = (codeFacts?.routes || []).length
    ? codeFacts.routes.map((r) => `<tr><td><p>${escapeHtml(r.method)}</p></td><td><p>${escapeHtml(r.path)}</p></td><td><p>${escapeHtml(r.file)}</p></td></tr>`).join('')
    : '<tr><td><p>N/A</p></td><td><p>No routes detected — TODO: student to confirm</p></td><td><p>N/A</p></td></tr>';

  const modelRows = (codeFacts?.models || []).length
    ? codeFacts.models.map((m) => `<tr><td><p>${escapeHtml(m.name)}</p></td><td><p>${escapeHtml(m.orm)}</p></td><td><p>${escapeHtml((m.fields || []).map((f) => `${f.name}: ${f.type}`).join(', '))}</p></td></tr>`).join('')
    : '<tr><td><p>N/A</p></td><td><p>N/A</p></td><td><p>No schemas detected — TODO: student to confirm</p></td></tr>';

  const depRows = (codeFacts?.packageJsons || []).flatMap((p) => (p.dependencies || []).map((d) => `<tr><td><p>${escapeHtml(d)}</p></td><td><p>${escapeHtml(p.relPath)}</p></td><td><p>Runtime package</p></td></tr>`)).slice(0, 18).join('')
    || '<tr><td><p>None detected</p></td><td><p>N/A</p></td><td><p>TODO: student to confirm packages</p></td></tr>';

  const testRows = (codeFacts?.routes || []).length
    ? codeFacts.routes.slice(0, 12).map((r, i) => `<tr><td><p>TC-${String(i + 1).padStart(2, '0')}</p></td><td><p>${escapeHtml(r.method)} ${escapeHtml(r.path)}</p></td><td><p>Valid request payload</p></td><td><p>2xx JSON response</p></td><td><p>TODO: student to confirm status</p></td></tr>`).join('')
    : '<tr><td><p>TC-01</p></td><td><p>Core Flow</p></td><td><p>Standard input</p></td><td><p>Expected output</p></td><td><p>TODO: student to confirm status</p></td></tr>';

  const modBullets = (codeFacts?.modules || [])
    .map((m) => `<li><p><strong>${escapeHtml(m.name)}</strong> (${m.files.length} files): Implements ${m.routes.length} API route(s), ${m.models.length} database model(s), and ${m.functions.length} detected function(s).</p></li>`)
    .join('');

  const snippet = codeFacts?.keySnippets?.[0];
  const fig = (key) =>
    `<blockquote data-diagram-key="${key}"><p><strong>[${escapeHtml(diagrams[key]?.title || key)}]</strong></p><pre><code>${escapeHtml(diagrams[key]?.code || '')}</code></pre></blockquote><p data-caption="true">${escapeHtml(diagrams[key]?.caption || '')}</p>`;

  if (docType === 'synopsis') {
    return `
<h1>1. SYNOPSIS &amp; PROBLEM STATEMENT</h1>
<h2>1.1 Title and Problem Statement</h2>
<p>The proposed project titled "${escapeHtml(project.name)}" addresses practical challenges in manual or disconnected workflows by providing a unified, automated software platform. ${escapeHtml(purpose)} Based on static analysis of ${fileCount} source files in the repository, the application eliminates repetitive manual tracking through structured data validation, modular request handling, and centralized persistence across ${modelCount} core data entity definitions (${escapeHtml(modelNames)}).</p>
<h2>1.2 Objectives and Scope</h2>
<p>The primary objective of ${escapeHtml(project.name)} is to deliver a fast, maintainable, and user-friendly digital solution tailored for ${escapeHtml(users)}. Its operational scope covers ${modCount} functional directories (${escapeHtml(modNames)}) and ${routeCount} implemented endpoints including ${escapeHtml(routeSample)}. By decoupling presentation views from backend service handlers and database schemas, the system ensures clean extensibility for future requirements.</p>

<h1>2. METHODOLOGY &amp; SYSTEM ARCHITECTURE</h1>
<h2>2.1 Proposed Methodology &amp; Workflow</h2>
<p>The development methodology follows a layered architecture separating user-facing views, API routing, and persistent database models. ${escapeHtml(modNote)} Incoming client actions are routed through dedicated handlers, validated against schema constraints, and persisted reliably so that every stakeholder views accurate, synchronized state without data duplication.</p>
${fig('architecture')}
<h2>2.2 Technology Stack &amp; Module Plan</h2>
<p>Inspection of the repository manifests confirms the use of ${escapeHtml(stack)}. ${escapeHtml(techNote)} Each detected directory contributes a focused responsibility within the overall pipeline, ensuring clear separation of concerns between UI components, API controllers, and database schema definitions.</p>
<table><thead><tr><th><p>Package</p></th><th><p>Manifest</p></th><th><p>Role</p></th></tr></thead><tbody>${depRows}</tbody></table>
<p data-caption="true">Table 2.1: Core Project Dependencies</p>
<ul>${modBullets || '<li><p>TODO: student to confirm modules</p></li>'}</ul>

<h1>3. EXPECTED OUTCOMES</h1>
<h2>3.1 Outcomes &amp; Conclusion</h2>
<p>Upon completion and deployment, ${escapeHtml(project.name)} provides measurable improvements in response consistency, auditability, and ease of use across all target user roles (${escapeHtml(users)}). ${escapeHtml(testNote)} All core operations detected in the codebase are structured for straightforward verification during committee evaluation.</p>
`.trim();
  }

  if (docType === 'srs') {
    return `
<h1>1. INTRODUCTION</h1>
<h2>1.1 Purpose</h2>
<p>This Software Requirement Specification (SRS) defines the complete functional, interface, data, and non-functional requirements for ${escapeHtml(project.name)}. ${escapeHtml(purpose)} Every requirement documented in this specification is traced directly to the source files, API endpoints, and schema definitions observed in the repository so reviewers and developers share an accurate baseline.</p>
<h2>1.2 Scope</h2>
<p>The scope of ${escapeHtml(project.name)} encompasses ${fileCount} analyzed source files organized into ${modCount} modules (${escapeHtml(modNames)}). The system implements ${routeCount} endpoints (${escapeHtml(routeSample)}) and persists records across ${modelCount} data models (${escapeHtml(modelNames)}) built on ${escapeHtml(stack)}.</p>
<h2>1.3 User Classes and Characteristics</h2>
<p>The platform is designed around distinct stakeholder responsibilities: ${escapeHtml(users)}. Each user class interacts with dedicated interface workflows and API endpoints tailored to their operational permissions, ensuring sensitive actions remain cleanly separated.</p>

<h1>2. OVERALL DESCRIPTION &amp; USE CASES</h1>
<h2>2.1 Product Perspective &amp; Workflow</h2>
<p>${escapeHtml(project.name)} operates as a cohesive application structured around ${escapeHtml(stack)}. ${escapeHtml(modNote)} Client requests originate from the user interface, pass through route handlers for validation and authentication checks where configured, and interact with structured database models before returning normalized responses.</p>
${fig('useCase')}

<h1>3. FUNCTIONAL &amp; DATA REQUIREMENTS</h1>
<h2>3.1 Functional Requirements (API Capabilities)</h2>
<p>The system's functional requirements correspond directly to the ${routeCount} route handlers implemented in the codebase. Each endpoint accepts structured input parameters, executes domain logic within its corresponding module, and returns deterministic status codes and payloads as summarized in Table 3.1.</p>
<table><thead><tr><th><p>Method</p></th><th><p>Endpoint</p></th><th><p>Source File</p></th></tr></thead><tbody>${routeRows}</tbody></table>
<p data-caption="true">Table 3.1: Extracted API Endpoints &amp; Functional Capabilities</p>
<h2>3.2 Database &amp; External Interface Requirements</h2>
<p>Persistent storage is governed by ${modelCount} schema definition(s) (${escapeHtml(modelNames)}). Table 3.2 details each entity, its ORM or database engine, and its parsed fields, while Figure 4.7 illustrates the Entity-Relationship structure.</p>
<table><thead><tr><th><p>Model</p></th><th><p>ORM</p></th><th><p>Fields</p></th></tr></thead><tbody>${modelRows}</tbody></table>
<p data-caption="true">Table 3.2: Database Entities &amp; Schema Fields</p>
${fig('er')}

<h1>4. NON-FUNCTIONAL REQUIREMENTS</h1>
<h2>4.1 Performance, Security &amp; Maintainability</h2>
<p>Non-functional quality attributes focus on responsiveness, access security, and modular maintainability across ${escapeHtml(stack)}. ${codeFacts?.authDetected ? 'Authentication routes or token/hashing dependencies were verified in the codebase to protect restricted operations.' : 'No explicit authentication middleware was statically detected; TODO: student to confirm security requirements.'} ${escapeHtml(techNote)}</p>
`.trim();
  }

  if (docType === 'sds') {
    return `
<h1>1. DESIGN OVERVIEW &amp; SYSTEM ARCHITECTURE</h1>
<h2>1.1 Architectural Design</h2>
<p>This Software Design Specification (SDS) translates the requirements of ${escapeHtml(project.name)} into concrete architectural layers, data flows, UML models, and module-level designs. Built with ${escapeHtml(stack)}, the system distributes responsibilities across ${modCount} directories (${escapeHtml(modNames)}). ${escapeHtml(modNote)}</p>
${fig('architecture')}

<h1>2. DATA FLOW &amp; UML INTERACTION DESIGN</h1>
<h2>2.1 Data Flow &amp; Activity Modeling</h2>
<p>Data flows sequentially from user input through validation, business processing, and database persistence, minimizing tight coupling between layers. Figures 4.2 and 4.4 visualize how requests enter the application boundary, undergo validation checks, and update underlying data stores cleanly.</p>
${fig('dfd')}
${fig('activity')}
<h2>2.2 Sequence &amp; Class Design</h2>
<p>Runtime interactions between the client interface, backend controllers, and database layer are modeled in the Sequence Diagram below, while the Class Diagram captures the static attributes and references extracted from ${modelCount} entity model(s) (${escapeHtml(modelNames)}).</p>
${fig('sequence')}
${fig('classDiagram')}

<h1>3. DATABASE &amp; MODULE-LEVEL DESIGN</h1>
<h2>3.1 Entity-Relationship &amp; Schema Design</h2>
<p>The database layer structures application state into normalized entities (${escapeHtml(modelNames)}) with explicit field types and references where defined. Table 3.1 lists every parsed model alongside Figure 4.7 showing entity cardinality.</p>
<table><thead><tr><th><p>Model</p></th><th><p>ORM</p></th><th><p>Fields</p></th></tr></thead><tbody>${modelRows}</tbody></table>
<p data-caption="true">Table 3.1: Database Schema Specifications</p>
${fig('er')}
<h2>3.2 Component &amp; Module Design</h2>
<p>Each source directory implements a focused set of routes, models, or UI components across ${fileCount} analyzed source files. Below is the module-by-module design breakdown derived directly from the repository structure.</p>
<ul>${modBullets || '<li><p>TODO: student to confirm modules</p></li>'}</ul>
${snippet ? `<h3>3.2.1 Representative Code Module (${escapeHtml(snippet.file)})</h3><pre><code>${escapeHtml(snippet.code)}</code></pre><p data-caption="true">Listing 3.1: Source excerpt from ${escapeHtml(snippet.file)}</p>` : ''}
`.trim();
  }

  if (docType === 'user-manual') {
    return `
<h1>1. SYSTEM OVERVIEW &amp; INSTALLATION</h1>
<h2>1.1 Prerequisites &amp; System Setup</h2>
<p>This User Manual provides step-by-step instructions to configure, launch, and operate ${escapeHtml(project.name)}. The application runs on ${escapeHtml(stack)}. ${escapeHtml(techNote)} Before starting the application locally, ensure the required runtime environment and database services are installed and accessible on your machine.</p>
<h2>1.2 Environment Configuration</h2>
<p>${envVars.length > 0 ? `Create a .env configuration file in the project root and populate the environment keys discovered in .env.example: ${escapeHtml(envVars.join(', '))}. Keeping sensitive keys and database URIs in environment variables ensures secure deployment.` : 'No .env.example file was detected in the repository. TODO: student to confirm required environment variables (such as database connection strings, ports, or API keys) needed before running the application.'}</p>
<h2>1.3 Running the Application</h2>
<p>After installing project dependencies, launch the application using the scripts defined in package.json. The commands below were extracted directly from the repository manifest for starting development or production modes.</p>
<pre><code>${escapeHtml(scripts.length > 0 ? scripts.map(([k, v]) => `npm run ${k}   # ${v}`).join('\n') : '# TODO: student to confirm startup commands')}</code></pre>
<p data-caption="true">Listing 1.1: Package Scripts from package.json</p>

<h1>2. USER ROLES &amp; WORKFLOWS</h1>
<h2>2.1 Role-Based Operation Guide</h2>
<p>${escapeHtml(project.name)} supports operations tailored to its target user groups: ${escapeHtml(users)}. ${escapeHtml(modNote)} Users interact with the application through intuitive views that trigger underlying API endpoints (${escapeHtml(routeSample)}) and display immediate status feedback.</p>
${fig('useCase')}
<h2>2.2 Troubleshooting &amp; Endpoint Reference</h2>
<p>If the application fails to connect to the database or API server, verify that environment variables match your service URIs and confirm that required ports are free. Review console logs for validation messages if form submissions fail, and consult Table 2.1 for active endpoint paths.</p>
<table><thead><tr><th><p>Method</p></th><th><p>Endpoint</p></th><th><p>Source File</p></th></tr></thead><tbody>${routeRows}</tbody></table>
<p data-caption="true">Table 2.1: Application Endpoint Reference</p>
`.trim();
  }

  if (docType === 'test-cases') {
    return `
<h1>1. TEST STRATEGY &amp; OBJECTIVES</h1>
<h2>1.1 Testing Scope &amp; Approach</h2>
<p>This Test Cases document outlines the verification plan for ${escapeHtml(project.name)} across ${routeCount} detected API endpoints and ${modelCount} database models. ${escapeHtml(testNote)} Testing combines functional black-box checks on user inputs and responses with white-box verification of internal validation branches, schema constraints, and error handling paths.</p>

<h1>2. SYSTEM TEST CASE MATRIX</h1>
<h2>2.1 Functional &amp; Endpoint Test Cases</h2>
<p>Table 2.1 enumerates concrete test cases derived directly from the routes implemented in the repository. Each test specifies the target endpoint or feature, sample input conditions, expected system behavior, and an execution status field to be confirmed after test runs.</p>
<table><thead><tr><th><p>Test ID</p></th><th><p>Target Feature</p></th><th><p>Input</p></th><th><p>Expected</p></th><th><p>Status</p></th></tr></thead><tbody>${testRows}</tbody></table>
<p data-caption="true">Table 2.1: Grounded System Test Case Matrix</p>
<h2>2.2 Black Box &amp; White Box Coverage</h2>
<p>Black-box testing evaluates end-to-end user journeys, form validation errors, and HTTP response codes without assuming internal code structure, whereas white-box testing verifies conditional branches, database query execution, and edge-case exception handling inside ${escapeHtml(modNames)}. TODO: student to confirm final observed test pass counts.</p>
`.trim();
  }

  if (docType === 'viva-notes') {
    return `
<h1>1. PRESENTATION &amp; DEMO WALKTHROUGH</h1>
<h2>1.1 Project Pitch &amp; Speaker Script</h2>
<p>During the viva or project presentation, introduce ${escapeHtml(project.name)} by stating the real-world problem it solves and who benefits from it. ${escapeHtml(purpose)} Explain that the system is built using ${escapeHtml(stack)} across ${fileCount} source files and ${modCount} modules, serving ${escapeHtml(users)} through ${routeCount} structured endpoints and ${modelCount} database schemas.</p>
${fig('architecture')}

<h1>2. EXPECTED VIVA QUESTIONS &amp; ANSWERS</h1>
<h2>2.1 Why did you choose this technology stack?</h2>
<p>We selected ${escapeHtml(stack)} because it enables rapid modular development, clean JSON communication between frontend views and backend routes, and flexible schema modeling. ${escapeHtml(techNote)} Using a unified architecture also simplifies testing, deployment, and long-term maintenance.</p>
<h2>2.2 How do requests flow from UI to database?</h2>
<p>When a user triggers an action in the interface, the client issues an HTTP request to one of the ${routeCount} backend endpoints (such as ${escapeHtml(routeSample)}). ${escapeHtml(modNote)} The controller validates inputs, queries or updates the database models (${escapeHtml(modelNames)}), and returns a structured response reflected immediately in the UI.</p>
${fig('sequence')}
<h2>2.3 How did you test and what are future limitations?</h2>
<p>${escapeHtml(testNote)} While the core workflows implemented in ${escapeHtml(modNames)} work reliably, future improvements can expand automated regression test coverage, add analytics dashboards, and harden production scalability. TODO: student to confirm any project-specific limitations before viva.</p>
`.trim();
  }

  if (docType === 'readme') {
    return `
<h1>1. ${escapeHtml(project.name.toUpperCase())} — README</h1>
<h2>1.1 Overview</h2>
<p>${escapeHtml(project.name)} is an application built with ${escapeHtml(stack)} across ${fileCount} source files. ${escapeHtml(purpose)} It organizes functionality into ${modCount} directories (${escapeHtml(modNames)}) and serves ${escapeHtml(users)}.</p>
<h2>1.2 Tech Stack &amp; Setup</h2>
<p>Core technologies detected in the project include ${escapeHtml(stack)}. ${escapeHtml(techNote)} Install dependencies and execute the package scripts below to run the project locally.</p>
<pre><code>${escapeHtml(scripts.length > 0 ? scripts.map(([k, v]) => `npm run ${k}   # ${v}`).join('\n') : 'npm install\nnpm start')}</code></pre>
<p data-caption="true">Listing 1.1: Run Commands</p>
<h2>1.3 Repository Structure</h2>
<pre><code>${escapeHtml(codeFacts?.directoryTree || 'Directory tree unavailable.')}</code></pre>
<p data-caption="true">Listing 1.2: Project Directory Tree</p>
<h2>1.4 API Endpoints &amp; Models</h2>
<p>The backend exposes ${routeCount} route(s) backed by ${modelCount} data schema(s) (${escapeHtml(modelNames)}) summarized in Table 1.1.</p>
<table><thead><tr><th><p>Method</p></th><th><p>Endpoint</p></th><th><p>Source File</p></th></tr></thead><tbody>${routeRows}</tbody></table>
<p data-caption="true">Table 1.1: Detected API Endpoints</p>
`.trim();
  }

  if (docType === 'ppt') {
    return `
<h1>1. SLIDE 1–3: TITLE, PROBLEM &amp; PROPOSED SYSTEM</h1>
<h2>Slide 1 — Title &amp; Project Overview</h2>
<p>Title: ${escapeHtml(project.name)}. Prepared by ${escapeHtml(project.ownerName || 'Student')} (${escapeHtml(project.rollNumber || 'Roll No')}) under ${escapeHtml(project.guideName || 'Faculty Guide')} at ${escapeHtml(project.institution || 'Institution')}. This presentation summarizes the problem context, architecture, UML/ER design, implementation, and testing results verified from ${fileCount} source files.</p>
<h2>Slide 2 — Problem Statement &amp; Objectives</h2>
<p>${escapeHtml(purpose)} Key objectives include automating manual workflows for ${escapeHtml(users)}, centralizing records across ${modelCount} structured schema models (${escapeHtml(modelNames)}), and providing a responsive, easy-to-use interface.</p>
<h2>Slide 3 — Existing vs Proposed System</h2>
<p>Traditional manual processes suffer from scattered data and slow turnaround. ${escapeHtml(project.name)} introduces a unified platform using ${escapeHtml(stack)} with ${routeCount} dedicated endpoints (${escapeHtml(routeSample)}) for reliable tracking and validation.</p>

<h1>2. SLIDE 4–7: ARCHITECTURE, UML &amp; DATABASE DESIGN</h1>
<h2>Slide 4 — System Architecture</h2>
<p>${escapeHtml(modNote)} Figure 4.1 shows how the frontend presentation layer communicates with backend API modules and database storage.</p>
${fig('architecture')}
<h2>Slide 5 — Use Case &amp; Sequence Flow</h2>
<p>Actors (${escapeHtml(users)}) interact with system features mapped in the Use Case and Sequence diagrams below.</p>
${fig('useCase')}
${fig('sequence')}
<h2>Slide 6 — Database Design &amp; ER Diagram</h2>
<p>Data persistence is organized across ${modelCount} entity model(s) (${escapeHtml(modelNames)}) as illustrated in Figure 4.7.</p>
${fig('er')}

<h1>3. SLIDE 8–10: IMPLEMENTATION, TESTING &amp; CONCLUSION</h1>
<h2>Slide 8 — Key Modules &amp; Endpoints</h2>
<table><thead><tr><th><p>Method</p></th><th><p>Endpoint</p></th><th><p>Source File</p></th></tr></thead><tbody>${routeRows}</tbody></table>
<p data-caption="true">Table 3.1: Implemented API Routes</p>
<h2>Slide 9 — Testing &amp; Results</h2>
<p>${escapeHtml(testNote)} All detected endpoints and validation flows were reviewed for reliable operation.</p>
<h2>Slide 10 — Conclusion &amp; Future Scope</h2>
<p>${escapeHtml(project.name)} fulfills its core goals with clean modular architecture. Future enhancements include expanded automated test coverage, analytics dashboards, and cloud CI/CD deployment.</p>
`.trim();
  }

  // Employee Document Types
  const empMeta = EMPLOYEE_DOC_TYPES.find((d) => d.id === docType);
  if (empMeta) {
    return `
<h1>1. ${escapeHtml(empMeta.name.toUpperCase())}</h1>
<h2>1.1 Executive Context</h2>
<p>This ${escapeHtml(empMeta.name)} covers ${escapeHtml(project.name)} (${escapeHtml(stack)}). ${escapeHtml(purpose)} Prepared for internal engineering alignment, stakeholder visibility, and structured execution tracking across ${fileCount} analyzed source files and ${modCount} codebase modules.</p>
<h2>1.2 Technical &amp; Operational Details</h2>
<p>${escapeHtml(modNote)} ${escapeHtml(techNote)} Key endpoints (${escapeHtml(routeSample)}) and data models (${escapeHtml(modelNames)}) provide the factual technical baseline for this document.</p>
<table><thead><tr><th><p>Attribute</p></th><th><p>Details</p></th></tr></thead><tbody><tr><td><p>Document Type</p></td><td><p>${escapeHtml(empMeta.name)}</p></td></tr><tr><td><p>Project</p></td><td><p>${escapeHtml(project.name)}</p></td></tr><tr><td><p>Tech Stack</p></td><td><p>${escapeHtml(stack)}</p></td></tr><tr><td><p>Approval / Next Step</p></td><td><p>TODO: confirm sign-off and milestone dates</p></td></tr></tbody></table>
<p data-caption="true">Table 1.1: ${escapeHtml(empMeta.name)} Summary</p>
`.trim();
  }

  // Default: Comprehensive 10-Chapter Academic Project Report (matching Page 11 reference)
  return `
<h1>1. INTRODUCTION</h1>
<h2>1.1 Introduction to the Project</h2>
<p>${escapeHtml(project.name)} is a modern software application engineered using ${escapeHtml(stack)} and analyzed directly from its ${fileCount} source files. ${escapeHtml(purpose)} By combining structured user interfaces with dedicated application logic across ${modCount} modules (${escapeHtml(modNames)}), the platform streamlines day-to-day operations and ensures consistent, reliable record management for all users.</p>
<h2>1.2 Background</h2>
<p>In many academic and organizational environments, routine workflows still rely on disconnected spreadsheets, paper registers, or ad-hoc messaging tools that make tracking status and accountability difficult. ${escapeHtml(project.name)} was conceived to bridge this gap by centralizing data capture, validation, and retrieval into a single web-accessible architecture powered by ${escapeHtml(stack)}. TODO: student to confirm additional domain background references if required by your department.</p>
<h2>1.3 Objective of the Project</h2>
<p>The primary objective of ${escapeHtml(project.name)} is to deliver a dependable, maintainable, and intuitive digital system that solves the core operational problem accurately. ${escapeHtml(purpose)} Specifically, the project aims to expose clean application endpoints (${routeCount} route(s) including ${escapeHtml(routeSample)}), enforce structured data integrity across ${modelCount} database model(s) (${escapeHtml(modelNames)}), and reduce manual effort for ${escapeHtml(users)}.</p>
<h2>1.4 Scope of the Project</h2>
<p>The functional scope of this implementation covers end-to-end workflows tailored for ${escapeHtml(users)}. Codebase inspection confirms ${modCount} modular directories implementing user-facing screens, request handlers, and persistence schemas. While the current release focuses on the core functional workflows verified in the repository, its layered architecture allows additional roles, notifications, and reporting extensions to be added cleanly.</p>
<h2>1.5 Organization of the Report</h2>
<p>This report is organized into ten chapters to provide a systematic walkthrough of the project lifecycle. Chapter 1 introduces the problem context, objectives, and scope. Chapter 2 compares existing approaches with the proposed system. Chapter 3 details software requirement analysis and module descriptions. Chapter 4 presents system design with inline Architecture, DFD, UML, and ER diagrams. Chapters 5 and 6 cover hardware/software requirements and coding details, while Chapters 7 through 10 document testing, output screenshots, conclusion, future scope, and references.</p>

<h1>2. LITERATURE SURVEY</h1>
<h2>2.1 Existing System</h2>
<p>Existing solutions for managing these workflows typically depend on manual logbooks, static forms, or fragmented legacy tools without unified database synchronization. In such setups, users must coordinate updates manually, making it hard to verify current status, enforce validation rules, or retrieve historical records quickly. TODO: student to confirm specific existing systems or literature papers reviewed in your survey.</p>
<h2>2.2 Disadvantages of Existing System</h2>
<p>Manual and disconnected workflows suffer from duplicated records, inconsistent formatting, delayed status visibility, and high administrative overhead. Without centralized schema validation or role-aware access paths, errors frequently propagate undetected and auditing past actions becomes time-consuming. These limitations motivate the transition to an automated, database-backed application.</p>
<h2>2.3 Proposed System</h2>
<p>To overcome the shortcomings of existing approaches, ${escapeHtml(project.name)} introduces a cohesive full-stack architecture built on ${escapeHtml(stack)}. ${escapeHtml(modNote)} Every user interaction is routed through dedicated endpoints (${escapeHtml(routeSample)}) and validated against ${modelCount} structured database schema(s) (${escapeHtml(modelNames)}), guaranteeing real-time consistency across all connected roles (${escapeHtml(users)}).</p>
<h2>2.4 Advantages of Proposed System</h2>
<p>The proposed system delivers centralized persistence, rapid response times, structured validation, and clear role separation across ${modCount} codebase modules. Because data is stored in well-defined models (${escapeHtml(modelNames)}) and accessed via standardized endpoints, stakeholders gain immediate accuracy, reduced manual workload, and an extensible foundation for future enhancements.</p>

<h1>3. SOFTWARE REQUIREMENT ANALYSIS</h1>
<h2>3.1 Problem Definition</h2>
<p>The core problem addressed by ${escapeHtml(project.name)} is the lack of a unified, verifiable digital workflow for ${escapeHtml(users)}. ${escapeHtml(purpose)} Solving this requires capturing structured user inputs, routing operations reliably across backend services, and persisting state cleanly so that every authorized actor sees accurate, up-to-date information.</p>
<h2>3.2 Functional Requirements</h2>
<p>Functional requirements specify the exact operations and services the software must provide to users. Based directly on static analysis of the repository, ${escapeHtml(project.name)} fulfills its functional requirements through ${routeCount} implemented API endpoints and route handlers listed in Table 3.1.</p>
<table><thead><tr><th><p>Method</p></th><th><p>Endpoint</p></th><th><p>Source File</p></th></tr></thead><tbody>${routeRows}</tbody></table>
<p data-caption="true">Table 3.1: Functional Requirements Derived from API Endpoints</p>
<h2>3.3 Non-Functional Requirements</h2>
<p>Non-functional requirements ensure the system remains secure, reliable, responsive, and maintainable under regular operation. ${codeFacts?.authDetected ? 'Authentication endpoints and token/password libraries were detected in the repository to safeguard protected routes.' : 'Security policies and access controls should be confirmed for production deployment (TODO: student to confirm auth requirements).'} Separating the codebase into ${modCount} focused directories further supports long-term maintainability and rapid debugging.</p>
<h2>3.4 System Requirements</h2>
<p>From a system perspective, ${escapeHtml(project.name)} relies on ${escapeHtml(stack)} to coordinate client presentation, server-side request processing, and persistent storage. ${escapeHtml(techNote)} All runtime dependencies are declared explicitly in the repository manifests so the environment can be reproduced consistently across machines.</p>
<h2>3.5 Modules Description</h2>
<p>The architecture of ${escapeHtml(project.name)} is partitioned into ${modCount} logical modules (${escapeHtml(modNames)}) so that UI components, API routes, and database schemas evolve independently. Each module summarized below was derived directly from the files, routes, and models present in the repository.</p>
<ul>${modBullets || '<li><p>TODO: student to confirm modules</p></li>'}</ul>

<h1>4. SYSTEM DESIGN</h1>
<h2>4.1 System Architecture</h2>
<p>The system architecture of ${escapeHtml(project.name)} follows a modular multi-tier pattern separating the client presentation layer, application API layer, and persistent database layer. ${escapeHtml(modNote)} Figure 4.1 illustrates how user requests flow from the browser through backend modules to the database.</p>
${fig('architecture')}
<h2>4.2 Data Flow Diagram</h2>
<p>The Data Flow Diagram (DFD) models how information enters the system from external entities (${escapeHtml(users)}), passes through input validation and core processing transformations, and interacts with the persistent data store. Figure 4.2 depicts the primary data pathways identified across the implemented modules.</p>
${fig('dfd')}
<h2>4.3 UML Diagrams</h2>
<p>Unified Modeling Language (UML) diagrams provide standardized structural and behavioral views of ${escapeHtml(project.name)}. Subsections 4.3.1 through 4.3.3 present the Use Case, Activity, Sequence, and Class diagrams generated directly from the parsed roles, routes, and data models.</p>
<h3>4.3.1 Use Case Diagram</h3>
<p>The Use Case Diagram in Figure 4.3 captures the functional interactions between external actors (${escapeHtml(users)}) and the core capabilities exposed within the system boundary, including ${escapeHtml(routeSample)}.</p>
${fig('useCase')}
<h3>4.3.2 Activity and Sequence Diagram</h3>
<p>Figures 4.4 and 4.5 detail the step-by-step control flow and chronological message exchanges between the user, frontend interface, backend API server, and database during primary operations.</p>
${fig('activity')}
${fig('sequence')}
<h3>4.3.3 Class Diagram</h3>
<p>Figure 4.6 illustrates the static object/entity structure and field associations extracted from the repository's ${modelCount} schema model(s) (${escapeHtml(modelNames)}).</p>
${fig('classDiagram')}
<h2>4.4 Database Design</h2>
<p>Database design organizes persistent application records into structured collections or tables with explicit field types and relational references. Table 4.1 summarizes every data model extracted from the codebase along with its ORM/engine and attributes.</p>
<table><thead><tr><th><p>Model</p></th><th><p>ORM</p></th><th><p>Fields</p></th></tr></thead><tbody>${modelRows}</tbody></table>
<p data-caption="true">Table 4.1: Database Schema Specifications</p>
<h2>4.5 ER Diagram</h2>
<p>The Entity-Relationship (ER) Diagram in Figure 4.7 visualizes the entities (${escapeHtml(modelNames)}), their attributes, and the cardinality relationships linking records across the database.</p>
${fig('er')}

<h1>5. SOFTWARE AND HARDWARE REQUIREMENTS</h1>
<h2>5.1 Hardware Requirements</h2>
<p>To develop, build, and run ${escapeHtml(project.name)} smoothly during demonstration and regular usage, a standard modern workstation or server environment is sufficient. Table 5.1 outlines the recommended minimum hardware specifications.</p>
<table><thead><tr><th><p>Component</p></th><th><p>Minimum Specification</p></th></tr></thead><tbody><tr><td><p>Processor</p></td><td><p>Intel Core i3 / Ryzen 3 or higher (TODO: student to confirm)</p></td></tr><tr><td><p>RAM</p></td><td><p>4 GB minimum (8 GB recommended)</p></td></tr><tr><td><p>Storage</p></td><td><p>10 GB available space</p></td></tr></tbody></table>
<p data-caption="true">Table 5.1: Hardware Requirements</p>
<h2>5.2 Software Requirements</h2>
<p>The software environment encompasses the runtime frameworks, libraries, and database drivers declared in the project repository (${escapeHtml(stack)}). Table 5.2 lists the parsed runtime packages and their manifest sources.</p>
<table><thead><tr><th><p>Package / Dependency</p></th><th><p>Manifest</p></th><th><p>Role</p></th></tr></thead><tbody>${depRows}</tbody></table>
<p data-caption="true">Table 5.2: Software Dependencies</p>

<h1>6. CODING</h1>
<h2>6.1 Technologies Used</h2>
<p>${escapeHtml(project.name)} is implemented using ${escapeHtml(stack)}, combining responsive frontend rendering with structured backend API routing and database persistence. ${escapeHtml(techNote)} Using well-supported ecosystem packages ensures predictable builds and straightforward maintenance.</p>
<h2>6.2 Module Implementation</h2>
<p>The codebase consists of ${fileCount} analyzed source files arranged hierarchically across ${modCount} directories. Listing 6.1 displays the repository tree, followed by factual summaries of what each module implements.</p>
${codeFacts?.directoryTree ? `<pre><code>${escapeHtml(codeFacts.directoryTree)}</code></pre><p data-caption="true">Listing 6.1: Repository Directory Structure</p>` : ''}
<ul>${modBullets || '<li><p>TODO: student to confirm module implementation</p></li>'}</ul>
<h2>6.3 Code Explanation</h2>
<p>${snippet ? `Representative source logic from ${escapeHtml(snippet.file)} is shown in Listing 6.2. The module initializes dependencies, configures request or data handlers, and exports clean interfaces consumed by neighboring layers of ${escapeHtml(project.name)}.` : `Core modules coordinate input parsing, validation, and database persistence across ${escapeHtml(modNames)}. TODO: student to confirm representative code excerpt.`}</p>
${snippet ? `<pre><code>${escapeHtml(snippet.code)}</code></pre><p data-caption="true">Listing 6.2: Representative Source Code (${escapeHtml(snippet.file)})</p>` : ''}

<h1>7. TESTING</h1>
<h2>7.1 Testing Objectives</h2>
<p>The primary objective of software testing for ${escapeHtml(project.name)} is to verify that all implemented endpoints, data schemas, and user workflows operate reliably without unhandled errors. ${escapeHtml(testNote)} Systematic testing confirms both expected success paths and proper rejection of malformed or unauthorized inputs.</p>
<h2>7.2 Test Cases</h2>
<p>Table 7.1 presents a structured test case matrix covering the ${routeCount} detected API endpoints and core application flows. Each row defines the target feature, input conditions, expected response, and a status column for student verification.</p>
<table><thead><tr><th><p>Test ID</p></th><th><p>Target Feature</p></th><th><p>Input</p></th><th><p>Expected</p></th><th><p>Status</p></th></tr></thead><tbody>${testRows}</tbody></table>
<p data-caption="true">Table 7.1: System Test Cases</p>
<h2>7.3 Black Box Testing</h2>
<p>Black-box testing evaluates ${escapeHtml(project.name)} strictly through its external interfaces—such as UI forms, buttons, and HTTP endpoints—without inspecting internal implementation branches. Valid inputs, boundary cases, and invalid payloads are submitted to verify accurate feedback messages and status codes. TODO: student to confirm observed UI black-box test results.</p>
<h2>7.4 White Box Testing</h2>
<p>White-box testing inspects internal control flow, conditional validation branches, middleware execution, and database query logic within ${escapeHtml(modNames)}. Reviewing these internal paths ensures edge conditions such as missing parameters or database errors are handled gracefully without crashing the server.</p>
<h2>7.5 Testing Results</h2>
<p>${escapeHtml(testNote)} All statically identified routes and schema definitions align cleanly with the application architecture, and any remaining test execution logs should be finalized in Table 7.1 prior to submission.</p>

<h1>8. OUTPUT SCREENSHOTS</h1>
<p>This chapter is reserved for capturing actual runtime screenshots of ${escapeHtml(project.name)} in operation, such as the home dashboard, authentication screen, core workflow forms, and database/API output views. TODO: student to confirm and attach application screenshots with figure captions prior to final submission.</p>

<h1>9. CONCLUSION</h1>
<p>${escapeHtml(project.name)} successfully delivers an integrated software solution built on ${escapeHtml(stack)} across ${fileCount} analyzed source files. By combining structured user workflows for ${escapeHtml(users)} with ${routeCount} endpoints and ${modelCount} database models (${escapeHtml(modelNames)}), the system addresses its core problem reliably and maintains a clean, modular codebase ready for academic evaluation.</p>

<h1>10. FUTURE SCOPE</h1>
<h2>10.1 Enhancements</h2>
<p>Future iterations of ${escapeHtml(project.name)} can introduce automated notification pipelines, role-based analytics dashboards, richer search/filtering, and mobile-first progressive web support. Expanding automated end-to-end test suites will further strengthen confidence during continuous feature updates. TODO: student to confirm any domain-specific future enhancements.</p>
<h2>10.2 Recommendations</h2>
<p>For production deployment, it is recommended to enforce environment-based secret management, configure automated database backups, enable centralized error logging, and set up CI/CD checks on every repository push so code quality and documentation remain synchronized.</p>

<h1>REFERENCES / BIBLIOGRAPHY</h1>
<ul><li><p>Official framework and package documentation referenced in package.json (${escapeHtml(stack)}).</p></li><li><p>IEEE Recommended Practice for Software Requirements Specifications (IEEE Std 830).</p></li><li><p>TODO: student to confirm specific textbooks, research papers, or web articles referenced.</p></li></ul>
`.trim();
}

function buildSampleProjectEntries() {
  return [
    {
      relPath: 'package.json',
      content: JSON.stringify({
        name: 'campus-hostel-portal',
        version: '1.0.0',
        scripts: { dev: 'node server/index.js' },
        dependencies: { express: '^4.19.2', mongoose: '^8.4.0', jsonwebtoken: '^9.0.2', react: '^18.3.1', tailwindcss: '^3.4.4' },
      }),
    },
    { relPath: 'README.md', content: '# Campus Hostel Portal\nMERN stack hostel complaint and room allocation system.' },
    {
      relPath: 'server/models/User.js',
      content: `const UserSchema = new mongoose.Schema({ name: { type: String, required: true }, email: { type: String, required: true }, role: { type: String } });`,
    },
    {
      relPath: 'server/models/Complaint.js',
      content: `const ComplaintSchema = new mongoose.Schema({ title: { type: String, required: true }, status: { type: String }, studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' } });`,
    },
    {
      relPath: 'server/routes/authRoutes.js',
      content: `router.post('/api/auth/register', registerUser);\nrouter.post('/api/auth/login', loginUser);`,
    },
    {
      relPath: 'server/routes/complaintRoutes.js',
      content: `router.get('/api/complaints', listComplaints);\nrouter.post('/api/complaints', createComplaint);\nrouter.patch('/api/complaints/:id/assign', assignTechnician);`,
    },
    {
      relPath: 'client/src/pages/Dashboard.jsx',
      content: `export function Dashboard() { return null; }`,
    },
  ];
}

function parseHtmlForExport(html = '') {
  const blocks = [];
  const tokenRegex = /<(h1|h2|h3|ul|ol|table|pre|blockquote|p)([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = tokenRegex.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const inner = m[3] || '';
    if (tag === 'h1') blocks.push({ type: 'chapter', text: stripTags(inner).toUpperCase() });
    else if (tag === 'h2') blocks.push({ type: 'section', text: stripTags(inner) });
    else if (tag === 'h3') blocks.push({ type: 'subsection', text: stripTags(inner) });
    else if (tag === 'p') {
      const text = stripTags(inner);
      if (!text) continue;
      const isCaption = /data-caption\s*=\s*["']true["']/i.test(attrs) || /^(Figure|Table|Listing)\s+\d+/i.test(text);
      blocks.push({ type: isCaption ? 'caption' : 'paragraph', text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = [];
      const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let li;
      while ((li = liRe.exec(inner)) !== null) items.push(stripTags(li[1]));
      if (items.length) blocks.push({ type: 'bullets', items });
    } else if (tag === 'pre') {
      blocks.push({ type: 'code', code: decodeHtml(inner.replace(/<\/?code[^>]*>/gi, '')).trim() });
    } else if (tag === 'blockquote') {
      const keyMatch = /data-diagram-key\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const codeMatch = /<code[^>]*>([\s\S]*?)<\/code>/i.exec(inner);
      const mermaidCode = codeMatch ? decodeHtml(codeMatch[1]).trim() : '';
      if (keyMatch || mermaidCode) {
        blocks.push({ type: 'figure', diagramKey: keyMatch?.[1] || 'diagram', mermaid: mermaidCode });
      } else {
        blocks.push({ type: 'code', code: stripTags(inner) });
      }
    } else if (tag === 'table') {
      const rows = [];
      const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
      let tr;
      while ((tr = trRe.exec(inner)) !== null) {
        const cells = [];
        const cRe = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
        let c;
        while ((c = cRe.exec(tr[1])) !== null) cells.push(stripTags(c[2]));
        if (cells.length) rows.push(cells);
      }
      if (rows.length) blocks.push({ type: 'table', headers: rows[0], rows: rows.slice(1) });
    }
  }
  return blocks;
}

async function renderMermaidSvgSafe(code, idx = 0) {
  if (!code) return null;
  try {
    const id = `docuhub_mmd_${Date.now()}_${idx}`;
    const { svg } = await mermaid.render(id, code);
    return svg;
  } catch {
    return null;
  }
}

async function svgToPngUint8Array(svg) {
  if (!svg) return null;
  return new Promise((resolve) => {
    try {
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svg, 'image/svg+xml');
      const svgEl = svgDoc.documentElement;
      const vb = (svgEl.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
      let w = Number(svgEl.getAttribute('width')) || (vb.length === 4 ? vb[2] : 760);
      let h = Number(svgEl.getAttribute('height')) || (vb.length === 4 ? vb[3] : 420);
      if (!w || Number.isNaN(w)) w = 760;
      if (!h || Number.isNaN(h)) h = 420;
      svgEl.setAttribute('width', String(w));
      svgEl.setAttribute('height', String(h));
      const serialized = new XMLSerializer().serializeToString(svgEl);
      const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serialized);

      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => {
          if (!blob) return resolve(null);
          blob.arrayBuffer().then((buf) => resolve({ bytes: new Uint8Array(buf), width: w, height: h }));
        }, 'image/png');
      };
      img.onerror = () => resolve(null);
      img.src = encoded;
    } catch {
      resolve(null);
    }
  });
}

export async function renderInlineDocumentHtml(doc) {
  const html = doc?.htmlContent || '';
  const diagrams = doc?.diagrams || {};
  const matches = [...html.matchAll(/<blockquote([^>]*)>([\s\S]*?)<\/blockquote>/gi)];
  if (matches.length === 0) return html;

  let output = html;
  for (let i = 0; i < matches.length; i++) {
    const full = matches[i][0];
    const attrs = matches[i][1] || '';
    const inner = matches[i][2] || '';
    const keyM = /data-diagram-key\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const codeM = /<code[^>]*>([\s\S]*?)<\/code>/i.exec(inner);
    const code = codeM ? decodeHtml(codeM[1]).trim() : (keyM && diagrams[keyM[1]]?.code) || '';
    if (!code) continue;
    const svg = await renderMermaidSvgSafe(code, i);
    if (svg) {
      output = output.replace(full, `<div class="figure-box">${svg}</div>`);
    }
  }
  return output;
}

export async function generateBrowserDocxBlob(doc) {
  const font = doc.fontFamily === 'Arial' ? 'Arial' : 'Times New Roman';
  const fm = doc.frontMatter || {};
  const blocks = parseHtmlForExport(doc.htmlContent || '');

  const makeFooter = () =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ children: [PageNumber.CURRENT], font, size: 21 })],
        }),
      ],
    });

  const tocEntries = blocks.filter((b) => b.type === 'chapter' || b.type === 'section' || b.type === 'subsection');

  const frontChildren = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 720, after: 240, line: 360 },
      children: [new TextRun({ text: (fm.institution || 'ACADEMIC INSTITUTION').toUpperCase(), font, size: 28, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 480, line: 360 },
      children: [new TextRun({ text: (fm.documentTitle || doc.title || 'PROJECT REPORT').toUpperCase(), font, size: 32, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 360, line: 360 },
      children: [new TextRun({ text: `Submitted by: ${fm.authorName || 'Student'} (${fm.rollNumber || ''})`, font, size: 24, bold: true })],
    }),
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 360 },
      children: [new TextRun({ text: 'ABSTRACT', font, size: 32, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 240, line: 360 },
      children: [new TextRun({ text: fm.abstract || 'TODO: student to confirm abstract.', font, size: 24 })],
    }),
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 360 },
      children: [new TextRun({ text: 'TABLE OF CONTENTS', font, size: 32, bold: true })],
    }),
    ...tocEntries.map(
      (entry) =>
        new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: entry.type === 'chapter' ? 0 : entry.type === 'section' ? 360 : 720 },
          spacing: { after: 60, line: 360 },
          children: [
            new TextRun({
              text: entry.text,
              font,
              size: entry.type === 'subsection' ? 22 : 24,
              bold: entry.type === 'chapter',
            }),
          ],
        })
    ),
  ];

  const mainChildren = [];
  let firstCh = true;
  let figIndex = 0;
  for (const b of blocks) {
    if (b.type === 'chapter') {
      mainChildren.push(
        new Paragraph({
          pageBreakBefore: !firstCh,
          alignment: AlignmentType.CENTER,
          spacing: { after: 240, line: 360 },
          children: [new TextRun({ text: b.text.toUpperCase(), font, size: 32, bold: true })],
        })
      );
      firstCh = false;
    } else if (b.type === 'section') {
      mainChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 200, after: 120, line: 360 },
          children: [new TextRun({ text: b.text, font, size: 28, bold: true })],
        })
      );
    } else if (b.type === 'subsection') {
      mainChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 140, after: 80, line: 360 },
          children: [new TextRun({ text: b.text, font, size: 24, bold: true })],
        })
      );
    } else if (b.type === 'paragraph') {
      mainChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 140, line: 360 },
          children: [new TextRun({ text: b.text, font, size: 24 })],
        })
      );
    } else if (b.type === 'caption') {
      mainChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 60, after: 180, line: 240 },
          children: [new TextRun({ text: b.text, font, size: 21 })],
        })
      );
    } else if (b.type === 'figure') {
      const code = b.mermaid || doc.diagrams?.[b.diagramKey]?.code || '';
      const svg = await renderMermaidSvgSafe(code, figIndex++);
      const png = await svgToPngUint8Array(svg);
      if (png?.bytes) {
        const maxW = 500;
        const scale = Math.min(1, maxW / Math.max(png.width || 500, 1));
        mainChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 80 },
            children: [
              new ImageRun({
                data: png.bytes,
                transformation: {
                  width: Math.round((png.width || 500) * scale),
                  height: Math.round((png.height || 300) * scale),
                },
                type: 'png',
              }),
            ],
          })
        );
      } else if (code) {
        const lines = code.split('\n');
        mainChildren.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 100, after: 120, line: 240 },
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            children: lines.flatMap((line, i) => [
              new TextRun({ text: line || ' ', font: 'Courier New', size: 21 }),
              ...(i < lines.length - 1 ? [new TextRun({ break: 1 })] : []),
            ]),
          })
        );
      }
    } else if (b.type === 'bullets') {
      b.items.forEach((it) => {
        mainChildren.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: 480, hanging: 240 },
            spacing: { after: 80, line: 360 },
            children: [new TextRun({ text: `• ${it}`, font, size: 24 })],
          })
        );
      });
    } else if (b.type === 'code') {
      const lines = (b.code || '').split('\n');
      mainChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 100, after: 120, line: 240 },
          shading: { type: ShadingType.CLEAR, fill: 'F4F6FA' },
          border: {
            top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
          },
          children: lines.flatMap((line, i) => [
            new TextRun({ text: line || ' ', font: 'Courier New', size: 21 }),
            ...(i < lines.length - 1 ? [new TextRun({ break: 1 })] : []),
          ]),
        })
      );
    } else if (b.type === 'table') {
      const rows = [
        new TableRow({
          tableHeader: true,
          children: b.headers.map(
            (h) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, fill: 'EEF2FF' },
                children: [new Paragraph({ spacing: { line: 240 }, children: [new TextRun({ text: h, font, size: 21, bold: true })] })],
              })
          ),
        }),
        ...b.rows.map(
          (r) =>
            new TableRow({
              children: r.map(
                (c) =>
                  new TableCell({
                    children: [new Paragraph({ spacing: { line: 240 }, children: [new TextRun({ text: c, font, size: 21 })] })],
                  })
              ),
            })
        ),
      ];
      mainChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
    }
  }

  const pageSpec = {
    size: { width: 11906, height: 16838 },
    margin: { top: 1440, bottom: 1440, right: 1440, left: 2160 },
  };

  const wordDoc = new Document({
    sections: [
      {
        properties: { page: { ...pageSpec, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } } },
        footers: { default: makeFooter() },
        children: frontChildren,
      },
      {
        properties: { type: SectionType.NEXT_PAGE, page: { ...pageSpec, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
        footers: { default: makeFooter() },
        children: mainChildren,
      },
    ],
  });

  return Packer.toBlob(wordDoc);
}

export async function openBrowserPrintPdf(doc) {
  const font = doc.fontFamily === 'Arial' ? 'Arial, sans-serif' : '"Times New Roman", Times, serif';
  const fm = doc.frontMatter || {};
  const blocks = parseHtmlForExport(doc.htmlContent || '');
  const renderedBodyHtml = await renderInlineDocumentHtml(doc);

  const tocItems = blocks
    .filter((b) => b.type === 'chapter' || b.type === 'section' || b.type === 'subsection')
    .map((entry) => {
      if (entry.type === 'chapter') {
        return `<li style="font-weight:bold;margin-top:6pt;list-style:none;">${escapeHtml(entry.text)}</li>`;
      }
      if (entry.type === 'section') {
        return `<li style="margin-left:16pt;list-style:none;">${escapeHtml(entry.text)}</li>`;
      }
      return `<li style="margin-left:32pt;list-style:none;font-size:11pt;">${escapeHtml(entry.text)}</li>`;
    })
    .join('');

  const win = window.open('', '_blank', 'width=920,height=1050');
  if (!win) {
    throw new Error('Allow pop-ups to export PDF in standalone mode.');
  }
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(doc.title)}</title>
  <style>
    @page { size: A4; margin: 1in 1in 1in 1.5in; }
    body { font-family: ${font}; font-size: 12pt; line-height: 1.5; color: #111827; margin: 0; }
    .cover { text-align: center; padding-top: 60pt; page-break-after: always; }
    .abstract-page, .toc-page { page-break-after: always; }
    h1 { font-size: 16pt; font-weight: bold; text-transform: uppercase; text-align: center; page-break-before: always; }
    .first-h1 { page-break-before: auto; }
    h2 { font-size: 14pt; font-weight: bold; text-align: left; }
    h3 { font-size: 12pt; font-weight: bold; text-align: left; }
    p { font-size: 12pt; text-align: justify; line-height: 1.5; }
    p[data-caption="true"] { font-size: 10.5pt; text-align: center; }
    .figure-box { text-align: center; margin: 12pt 0 4pt 0; page-break-inside: avoid; }
    .figure-box svg { max-width: 100%; max-height: 360pt; height: auto; }
    pre { font-family: "Courier New", monospace; font-size: 10.5pt; line-height: 1.0; text-align: left; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8pt; white-space: pre-wrap; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5pt; line-height: 1.0; }
    th, td { border: 1px solid #94a3b8; padding: 5pt; text-align: left; }
    th { background: #fff7ed; }
  </style>
</head>
<body>
  <div class="cover">
    <h2>${escapeHtml((fm.institution || 'ACADEMIC INSTITUTION').toUpperCase())}</h2>
    <h1 class="first-h1">${escapeHtml((fm.documentTitle || doc.title || '').toUpperCase())}</h1>
    <p style="text-align:center;"><strong>Submitted by: ${escapeHtml(fm.authorName || 'Student')} (${escapeHtml(fm.rollNumber || '')})</strong></p>
  </div>
  <div class="abstract-page">
    <h1 class="first-h1">ABSTRACT</h1>
    <p>${escapeHtml(fm.abstract || '')}</p>
  </div>
  <div class="toc-page">
    <h1 class="first-h1">TABLE OF CONTENTS</h1>
    <ul style="padding-left:0;">${tocItems}</ul>
  </div>
  ${renderedBodyHtml}
  <script>setTimeout(() => { window.print(); }, 300);</script>
</body>
</html>`);
  win.document.close();
}

function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function generateBrowserPptxBlob(doc) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = doc.title || 'Project Presentation';

  const fm = doc.frontMatter || {};
  const blocks = parseHtmlForExport(doc.htmlContent || '');

  const cover = pptx.addSlide();
  cover.background = { color: '0B0B0F' };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: 'F97316' } });
  cover.addText((fm.institution || 'ACADEMIC PROJECT PRESENTATION').toUpperCase(), {
    x: 0.7, y: 0.7, w: 11.5, fontSize: 13, bold: true, color: 'FB923C',
  });
  cover.addText(fm.projectName || doc.title || 'Project Presentation', {
    x: 0.7, y: 1.9, w: 11.5, fontSize: 34, bold: true, color: 'FFFFFF',
  });
  cover.addText(
    fm.abstract ? fm.abstract.slice(0, 260) + (fm.abstract.length > 260 ? '...' : '') : '',
    { x: 0.7, y: 3.3, w: 11.5, fontSize: 14, color: 'D4D4D8' }
  );
  cover.addText(
    `Submitted by: ${fm.authorName || 'Student'} (${fm.rollNumber || ''})  |  Guide: ${fm.guideName || 'Faculty'}  |  ${fm.academicYear || '2026-2027'}`,
    { x: 0.7, y: 6.4, w: 11.5, fontSize: 12, color: 'A1A1AA' }
  );

  const slides = [];
  let current = null;
  for (const b of blocks) {
    if (b.type === 'section' || b.type === 'chapter' || b.type === 'subsection') {
      if (current && (current.texts.length > 0 || current.figure || current.table)) slides.push(current);
      current = { title: b.text, texts: [], figure: null, table: null };
    } else if (current) {
      if (b.type === 'paragraph') current.texts.push(b.text);
      else if (b.type === 'bullets') current.texts.push(...(b.items || []).slice(0, 5));
      else if (b.type === 'figure' && !current.figure) current.figure = b;
      else if (b.type === 'table' && !current.table) current.table = b;
    }
  }
  if (current && (current.texts.length > 0 || current.figure || current.table)) slides.push(current);

  let figIdx = 0;
  for (const s of slides.slice(0, 14)) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.85, fill: { color: '0B0B0F' } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.85, w: 13.33, h: 0.06, fill: { color: 'F97316' } });
    slide.addText(s.title, {
      x: 0.6, y: 0.16, w: 12.1, h: 0.55, fontSize: 20, bold: true, color: 'FFFFFF',
    });

    if (s.figure) {
      const code = s.figure.mermaid || doc.diagrams?.[s.figure.diagramKey]?.code || '';
      const svg = await renderMermaidSvgSafe(code, figIdx++);
      const png = await svgToPngUint8Array(svg);
      const bodyText = s.texts.join('\n\n').slice(0, 480);
      if (bodyText) {
        slide.addText(bodyText, {
          x: 0.6, y: 1.2, w: 4.5, h: 5.5, fontSize: 13, color: '27272A', valign: 'top',
        });
      }
      if (png?.bytes) {
        const b64 = `data:image/png;base64,${uint8ToBase64(png.bytes)}`;
        slide.addImage({
          data: b64,
          x: bodyText ? 5.3 : 1.5,
          y: 1.2,
          w: bodyText ? 7.4 : 10.3,
          h: 5.5,
          sizing: { type: 'contain', w: bodyText ? 7.4 : 10.3, h: 5.5 },
        });
      }
    } else if (s.table) {
      const rows = [
        (s.table.headers || []).map((h) => ({ text: String(h), options: { bold: true, fill: 'FFF7ED', color: '9A3412' } })),
        ...(s.table.rows || []).slice(0, 8).map((r) => r.map((c) => ({ text: String(c ?? '') }))),
      ];
      slide.addTable(rows, { x: 0.6, y: 1.3, w: 12.1, fontSize: 11, border: { pt: 1, color: 'CBD5E1' } });
    } else {
      const items = s.texts.slice(0, 6).map((t) => ({
        text: t,
        options: { bullet: s.texts.length > 1, breakLine: true, paraSpaceAfter: 10 },
      }));
      slide.addText(items, { x: 0.7, y: 1.3, w: 11.9, h: 5.6, fontSize: 15, color: '18181B', valign: 'top' });
    }
  }

  return pptx.write({ outputType: 'blob' });
}

export const standaloneEngine = {
  async getDashboard() {
    const s = loadState();
    return {
      stats: {
        totalDocuments: s.documents.length,
        totalProjects: s.projects.length,
        reviewedDocuments: s.documents.filter((d) => d.reviewed).length,
        userGroups: 2,
        dbMode: 'browser-localStorage (24/7)',
        queueMode: 'browser-engine',
      },
      activities: s.activities.slice(0, 12),
      projects: s.projects,
      documents: s.documents,
    };
  },

  getTemplates() {
    return { studentDocuments: STUDENT_DOC_TYPES, employeeDocuments: EMPLOYEE_DOC_TYPES };
  },

  async getProject(id) {
    const s = loadState();
    const project = s.projects.find((p) => p.id === id);
    if (!project) throw new Error('Project not found');
    const versions = s.documents.filter((d) => d.projectId === id);
    return { project, versions };
  },

  async createSampleProject(ownerName = 'Student') {
    const s = loadState();
    const codeFacts = analyzeFileEntries(buildSampleProjectEntries(), 'Campus Hostel Portal');
    const explanation = {
      summary: 'Web portal for hostel students to submit maintenance complaints and wardens to assign technicians.',
      targetUsers: 'Students, Wardens, Maintenance Technicians',
    };
    const questions = buildQuestions(codeFacts, explanation, {});
    const project = {
      id: uid(),
      name: 'Campus Hostel Portal',
      portal: 'student',
      sourceType: 'sample',
      repoUrl: 'https://github.com/demo/campus-hostel-portal',
      branch: 'main',
      ownerName,
      institution: 'Institute of Engineering & Technology',
      department: 'Department of Computer Science & Engineering',
      guideName: 'Dr. S. Rao',
      rollNumber: '22CSE041',
      academicYear: '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
    };
    s.projects.unshift(project);
    saveState(s);
    return { project, codeFacts, questions };
  },

  async uploadProjectZip(formData) {
    const file = formData.get('archive');
    if (!file) throw new Error('Please choose a .zip file.');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entries = [];
    const IGNORE_RE = /(^|\/)(node_modules|\.git|dist|build|\.next|\.nuxt|coverage|__pycache__|\.venv|venv)\//i;
    for (const [relPath, obj] of Object.entries(zip.files)) {
      if (obj.dir || IGNORE_RE.test(relPath) || relPath.startsWith('__MACOSX/')) continue;
      const fileName = relPath.split('/').pop() || '';
      const dot = fileName.lastIndexOf('.');
      const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
      if (!CODE_EXTS.has(ext) && fileName !== '.env.example' && fileName !== 'requirements.txt') continue;
      if (entries.length >= 250) break;
      try {
        const content = await obj.async('string');
        if (content.length <= 250000) {
          entries.push({ relPath, content });
        }
      } catch {
        // skip binary
      }
    }
    const nameHint = (formData.get('name') || file.name.replace(/\.zip$/i, '')).trim();
    const codeFacts = analyzeFileEntries(entries, nameHint);
    const explanation = { summary: formData.get('summary') || '' };
    const questions = buildQuestions(codeFacts, explanation, {});
    const project = {
      id: uid(),
      name: codeFacts.projectName || nameHint,
      portal: formData.get('portal') === 'employee' ? 'employee' : 'student',
      sourceType: 'zip',
      repoUrl: '',
      branch: 'main',
      ownerName: formData.get('ownerName') || 'Student',
      institution: '',
      department: 'Department of Computer Science & Engineering',
      guideName: '',
      rollNumber: '',
      academicYear: '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
    };
    const s = loadState();
    s.projects.unshift(project);
    saveState(s);
    return { project, codeFacts, questions };
  },

  async connectGithub({ repoUrl, branch = 'main', name, ownerName, portal = 'student', summary = '' }) {
    const match = /github\.com\/([^/]+)\/([^/#?]+)/i.exec(repoUrl || '');
    if (!match) throw new Error('Enter a valid GitHub URL like https://github.com/owner/repo');
    const owner = match[1];
    const repo = match[2].replace(/\.git$/i, '');
    const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`);
    if (!treeRes.ok) throw new Error('Could not read public GitHub repo tree. Check URL/branch or upload a .zip.');
    const treeData = await treeRes.json();
    const candidateFiles = (treeData.tree || [])
      .filter((t) => t.type === 'blob' && !IGNORE_PARTS.some((p) => t.path.includes(p)))
      .slice(0, 35);

    const entries = [];
    for (const item of candidateFiles) {
      try {
        const raw = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${item.path}`);
        if (raw.ok) entries.push({ relPath: item.path, content: await raw.text() });
      } catch {
        // skip
      }
    }
    const codeFacts = analyzeFileEntries(entries, name || repo);
    const explanation = { summary };
    const questions = buildQuestions(codeFacts, explanation, {});
    const project = {
      id: uid(),
      name: codeFacts.projectName || repo,
      portal,
      sourceType: 'github',
      repoUrl,
      branch,
      ownerName: ownerName || 'Student',
      institution: '',
      department: 'Department of Computer Science & Engineering',
      guideName: '',
      rollNumber: '',
      academicYear: '2026-2027',
      explanation,
      questionnaire: { questions, answers: {} },
      latestCodeFacts: codeFacts,
      latestVersionNumber: 0,
    };
    const s = loadState();
    s.projects.unshift(project);
    saveState(s);
    return { project, codeFacts, questions };
  },

  async pushProjectZip(projectId, formData) {
    const s = loadState();
    const project = s.projects.find((p) => p.id === projectId);
    if (!project) throw new Error('Project not found');
    const file = formData.get('archive');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entries = [];
    const IGNORE_RE = /(^|\/)(node_modules|\.git|dist|build|\.next|\.nuxt|coverage|__pycache__|\.venv|venv)\//i;
    for (const [relPath, obj] of Object.entries(zip.files)) {
      if (obj.dir || IGNORE_RE.test(relPath) || relPath.startsWith('__MACOSX/')) continue;
      const fileName = relPath.split('/').pop() || '';
      const dot = fileName.lastIndexOf('.');
      const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
      if (!CODE_EXTS.has(ext) && fileName !== '.env.example' && fileName !== 'requirements.txt') continue;
      if (entries.length >= 250) break;
      try {
        const content = await obj.async('string');
        if (content.length <= 250000) entries.push({ relPath, content });
      } catch {}
    }
    project.latestCodeFacts = analyzeFileEntries(entries, project.name);
    project.questionnaire.questions = buildQuestions(project.latestCodeFacts, project.explanation, project.questionnaire.answers);
    saveState(s);
    const { job } = await this.generateDocument(projectId, {
      docType: formData.get('docType') || 'project-report',
      fontFamily: formData.get('fontFamily') || 'Times New Roman',
      pushTrigger: 'code-push-zip',
    });
    return { project, codeFacts: project.latestCodeFacts, questions: project.questionnaire.questions, job };
  },

  async saveExplanation(projectId, { explanation = {}, answers = {}, metadata = {} }) {
    const s = loadState();
    const project = s.projects.find((p) => p.id === projectId);
    if (!project) throw new Error('Project not found');
    Object.assign(project, metadata);
    project.explanation = { ...(project.explanation || {}), ...explanation, ...answers };
    project.questionnaire = {
      answers: { ...(project.questionnaire?.answers || {}), ...answers },
      questions: buildQuestions(project.latestCodeFacts, project.explanation, answers),
    };
    saveState(s);
    return { project, questions: project.questionnaire.questions };
  },

  async generateDocument(projectId, { docType = 'project-report', fontFamily = 'Times New Roman', pushTrigger = 'manual' }) {
    const s = loadState();
    const project = s.projects.find((p) => p.id === projectId);
    if (!project) throw new Error('Project not found');
    const allMeta = [...STUDENT_DOC_TYPES, ...EMPLOYEE_DOC_TYPES];
    const meta = allMeta.find((d) => d.id === docType) || STUDENT_DOC_TYPES[0];
    const codeFacts = project.latestCodeFacts;
    const diagrams = generateDiagrams(codeFacts, project.explanation);
    const htmlContent = buildHtml(project, docType, codeFacts, diagrams);
    const nextVersion = s.documents.filter((d) => d.projectId === projectId && d.docType === meta.id).length + 1;
    const docId = uid();
    const todos = extractTodos(htmlContent);

    const doc = {
      id: docId,
      projectId,
      docType: meta.id,
      title: `${project.name} - ${meta.name}`,
      portal: meta.portal,
      versionNumber: nextVersion,
      pushTrigger,
      status: 'draft',
      reviewed: false,
      fontFamily,
      diagrams,
      frontMatter: {
        documentTitle: meta.fullName || meta.name,
        projectName: project.name,
        authorName: project.ownerName || 'Student',
        rollNumber: project.rollNumber || 'TODO: student to confirm Roll No',
        department: project.department || 'Department of Computer Science & Engineering',
        institution: project.institution || 'TODO: student to confirm Institution',
        guideName: project.guideName || 'TODO: student to confirm Guide',
        academicYear: project.academicYear || '2026-2027',
        abstract: project.explanation?.summary || 'TODO: student to confirm abstract.',
      },
      htmlContent,
      todos,
      todoCount: todos.length,
    };

    s.documents.unshift(doc);
    s.activities.unshift({
      id: uid(),
      projectId,
      documentId: docId,
      fileName: `${doc.title} (v${nextVersion})`,
      actor: project.ownerName || 'Student',
      portal: meta.portal === 'employee' ? 'Employee' : 'Student',
      action: 'Generated Draft',
      createdAtIso: new Date().toISOString(),
    });
    const jobId = uid();
    s.jobs[jobId] = { id: jobId, status: 'completed', progress: 100, stage: 'Draft ready', documentId: docId };
    saveState(s);
    return { job: s.jobs[jobId] };
  },

  async getJob(jobId) {
    const s = loadState();
    return { job: s.jobs[jobId] || { id: jobId, status: 'completed', progress: 100, stage: 'Done' } };
  },

  async listDocuments({ projectId, docType } = {}) {
    const s = loadState();
    return {
      documents: s.documents.filter((d) => (!projectId || d.projectId === projectId) && (!docType || d.docType === docType)),
    };
  },

  async getDocument(id) {
    const s = loadState();
    const doc = s.documents.find((d) => d.id === id);
    if (!doc) throw new Error('Document not found');
    return { document: doc };
  },

  async updateDocument(id, payload) {
    const s = loadState();
    const idx = s.documents.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('Document not found');
    const nextHtml = payload.htmlContent ?? s.documents[idx].htmlContent;
    const todos = extractTodos(nextHtml);
    s.documents[idx] = {
      ...s.documents[idx],
      ...payload,
      htmlContent: nextHtml,
      todos,
      todoCount: todos.length,
      reviewed: false,
      status: 'draft',
    };
    saveState(s);
    return { document: s.documents[idx] };
  },

  async reviewDocument(id, reviewerName) {
    const s = loadState();
    const idx = s.documents.findIndex((d) => d.id === id);
    if (idx < 0) throw new Error('Document not found');
    s.documents[idx] = {
      ...s.documents[idx],
      reviewed: true,
      reviewedAt: new Date().toISOString(),
      reviewedBy: reviewerName || 'Student',
      status: 'reviewed',
    };
    saveState(s);
    return { document: s.documents[idx] };
  },

  async deleteDocument(id) {
    const s = loadState();
    s.documents = s.documents.filter((d) => d.id !== id);
    saveState(s);
    return { deleted: true };
  },

  async simulateGithubWebhook({ repoUrl, docType }) {
    const s = loadState();
    const project = s.projects.find((p) => (p.repoUrl || '').toLowerCase() === (repoUrl || '').toLowerCase()) || s.projects[0];
    if (!project) throw new Error('No project found');
    return this.generateDocument(project.id, { docType: docType || 'project-report', pushTrigger: 'github-webhook' });
  },
};
