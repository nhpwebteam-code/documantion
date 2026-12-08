import { chaptersToHtml, extractTodoMarkers } from './docBlocks.js';

export const STUDENT_DOC_TYPES = [
  {
    id: 'project-report',
    name: 'Project Report',
    priority: 1,
    portal: 'student',
    description: 'Full 10-chapter academic project report with inline diagrams, Roman/Arabic pages, and test matrix.',
  },
  {
    id: 'synopsis',
    name: 'Synopsis',
    priority: 2,
    portal: 'student',
    description: 'Concise project proposal, problem statement, objectives, and architecture for committee approval.',
  },
  {
    id: 'srs',
    name: 'SRS',
    fullName: 'Software Requirement Specification (SRS)',
    priority: 3,
    portal: 'student',
    description: 'IEEE-structured functional, non-functional, interface, and security requirements.',
  },
  {
    id: 'sds',
    name: 'SDS',
    fullName: 'Software Design Specification (SDS)',
    priority: 4,
    portal: 'student',
    description: 'Detailed architecture, DFD, UML, ER schema, and module-level component design.',
  },
  {
    id: 'user-manual',
    name: 'User Manual',
    priority: 5,
    portal: 'student',
    description: 'Installation steps, environment variables, role workflows, and troubleshooting guide.',
  },
  {
    id: 'test-cases',
    name: 'Test Cases',
    priority: 6,
    portal: 'student',
    description: 'Functional, black-box, and white-box test matrix covering detected API routes and models.',
  },
  {
    id: 'viva-notes',
    name: 'Viva / Presentation Notes',
    priority: 7,
    portal: 'student',
    description: 'Detailed viva Q&A, speaker script, and codebase defense grounded in your routes and schemas.',
  },
  {
    id: 'readme',
    name: 'README',
    priority: 8,
    portal: 'student',
    description: 'Developer-ready README covering setup, scripts, directory tree, APIs, and models.',
  },
  {
    id: 'ppt',
    name: 'Project PPT',
    fullName: 'Project Presentation (PPTX)',
    priority: 9,
    portal: 'student',
    description: '10-slide presentation deck with embedded diagrams, exportable directly as PowerPoint (.pptx).',
  },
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

export function getDocTypeMeta(docTypeId) {
  return (
    STUDENT_DOC_TYPES.find((d) => d.id === docTypeId) ||
    EMPLOYEE_DOC_TYPES.find((d) => d.id === docTypeId) ||
    STUDENT_DOC_TYPES[0]
  );
}

function todoIfEmpty(val, label) {
  const cleaned = (val || '').trim();
  return cleaned || `TODO: student to confirm ${label}.`;
}

function buildRouteRows(codeFacts) {
  const routes = codeFacts?.routes || [];
  if (routes.length === 0) {
    return [['N/A', 'N/A', 'No HTTP routes statically detected. TODO: student to confirm if CLI/library/frontend-only.', 'N/A']];
  }
  return routes.slice(0, 20).map((r) => [r.method, r.path, r.handler || 'Handler', r.file]);
}

function buildModelRows(codeFacts) {
  const models = codeFacts?.models || [];
  if (models.length === 0) {
    return [['N/A', 'N/A', 'No Mongoose/Prisma/SQL schemas detected. TODO: student to confirm database structure.']];
  }
  return models.map((m) => [
    m.name,
    m.orm,
    (m.fields || []).map((f) => `${f.name}: ${f.type}${f.ref ? ` -> ${f.ref}` : ''}`).join(', ') || 'No fields parsed',
  ]);
}

function buildDependencyRows(codeFacts) {
  const rows = [];
  for (const pkg of codeFacts?.packageJsons || []) {
    for (const dep of pkg.dependencies || []) {
      rows.push([dep, pkg.relPath, 'Runtime dependency']);
    }
  }
  if (rows.length === 0) {
    rows.push(['None detected', 'N/A', 'TODO: student to confirm third-party packages']);
  }
  return rows.slice(0, 20);
}

function buildContext(project, codeFacts, moduleSummaries) {
  const exp = project.explanation || {};
  const ans = project.questionnaire?.answers || {};
  const purpose = todoIfEmpty(ans.purpose || exp.purpose || exp.summary, 'project purpose and problem statement');
  const users = todoIfEmpty(ans.targetUsers || exp.targetUsers, 'target user roles and permissions');
  const modulesNote = todoIfEmpty(ans.modulesSummary || exp.modulesSummary, 'end-to-end workflow across modules');
  const techNote = todoIfEmpty(ans.technologiesNote || exp.technologiesNote, 'runtime environment and deployment constraints');
  const testingNote = todoIfEmpty(ans.testingNote || exp.testingNote, 'manual and automated test results');

  const stackArr = codeFacts?.techStack || [];
  const stackList = stackArr.length > 0 ? stackArr.join(', ') : 'TODO: student to confirm technologies used';
  const fileCount = codeFacts?.fileCount || 0;
  const routeCount = codeFacts?.routes?.length || 0;
  const modelCount = codeFacts?.models?.length || 0;
  const modCount = codeFacts?.modules?.length || 0;
  const modelNames = (codeFacts?.models || []).map((m) => m.name).join(', ') || 'application entities';
  const modNames = (codeFacts?.modules || []).slice(0, 5).map((m) => m.name).join(', ') || 'core modules';
  const routeSample = (codeFacts?.routes || []).slice(0, 4).map((r) => `${r.method} ${r.path}`).join(', ') || 'core workflows';
  const snippet = codeFacts?.keySnippets?.[0];
  const scripts = (codeFacts?.packageJsons?.[0]?.scripts && Object.entries(codeFacts.packageJsons[0].scripts)) || [];
  const envVars = codeFacts?.envVariables || [];

  return {
    purpose,
    users,
    modulesNote,
    techNote,
    testingNote,
    stackList,
    fileCount,
    routeCount,
    modelCount,
    modCount,
    modelNames,
    modNames,
    routeSample,
    snippet,
    scripts,
    envVars,
    moduleSummaries,
  };
}

function buildFrontMatter(project, docMeta, codeFacts, diagrams, ctx) {
  return {
    documentTitle: docMeta.fullName || docMeta.name,
    projectName: project.name || codeFacts?.projectName || 'Untitled Project',
    subtitle: `Submitted in partial fulfillment of the requirements for the academic project`,
    authorName: project.ownerName || 'Student',
    rollNumber: project.rollNumber || 'TODO: student to confirm Roll / ID Number',
    department: project.department || 'Department of Computer Science & Engineering',
    institution: project.institution || 'TODO: student to confirm Institution / College Name',
    guideName: project.guideName || 'TODO: student to confirm Faculty Guide Name',
    academicYear: project.academicYear || '2026-2027',
    abstract: `${project.name} is a software application developed using ${ctx.stackList} and analyzed directly from ${ctx.fileCount} source files across ${ctx.modCount} modules. ${ctx.purpose} The implemented architecture exposes ${ctx.routeCount} API endpoint(s) (${ctx.routeSample}) backed by ${ctx.modelCount} structured data model(s) (${ctx.modelNames}), providing reliable end-to-end operations for ${ctx.users}.`,
    listOfFigures: Object.values(diagrams || {}).map((d) => d.caption),
    listOfTables: [
      'Table 3.1: Functional Requirements Derived from API Endpoints',
      'Table 4.1: Database Schema Specifications',
      'Table 5.1: Hardware Requirements',
      'Table 5.2: Software Dependencies',
      'Table 7.1: System Test Case Matrix',
    ],
  };
}

function buildStudentChapters(docType, project, codeFacts, moduleSummaries, diagrams) {
  const c = buildContext(project, codeFacts, moduleSummaries);
  const routeRows = buildRouteRows(codeFacts);
  const modelRows = buildModelRows(codeFacts);
  const depRows = buildDependencyRows(codeFacts);
  const testRows = (codeFacts?.routes || []).length
    ? codeFacts.routes.slice(0, 12).map((r, i) => [
        `TC-${String(i + 1).padStart(2, '0')}`,
        `${r.method} ${r.path}`,
        'Valid request payload / parameters',
        '2xx JSON response without unhandled exceptions',
        'TODO: student to confirm observed status',
      ])
    : [['TC-01', 'Core Application Flow', 'Standard user input', 'Expected system output', 'TODO: student to confirm status']];

  if (docType === 'synopsis') {
    return [
      {
        heading: '1. SYNOPSIS & PROBLEM STATEMENT',
        blocks: [
          { type: 'section', text: '1.1 Title and Problem Statement' },
          {
            type: 'paragraph',
            text: `The proposed project titled "${project.name}" addresses practical challenges in manual or disconnected workflows by providing a unified, automated software platform. ${c.purpose} Based on static analysis of ${c.fileCount} source files in the repository, the application eliminates repetitive manual tracking through structured data validation, modular request handling, and centralized persistence across ${c.modelCount} core data entity definitions (${c.modelNames}).`,
          },
          { type: 'section', text: '1.2 Objectives and Scope' },
          {
            type: 'paragraph',
            text: `The primary objective of ${project.name} is to deliver a fast, maintainable, and user-friendly digital solution tailored for ${c.users}. Its operational scope covers ${c.modCount} functional directories (${c.modNames}) and ${c.routeCount} implemented endpoints including ${c.routeSample}. By decoupling presentation views from backend service handlers and database schemas, the system ensures clean extensibility for future institutional or organizational requirements.`,
          },
        ],
      },
      {
        heading: '2. METHODOLOGY & SYSTEM ARCHITECTURE',
        blocks: [
          { type: 'section', text: '2.1 Proposed Methodology & Workflow' },
          {
            type: 'paragraph',
            text: `The development methodology follows a layered architecture separating user-facing views, API routing, and persistent database models. ${c.modulesNote} Incoming client actions are routed through dedicated handlers, validated against schema constraints, and persisted reliably so that every stakeholder views accurate, synchronized state without data duplication.`,
          },
          {
            type: 'figure',
            diagramKey: 'architecture',
            title: diagrams.architecture.title,
            mermaid: diagrams.architecture.code,
            caption: diagrams.architecture.caption,
          },
          { type: 'section', text: '2.2 Technology Stack & Module Plan' },
          {
            type: 'paragraph',
            text: `Inspection of the repository manifests confirms the use of ${c.stackList}. ${c.techNote} Each detected directory contributes a focused responsibility within the overall pipeline, ensuring clear separation of concerns between UI components, API controllers, and database schema definitions.`,
          },
          {
            type: 'table',
            headers: ['Dependency / Package', 'Manifest File', 'Category'],
            rows: depRows.slice(0, 10),
            caption: 'Table 2.1: Core Project Dependencies',
          },
          {
            type: 'bullets',
            items: moduleSummaries.map((m) => `${m.moduleName}: ${m.summary}`),
          },
        ],
      },
      {
        heading: '3. EXPECTED OUTCOMES & CONCLUSION',
        blocks: [
          { type: 'section', text: '3.1 Expected Outcomes' },
          {
            type: 'paragraph',
            text: `Upon completion and deployment, ${project.name} provides measurable improvements in response consistency, auditability, and ease of use across all target user roles (${c.users}). ${c.testingNote} All core operations detected in the codebase are structured for straightforward verification during project evaluation and future enhancement.`,
          },
        ],
      },
    ];
  }

  if (docType === 'srs') {
    return [
      {
        heading: '1. INTRODUCTION',
        blocks: [
          { type: 'section', text: '1.1 Purpose' },
          {
            type: 'paragraph',
            text: `This Software Requirement Specification (SRS) defines the complete functional, interface, data, and non-functional requirements for ${project.name}. ${c.purpose} Every requirement documented in this specification is traced directly to the source files, API endpoints, and schema definitions observed in the project repository so that reviewers and developers share an accurate baseline.`,
          },
          { type: 'section', text: '1.2 Scope' },
          {
            type: 'paragraph',
            text: `The scope of ${project.name} encompasses ${c.fileCount} analyzed source files organized into ${c.modCount} modules (${c.modNames}). The system implements ${c.routeCount} endpoints (${c.routeSample}) and persists records across ${c.modelCount} data models (${c.modelNames}) built on ${c.stackList}. Any business policies or deployment assumptions not directly visible in source signatures are marked for student confirmation.`,
          },
          { type: 'section', text: '1.3 User Classes and Characteristics' },
          {
            type: 'paragraph',
            text: `The platform is designed around distinct stakeholder responsibilities: ${c.users}. Each user class interacts with dedicated interface workflows and API endpoints tailored to their operational permissions, ensuring that sensitive actions such as record creation, assignment, or administrative review remain cleanly separated.`,
          },
        ],
      },
      {
        heading: '2. OVERALL DESCRIPTION & USE CASES',
        blocks: [
          { type: 'section', text: '2.1 Product Perspective & Workflow' },
          {
            type: 'paragraph',
            text: `${project.name} operates as a cohesive application structured around ${c.stackList}. ${c.modulesNote} Client requests originate from the user interface, pass through route handlers for validation and authentication checks where configured, and interact with structured database models before returning normalized JSON or view responses.`,
          },
          {
            type: 'figure',
            diagramKey: 'useCase',
            title: diagrams.useCase.title,
            mermaid: diagrams.useCase.code,
            caption: diagrams.useCase.caption,
          },
        ],
      },
      {
        heading: '3. FUNCTIONAL & DATA REQUIREMENTS',
        blocks: [
          { type: 'section', text: '3.1 Functional Requirements (API Capabilities)' },
          {
            type: 'paragraph',
            text: `The system's functional requirements correspond directly to the ${c.routeCount} route handlers implemented in the codebase. Each endpoint accepts structured input parameters, executes domain logic within its corresponding module, and returns deterministic status codes and payloads as summarized in Table 3.1.`,
          },
          {
            type: 'table',
            headers: ['HTTP Method', 'Endpoint Path', 'Handler', 'Source File'],
            rows: routeRows,
            caption: 'Table 3.1: Extracted API Endpoints & Functional Capabilities',
          },
          { type: 'section', text: '3.2 Database & External Interface Requirements' },
          {
            type: 'paragraph',
            text: `Persistent storage is governed by ${c.modelCount} schema definition(s) (${c.modelNames}). Table 3.2 details each entity, its ORM or database engine, and its parsed fields and relationships, while Figure 4.7 illustrates the resulting Entity-Relationship structure.`,
          },
          {
            type: 'table',
            headers: ['Model', 'ORM / Engine', 'Fields'],
            rows: modelRows,
            caption: 'Table 3.2: Database Entities & Schema Fields',
          },
          {
            type: 'figure',
            diagramKey: 'er',
            title: diagrams.er.title,
            mermaid: diagrams.er.code,
            caption: diagrams.er.caption,
          },
        ],
      },
      {
        heading: '4. NON-FUNCTIONAL REQUIREMENTS',
        blocks: [
          { type: 'section', text: '4.1 Performance, Security & Maintainability' },
          {
            type: 'paragraph',
            text: `Non-functional quality attributes focus on responsiveness, access security, and modular maintainability across ${c.stackList}. ${
              codeFacts?.authDetected
                ? 'Authentication routes or token/hashing dependencies were verified in the codebase to protect restricted operations.'
                : 'No explicit authentication middleware was statically detected; TODO: student to confirm security and access control requirements.'
            } ${c.techNote}`,
          },
        ],
      },
    ];
  }

  if (docType === 'sds') {
    return [
      {
        heading: '1. DESIGN OVERVIEW & SYSTEM ARCHITECTURE',
        blocks: [
          { type: 'section', text: '1.1 Architectural Design' },
          {
            type: 'paragraph',
            text: `This Software Design Specification (SDS) translates the requirements of ${project.name} into concrete architectural layers, data flows, UML models, and module-level designs. Built with ${c.stackList}, the system distributes responsibilities across ${c.modCount} directories (${c.modNames}). ${c.modulesNote}`,
          },
          {
            type: 'figure',
            diagramKey: 'architecture',
            title: diagrams.architecture.title,
            mermaid: diagrams.architecture.code,
            caption: diagrams.architecture.caption,
          },
        ],
      },
      {
        heading: '2. DATA FLOW & UML INTERACTION DESIGN',
        blocks: [
          { type: 'section', text: '2.1 Data Flow & Activity Modeling' },
          {
            type: 'paragraph',
            text: `Data flows sequentially from user input through validation, business processing, and database persistence, minimizing tight coupling between layers. Figures 4.2 and 4.4 visualize how requests enter the application boundary, undergo validation checks, and update underlying data stores cleanly.`,
          },
          {
            type: 'figure',
            diagramKey: 'dfd',
            title: diagrams.dfd.title,
            mermaid: diagrams.dfd.code,
            caption: diagrams.dfd.caption,
          },
          {
            type: 'figure',
            diagramKey: 'activity',
            title: diagrams.activity.title,
            mermaid: diagrams.activity.code,
            caption: diagrams.activity.caption,
          },
          { type: 'section', text: '2.2 Sequence & Class Design' },
          {
            type: 'paragraph',
            text: `Runtime interactions between the client interface, backend controllers, and database layer are modeled in the Sequence Diagram below, while the Class Diagram captures the static attributes and references extracted from ${c.modelCount} entity model(s) (${c.modelNames}).`,
          },
          {
            type: 'figure',
            diagramKey: 'sequence',
            title: diagrams.sequence.title,
            mermaid: diagrams.sequence.code,
            caption: diagrams.sequence.caption,
          },
          {
            type: 'figure',
            diagramKey: 'classDiagram',
            title: diagrams.classDiagram.title,
            mermaid: diagrams.classDiagram.code,
            caption: diagrams.classDiagram.caption,
          },
        ],
      },
      {
        heading: '3. DATABASE & MODULE-LEVEL DESIGN',
        blocks: [
          { type: 'section', text: '3.1 Entity-Relationship & Schema Design' },
          {
            type: 'paragraph',
            text: `The database layer structures application state into normalized entities (${c.modelNames}) with explicit field types and foreign-key or ObjectId references where defined. Table 3.1 lists every parsed model alongside Figure 4.7 showing entity cardinality.`,
          },
          {
            type: 'table',
            headers: ['Model', 'ORM / Engine', 'Fields'],
            rows: modelRows,
            caption: 'Table 3.1: Database Schema Specifications',
          },
          {
            type: 'figure',
            diagramKey: 'er',
            title: diagrams.er.title,
            mermaid: diagrams.er.code,
            caption: diagrams.er.caption,
          },
          { type: 'section', text: '3.2 Component & Module Design' },
          {
            type: 'paragraph',
            text: `Each source directory implements a focused set of routes, models, or UI components. Below is the module-by-module breakdown derived directly from the repository structure (${c.fileCount} files).`,
          },
          {
            type: 'bullets',
            items: moduleSummaries.map((m) => `${m.moduleName} (${m.fileCount} files): ${m.summary}`),
          },
          ...(c.snippet
            ? [
                { type: 'subsection', text: `3.2.1 Representative Code Module (${c.snippet.file})` },
                { type: 'code', code: c.snippet.code, caption: `Listing 3.1: Source excerpt from ${c.snippet.file}` },
              ]
            : []),
        ],
      },
    ];
  }

  if (docType === 'user-manual') {
    return [
      {
        heading: '1. SYSTEM OVERVIEW & INSTALLATION',
        blocks: [
          { type: 'section', text: '1.1 Prerequisites & System Setup' },
          {
            type: 'paragraph',
            text: `This User Manual provides step-by-step instructions to configure, launch, and operate ${project.name}. The application runs on ${c.stackList}. ${c.techNote} Before starting the application locally, ensure the required runtime environment and database services are installed and accessible on your machine.`,
          },
          { type: 'section', text: '1.2 Environment Configuration' },
          {
            type: 'paragraph',
            text:
              c.envVars.length > 0
                ? `Create a .env configuration file in the project root and populate the environment keys discovered in .env.example: ${c.envVars.join(', ')}. Keeping sensitive keys and database URIs in environment variables ensures secure deployment across development and production environments.`
                : 'No .env.example file was detected in the repository. TODO: student to confirm required environment variables (such as database connection strings, ports, or API keys) needed before running the application.',
          },
          { type: 'section', text: '1.3 Running the Application' },
          {
            type: 'paragraph',
            text: `After installing project dependencies, launch the application using the scripts defined in package.json. The commands below were extracted directly from the repository manifest for starting development or production modes.`,
          },
          {
            type: 'code',
            code:
              c.scripts.length > 0
                ? c.scripts.map(([k, v]) => `npm run ${k}   # ${v}`).join('\n')
                : '# TODO: student to confirm startup commands',
            caption: 'Listing 1.1: Package Scripts from package.json',
          },
        ],
      },
      {
        heading: '2. USER ROLES & WORKFLOWS',
        blocks: [
          { type: 'section', text: '2.1 Role-Based Operation Guide' },
          {
            type: 'paragraph',
            text: `${project.name} supports operations tailored to its target user groups: ${c.users}. ${c.modulesNote} Users interact with the application through intuitive views that trigger underlying API endpoints (${c.routeSample}) and display immediate status feedback.`,
          },
          {
            type: 'figure',
            diagramKey: 'useCase',
            title: diagrams.useCase.title,
            mermaid: diagrams.useCase.code,
            caption: diagrams.useCase.caption,
          },
          { type: 'section', text: '2.2 Troubleshooting & Support' },
          {
            type: 'paragraph',
            text: `If the application fails to connect to the database or API server, verify that environment variables match your local or cloud service URIs and confirm that the required ports are free. Review console logs for validation messages if form submissions fail, and consult Table 2.1 for endpoint paths.`,
          },
          {
            type: 'table',
            headers: ['Method', 'Endpoint', 'Handler', 'File'],
            rows: routeRows,
            caption: 'Table 2.1: Application Endpoint Reference',
          },
        ],
      },
    ];
  }

  if (docType === 'test-cases') {
    return [
      {
        heading: '1. TEST STRATEGY & OBJECTIVES',
        blocks: [
          { type: 'section', text: '1.1 Testing Scope & Approach' },
          {
            type: 'paragraph',
            text: `This Test Cases document outlines the verification plan for ${project.name} across ${c.routeCount} detected API endpoints and ${c.modelCount} database models. ${c.testingNote} Testing combines functional black-box checks on user inputs and responses with white-box verification of internal validation branches, schema constraints, and error handling paths.`,
          },
        ],
      },
      {
        heading: '2. SYSTEM TEST CASE MATRIX',
        blocks: [
          { type: 'section', text: '2.1 Functional & Endpoint Test Cases' },
          {
            type: 'paragraph',
            text: `Table 2.1 enumerates concrete test cases derived directly from the routes implemented in the repository. Each test specifies the target endpoint or feature, sample input conditions, expected system behavior, and an execution status field to be confirmed after test runs.`,
          },
          {
            type: 'table',
            headers: ['Test ID', 'Target Feature / Route', 'Test Input', 'Expected Result', 'Actual Status'],
            rows: testRows,
            caption: 'Table 2.1: Grounded System Test Case Matrix',
          },
          { type: 'section', text: '2.2 Black Box & White Box Coverage' },
          {
            type: 'paragraph',
            text: `Black-box testing evaluates end-to-end user journeys, form validation errors, and HTTP response codes without assuming internal code structure, whereas white-box testing verifies conditional branches, database query execution, and edge-case exception handling inside ${c.modNames}. TODO: student to confirm final observed test pass counts.`,
          },
        ],
      },
    ];
  }

  if (docType === 'viva-notes') {
    return [
      {
        heading: '1. PRESENTATION & DEMO WALKTHROUGH',
        blocks: [
          { type: 'section', text: '1.1 Project Pitch & Speaker Script' },
          {
            type: 'paragraph',
            text: `During the viva or project presentation, introduce ${project.name} by stating the real-world problem it solves and who benefits from it. ${c.purpose} Explain that the system is built using ${c.stackList} across ${c.fileCount} source files and ${c.modCount} modules, serving ${c.users} through ${c.routeCount} structured endpoints and ${c.modelCount} database schemas.`,
          },
          {
            type: 'figure',
            diagramKey: 'architecture',
            title: diagrams.architecture.title,
            mermaid: diagrams.architecture.code,
            caption: diagrams.architecture.caption,
          },
        ],
      },
      {
        heading: '2. EXPECTED VIVA QUESTIONS & ANSWERS',
        blocks: [
          { type: 'section', text: '2.1 Why did you choose this technology stack?' },
          {
            type: 'paragraph',
            text: `We selected ${c.stackList} because it enables rapid modular development, clean JSON communication between frontend views and backend routes, and flexible schema modeling. ${c.techNote} Using a unified architecture also simplifies testing, deployment, and long-term maintenance.`,
          },
          { type: 'section', text: '2.2 How do requests flow from UI to database?' },
          {
            type: 'paragraph',
            text: `When a user triggers an action in the interface, the client issues an HTTP request to one of the ${c.routeCount} backend endpoints (such as ${c.routeSample}). ${c.modulesNote} The controller validates inputs, queries or updates the database models (${c.modelNames}), and returns a structured response reflected immediately in the UI.`,
          },
          {
            type: 'figure',
            diagramKey: 'sequence',
            title: diagrams.sequence.title,
            mermaid: diagrams.sequence.code,
            caption: diagrams.sequence.caption,
          },
          { type: 'section', text: '2.3 How did you test and what are future limitations?' },
          {
            type: 'paragraph',
            text: `${c.testingNote} While the core workflows implemented in ${c.modNames} work reliably, future improvements can expand automated regression test coverage, add analytics dashboards, and harden production scalability. TODO: student to confirm any project-specific limitations before viva.`,
          },
        ],
      },
    ];
  }

  if (docType === 'readme') {
    return [
      {
        heading: `1. ${project.name.toUpperCase()} — README`,
        blocks: [
          { type: 'section', text: '1.1 Overview' },
          {
            type: 'paragraph',
            text: `${project.name} is an application built with ${c.stackList} across ${c.fileCount} source files. ${c.purpose} It organizes functionality into ${c.modCount} directories (${c.modNames}) and serves ${c.users}.`,
          },
          { type: 'section', text: '1.2 Tech Stack & Setup' },
          {
            type: 'paragraph',
            text: `Core technologies detected in the project include ${c.stackList}. ${c.techNote} Install dependencies and execute the package scripts below to run the project locally.`,
          },
          {
            type: 'code',
            code:
              c.scripts.length > 0
                ? c.scripts.map(([k, v]) => `npm run ${k}   # ${v}`).join('\n')
                : 'npm install\nnpm start',
            caption: 'Listing 1.1: Run Commands',
          },
          { type: 'section', text: '1.3 Repository Structure' },
          {
            type: 'code',
            code: codeFacts?.directoryTree || 'Directory tree unavailable.',
            caption: 'Listing 1.2: Project Directory Tree',
          },
          { type: 'section', text: '1.4 API Endpoints & Models' },
          {
            type: 'table',
            headers: ['Method', 'Path', 'Handler', 'File'],
            rows: routeRows,
            caption: 'Table 1.1: Detected API Endpoints',
          },
        ],
      },
    ];
  }

  if (docType === 'ppt') {
    return [
      {
        heading: '1. SLIDE 1–3: TITLE, PROBLEM & PROPOSED SYSTEM',
        blocks: [
          { type: 'section', text: 'Slide 1 — Title & Project Overview' },
          {
            type: 'paragraph',
            text: `Title: ${project.name}. Prepared by ${project.ownerName || 'Student'} (${project.rollNumber || 'Roll No'}) under ${project.guideName || 'Faculty Guide'} at ${project.institution || 'Institution'}. This presentation summarizes the problem context, architecture, UML/ER design, implementation, and testing results verified from ${c.fileCount} source files.`,
          },
          { type: 'section', text: 'Slide 2 — Problem Statement & Objectives' },
          {
            type: 'paragraph',
            text: `${c.purpose} Key objectives include automating manual workflows for ${c.users}, centralizing records across ${c.modelCount} structured schema models, and providing a responsive, easy-to-use interface.`,
          },
          { type: 'section', text: 'Slide 3 — Existing vs Proposed System' },
          {
            type: 'paragraph',
            text: `Traditional manual processes suffer from scattered data and slow turnaround. ${project.name} introduces a unified platform using ${c.stackList} with ${c.routeCount} dedicated endpoints (${c.routeSample}) for reliable tracking and validation.`,
          },
        ],
      },
      {
        heading: '2. SLIDE 4–7: ARCHITECTURE, UML & DATABASE DESIGN',
        blocks: [
          { type: 'section', text: 'Slide 4 — System Architecture' },
          {
            type: 'paragraph',
            text: `${c.modulesNote} Figure 4.1 shows how the frontend presentation layer communicates with backend API modules and database storage.`,
          },
          {
            type: 'figure',
            diagramKey: 'architecture',
            title: diagrams.architecture.title,
            mermaid: diagrams.architecture.code,
            caption: diagrams.architecture.caption,
          },
          { type: 'section', text: 'Slide 5 — Use Case & Sequence Flow' },
          {
            type: 'paragraph',
            text: `Actors (${c.users}) interact with system features mapped in the Use Case and Sequence diagrams below.`,
          },
          {
            type: 'figure',
            diagramKey: 'useCase',
            title: diagrams.useCase.title,
            mermaid: diagrams.useCase.code,
            caption: diagrams.useCase.caption,
          },
          {
            type: 'figure',
            diagramKey: 'sequence',
            title: diagrams.sequence.title,
            mermaid: diagrams.sequence.code,
            caption: diagrams.sequence.caption,
          },
          { type: 'section', text: 'Slide 6 — Database Design & ER Diagram' },
          {
            type: 'paragraph',
            text: `Data persistence is organized across ${c.modelCount} entity model(s) (${c.modelNames}) as illustrated in Figure 4.7.`,
          },
          {
            type: 'figure',
            diagramKey: 'er',
            title: diagrams.er.title,
            mermaid: diagrams.er.code,
            caption: diagrams.er.caption,
          },
        ],
      },
      {
        heading: '3. SLIDE 8–10: IMPLEMENTATION, TESTING & CONCLUSION',
        blocks: [
          { type: 'section', text: 'Slide 8 — Key Modules & Endpoints' },
          {
            type: 'table',
            headers: ['Method', 'Endpoint', 'Handler', 'File'],
            rows: routeRows.slice(0, 8),
            caption: 'Table 3.1: Implemented API Routes',
          },
          { type: 'section', text: 'Slide 9 — Testing & Results' },
          {
            type: 'paragraph',
            text: `${c.testingNote} All detected endpoints and validation flows were reviewed for reliable operation.`,
          },
          { type: 'section', text: 'Slide 10 — Conclusion & Future Scope' },
          {
            type: 'paragraph',
            text: `${project.name} fulfills its core goals with clean modular architecture. Future enhancements include expanded automated test coverage, analytics dashboards, and cloud CI/CD deployment.`,
          },
        ],
      },
    ];
  }

  // Default: Comprehensive 10-Chapter Academic Project Report (Priority 1 — matching Page 11 reference)
  return [
    {
      heading: '1. INTRODUCTION',
      blocks: [
        { type: 'section', text: '1.1 Introduction to the Project' },
        {
          type: 'paragraph',
          text: `${project.name} is a modern software application engineered using ${c.stackList} and analyzed directly from its ${c.fileCount} source files. ${c.purpose} By combining structured user interfaces with dedicated application logic across ${c.modCount} modules (${c.modNames}), the platform streamlines day-to-day operations and ensures consistent, reliable record management for all users.`,
        },
        { type: 'section', text: '1.2 Background' },
        {
          type: 'paragraph',
          text: `In many academic and organizational environments, routine workflows still rely on disconnected spreadsheets, paper registers, or ad-hoc messaging tools that make tracking status and accountability difficult. ${project.name} was conceived to bridge this gap by centralizing data capture, validation, and retrieval into a single web-accessible architecture powered by ${c.stackList}. TODO: student to confirm additional domain background references if required by your department.`,
        },
        { type: 'section', text: '1.3 Objective of the Project' },
        {
          type: 'paragraph',
          text: `The primary objective of ${project.name} is to deliver a dependable, maintainable, and intuitive digital system that solves the core operational problem accurately. ${c.purpose} Specifically, the project aims to expose clean application endpoints (${c.routeCount} route(s) including ${c.routeSample}), enforce structured data integrity across ${c.modelCount} database model(s) (${c.modelNames}), and reduce manual effort for ${c.users}.`,
        },
        { type: 'section', text: '1.4 Scope of the Project' },
        {
          type: 'paragraph',
          text: `The functional scope of this implementation covers end-to-end workflows tailored for ${c.users}. Codebase inspection confirms ${c.modCount} modular directories implementing user-facing screens, request handlers, and persistence schemas. While the current release focuses on the core functional workflows verified in the repository, its layered architecture allows additional roles, notifications, and reporting extensions to be added cleanly.`,
        },
        { type: 'section', text: '1.5 Organization of the Report' },
        {
          type: 'paragraph',
          text: `This report is organized into ten chapters to provide a systematic walkthrough of the project lifecycle. Chapter 1 introduces the problem context, objectives, and scope. Chapter 2 compares existing approaches with the proposed system. Chapter 3 details software requirement analysis and module descriptions. Chapter 4 presents system design with inline Architecture, DFD, UML, and ER diagrams. Chapters 5 and 6 cover hardware/software requirements and coding details, while Chapters 7 through 10 document testing, output screenshots, conclusion, future scope, and references.`,
        },
      ],
    },
    {
      heading: '2. LITERATURE SURVEY',
      blocks: [
        { type: 'section', text: '2.1 Existing System' },
        {
          type: 'paragraph',
          text: `Existing solutions for managing these workflows typically depend on manual logbooks, static forms, or fragmented legacy tools without unified database synchronization. In such setups, users must coordinate updates manually, making it hard to verify current status, enforce validation rules, or retrieve historical records quickly. TODO: student to confirm specific existing systems or literature papers reviewed in your survey.`,
        },
        { type: 'section', text: '2.2 Disadvantages of Existing System' },
        {
          type: 'paragraph',
          text: `Manual and disconnected workflows suffer from duplicated records, inconsistent formatting, delayed status visibility, and high administrative overhead. Without centralized schema validation or role-aware access paths, errors frequently propagate undetected and auditing past actions becomes time-consuming. These limitations motivate the transition to an automated, database-backed application.`,
        },
        { type: 'section', text: '2.3 Proposed System' },
        {
          type: 'paragraph',
          text: `To overcome the shortcomings of existing approaches, ${project.name} introduces a cohesive full-stack architecture built on ${c.stackList}. ${c.modulesNote} Every user interaction is routed through dedicated endpoints (${c.routeSample}) and validated against ${c.modelCount} structured database schema(s) (${c.modelNames}), guaranteeing real-time consistency across all connected roles (${c.users}).`,
        },
        { type: 'section', text: '2.4 Advantages of Proposed System' },
        {
          type: 'paragraph',
          text: `The proposed system delivers centralized persistence, rapid response times, structured validation, and clear role separation across ${c.modCount} codebase modules. Because data is stored in well-defined models (${c.modelNames}) and accessed via standardized endpoints, stakeholders gain immediate accuracy, reduced manual workload, and an extensible foundation for future enhancements.`,
        },
      ],
    },
    {
      heading: '3. SOFTWARE REQUIREMENT ANALYSIS',
      blocks: [
        { type: 'section', text: '3.1 Problem Definition' },
        {
          type: 'paragraph',
          text: `The core problem addressed by ${project.name} is the lack of a unified, verifiable digital workflow for ${c.users}. ${c.purpose} Solving this requires capturing structured user inputs, routing operations reliably across backend services, and persisting state cleanly so that every authorized actor sees accurate, up-to-date information.`,
        },
        { type: 'section', text: '3.2 Functional Requirements' },
        {
          type: 'paragraph',
          text: `Functional requirements specify the exact operations and services the software must provide to users. Based directly on static analysis of the repository, ${project.name} fulfills its functional requirements through ${c.routeCount} implemented API endpoints and route handlers listed in Table 3.1.`,
        },
        {
          type: 'table',
          headers: ['HTTP Method', 'Endpoint Path', 'Handler', 'Source File'],
          rows: routeRows,
          caption: 'Table 3.1: Functional Requirements Derived from API Endpoints',
        },
        { type: 'section', text: '3.3 Non-Functional Requirements' },
        {
          type: 'paragraph',
          text: `Non-functional requirements ensure the system remains secure, reliable, responsive, and maintainable under regular operation. ${
            codeFacts?.authDetected
              ? 'Authentication endpoints and token/password libraries were detected in the repository to safeguard protected routes.'
              : 'Security policies and access controls should be confirmed for production deployment (TODO: student to confirm auth requirements).'
          } Separating the codebase into ${c.modCount} focused directories further supports long-term maintainability and rapid debugging.`,
        },
        { type: 'section', text: '3.4 System Requirements' },
        {
          type: 'paragraph',
          text: `From a system perspective, ${project.name} relies on ${c.stackList} to coordinate client presentation, server-side request processing, and persistent storage. ${c.techNote} All runtime dependencies are declared explicitly in the repository manifests so the environment can be reproduced consistently across machines.`,
        },
        { type: 'section', text: '3.5 Modules Description' },
        {
          type: 'paragraph',
          text: `The architecture of ${project.name} is partitioned into ${c.modCount} logical modules (${c.modNames}) so that UI components, API routes, and database schemas evolve independently. Each module summarized below was derived directly from the files, routes, and models present in the repository.`,
        },
        {
          type: 'bullets',
          items: moduleSummaries.map((m) => `${m.moduleName}: ${m.summary}`),
        },
      ],
    },
    {
      heading: '4. SYSTEM DESIGN',
      blocks: [
        { type: 'section', text: '4.1 System Architecture' },
        {
          type: 'paragraph',
          text: `The system architecture of ${project.name} follows a modular multi-tier pattern separating the client presentation layer, application API layer, and persistent database layer. ${c.modulesNote} Figure 4.1 illustrates how user requests flow from the browser through backend modules to the database.`,
        },
        {
          type: 'figure',
          diagramKey: 'architecture',
          title: diagrams.architecture.title,
          mermaid: diagrams.architecture.code,
          caption: diagrams.architecture.caption,
        },
        { type: 'section', text: '4.2 Data Flow Diagram' },
        {
          type: 'paragraph',
          text: `The Data Flow Diagram (DFD) models how information enters the system from external entities (${c.users}), passes through input validation and core processing transformations, and interacts with the persistent data store. Figure 4.2 depicts the primary data pathways identified across the implemented modules.`,
        },
        {
          type: 'figure',
          diagramKey: 'dfd',
          title: diagrams.dfd.title,
          mermaid: diagrams.dfd.code,
          caption: diagrams.dfd.caption,
        },
        { type: 'section', text: '4.3 UML Diagrams' },
        {
          type: 'paragraph',
          text: `Unified Modeling Language (UML) diagrams provide standardized structural and behavioral views of ${project.name}. Subsections 4.3.1 through 4.3.3 present the Use Case, Activity, Sequence, and Class diagrams generated directly from the parsed roles, routes, and data models.`,
        },
        { type: 'subsection', text: '4.3.1 Use Case Diagram' },
        {
          type: 'paragraph',
          text: `The Use Case Diagram in Figure 4.3 captures the functional interactions between external actors (${c.users}) and the core capabilities exposed within the system boundary, including ${c.routeSample}.`,
        },
        {
          type: 'figure',
          diagramKey: 'useCase',
          title: diagrams.useCase.title,
          mermaid: diagrams.useCase.code,
          caption: diagrams.useCase.caption,
        },
        { type: 'subsection', text: '4.3.2 Activity and Sequence Diagram' },
        {
          type: 'paragraph',
          text: `Figures 4.4 and 4.5 detail the step-by-step control flow and chronological message exchanges between the user, frontend interface, backend API server, and database during primary operations.`,
        },
        {
          type: 'figure',
          diagramKey: 'activity',
          title: diagrams.activity.title,
          mermaid: diagrams.activity.code,
          caption: diagrams.activity.caption,
        },
        {
          type: 'figure',
          diagramKey: 'sequence',
          title: diagrams.sequence.title,
          mermaid: diagrams.sequence.code,
          caption: diagrams.sequence.caption,
        },
        { type: 'subsection', text: '4.3.3 Class Diagram' },
        {
          type: 'paragraph',
          text: `Figure 4.6 illustrates the static object/entity structure and field associations extracted from the repository's ${c.modelCount} schema model(s) (${c.modelNames}).`,
        },
        {
          type: 'figure',
          diagramKey: 'classDiagram',
          title: diagrams.classDiagram.title,
          mermaid: diagrams.classDiagram.code,
          caption: diagrams.classDiagram.caption,
        },
        { type: 'section', text: '4.4 Database Design' },
        {
          type: 'paragraph',
          text: `Database design organizes persistent application records into structured collections or tables with explicit field types and relational references. Table 4.1 summarizes every data model extracted from the codebase along with its ORM/engine and attributes.`,
        },
        {
          type: 'table',
          headers: ['Model', 'ORM / Engine', 'Fields'],
          rows: modelRows,
          caption: 'Table 4.1: Database Schema Specifications',
        },
        { type: 'section', text: '4.5 ER Diagram' },
        {
          type: 'paragraph',
          text: `The Entity-Relationship (ER) Diagram in Figure 4.7 visualizes the entities (${c.modelNames}), their attributes, and the cardinality relationships linking records across the database.`,
        },
        {
          type: 'figure',
          diagramKey: 'er',
          title: diagrams.er.title,
          mermaid: diagrams.er.code,
          caption: diagrams.er.caption,
        },
      ],
    },
    {
      heading: '5. SOFTWARE AND HARDWARE REQUIREMENTS',
      blocks: [
        { type: 'section', text: '5.1 Hardware Requirements' },
        {
          type: 'paragraph',
          text: `To develop, build, and run ${project.name} smoothly during demonstration and regular usage, a standard modern workstation or server environment is sufficient. Table 5.1 outlines the recommended minimum hardware specifications.`,
        },
        {
          type: 'table',
          headers: ['Component', 'Minimum Specification'],
          rows: [
            ['Processor', 'Intel Core i3 / AMD Ryzen 3 or higher (TODO: student to confirm)'],
            ['RAM', '4 GB minimum (8 GB recommended)'],
            ['Storage', '10 GB available disk space'],
          ],
          caption: 'Table 5.1: Hardware Requirements',
        },
        { type: 'section', text: '5.2 Software Requirements' },
        {
          type: 'paragraph',
          text: `The software environment encompasses the runtime frameworks, libraries, and database drivers declared in the project repository (${c.stackList}). Table 5.2 lists the parsed runtime packages and their manifest sources.`,
        },
        {
          type: 'table',
          headers: ['Package / Software', 'Manifest / Source', 'Role'],
          rows: depRows,
          caption: 'Table 5.2: Software Dependencies & Runtime Stack',
        },
      ],
    },
    {
      heading: '6. CODING',
      blocks: [
        { type: 'section', text: '6.1 Technologies Used' },
        {
          type: 'paragraph',
          text: `${project.name} is implemented using ${c.stackList}, combining responsive frontend rendering with structured backend API routing and database persistence. ${c.techNote} Using well-supported ecosystem packages ensures predictable builds and straightforward maintenance.`,
        },
        { type: 'section', text: '6.2 Module Implementation' },
        {
          type: 'paragraph',
          text: `The codebase consists of ${c.fileCount} analyzed source files arranged hierarchically across ${c.modCount} directories. Listing 6.1 displays the repository tree, followed by factual summaries of what each module implements.`,
        },
        {
          type: 'code',
          code: codeFacts?.directoryTree || 'Directory tree unavailable',
          caption: 'Listing 6.1: Repository Directory Structure',
        },
        {
          type: 'bullets',
          items: moduleSummaries.map((m) => `${m.moduleName}: ${m.summary}`),
        },
        { type: 'section', text: '6.3 Code Explanation' },
        {
          type: 'paragraph',
          text: c.snippet
            ? `Representative source logic from ${c.snippet.file} is shown in Listing 6.2. The module initializes dependencies, configures request or data handlers, and exports clean interfaces consumed by neighboring layers of ${project.name}.`
            : `Core modules coordinate input parsing, validation, and database persistence across ${c.modNames}. TODO: student to confirm representative code excerpt for detailed walkthrough.`,
        },
        ...(c.snippet
          ? [{ type: 'code', code: c.snippet.code, caption: `Listing 6.2: Representative Source Excerpt (${c.snippet.file})` }]
          : []),
      ],
    },
    {
      heading: '7. TESTING',
      blocks: [
        { type: 'section', text: '7.1 Testing Objectives' },
        {
          type: 'paragraph',
          text: `The primary objective of software testing for ${project.name} is to verify that all implemented endpoints, data schemas, and user workflows operate reliably without unhandled errors. ${c.testingNote} Systematic testing confirms both expected success paths and proper rejection of malformed or unauthorized inputs.`,
        },
        { type: 'section', text: '7.2 Test Cases' },
        {
          type: 'paragraph',
          text: `Table 7.1 presents a structured test case matrix covering the ${c.routeCount} detected API endpoints and core application flows. Each row defines the target feature, input conditions, expected response, and a status column for student verification.`,
        },
        {
          type: 'table',
          headers: ['Test ID', 'Target Feature', 'Input', 'Expected Result', 'Status'],
          rows: testRows,
          caption: 'Table 7.1: System Test Case Matrix',
        },
        { type: 'section', text: '7.3 Black Box Testing' },
        {
          type: 'paragraph',
          text: `Black-box testing evaluates ${project.name} strictly through its external interfaces—such as UI forms, buttons, and HTTP endpoints—without inspecting internal implementation branches. Valid inputs, boundary cases, and invalid payloads are submitted to verify accurate feedback messages and status codes. TODO: student to confirm observed UI black-box test results.`,
        },
        { type: 'section', text: '7.4 White Box Testing' },
        {
          type: 'paragraph',
          text: `White-box testing inspects internal control flow, conditional validation branches, middleware execution, and database query logic within ${c.modNames}. Reviewing these internal paths ensures edge conditions such as missing parameters or database errors are handled gracefully without crashing the server.`,
        },
        { type: 'section', text: '7.5 Testing Results' },
        {
          type: 'paragraph',
          text: `${c.testingNote} All statically identified routes and schema definitions align cleanly with the application architecture, and any remaining test execution logs should be finalized in Table 7.1 prior to submission.`,
        },
      ],
    },
    {
      heading: '8. OUTPUT SCREENSHOTS',
      blocks: [
        {
          type: 'paragraph',
          text: `This chapter is reserved for capturing actual runtime screenshots of ${project.name} in operation, such as the home dashboard, authentication screen, core workflow forms, and database/API output views. TODO: student to confirm and attach application screenshots with figure captions prior to final submission.`,
        },
      ],
    },
    {
      heading: '9. CONCLUSION',
      blocks: [
        {
          type: 'paragraph',
          text: `${project.name} successfully delivers an integrated software solution built on ${c.stackList} across ${c.fileCount} analyzed source files. By combining structured user workflows for ${c.users} with ${c.routeCount} endpoints and ${c.modelCount} database models (${c.modelNames}), the system addresses its core problem reliably and maintains a clean, modular codebase ready for academic evaluation.`,
        },
      ],
    },
    {
      heading: '10. FUTURE SCOPE',
      blocks: [
        { type: 'section', text: '10.1 Enhancements' },
        {
          type: 'paragraph',
          text: `Future iterations of ${project.name} can introduce automated notification pipelines, role-based analytics dashboards, richer search/filtering, and mobile-first progressive web support. Expanding automated end-to-end test suites will further strengthen confidence during continuous feature updates. TODO: student to confirm any domain-specific future enhancements.`,
        },
        { type: 'section', text: '10.2 Recommendations' },
        {
          type: 'paragraph',
          text: `For production deployment, it is recommended to enforce environment-based secret management, configure automated database backups, enable centralized error logging, and set up CI/CD checks on every repository push so code quality and documentation remain synchronized.`,
        },
      ],
    },
    {
      heading: 'REFERENCES / BIBLIOGRAPHY',
      blocks: [
        {
          type: 'bullets',
          items: [
            `Official documentation for detected frameworks and packages (${c.stackList}).`,
            'IEEE Recommended Practice for Software Requirements Specifications (IEEE Std 830).',
            'TODO: student to confirm specific textbooks, research papers, or web articles referenced.',
          ],
        },
      ],
    },
  ];
}

function buildEmployeeChapters(docType, project, codeFacts) {
  const docMeta = getDocTypeMeta(docType);
  const summary = (project.explanation?.summary || '').trim() || 'TODO: confirm project / engagement summary.';
  const stack = (codeFacts?.techStack || []).join(', ') || 'Standard Stack';
  return [
    {
      heading: `1. ${docMeta.name.toUpperCase()}`,
      blocks: [
        { type: 'section', text: '1.1 Executive Summary' },
        {
          type: 'paragraph',
          text: `This ${docMeta.name} covers ${project.name} (${stack}). ${summary} Prepared for internal team review, stakeholder alignment, and operational tracking.`,
        },
        { type: 'section', text: '1.2 Key Details & Action Items' },
        {
          type: 'table',
          headers: ['Field', 'Details'],
          rows: [
            ['Document Type', docMeta.name],
            ['Project / Engagement', project.name],
            ['Owner', project.ownerName || 'Owner'],
            ['Date', new Date().toISOString().slice(0, 10)],
            ['Files / Routes Analyzed', codeFacts ? `${codeFacts.fileCount} files, ${codeFacts.routes?.length || 0} routes` : 'N/A'],
            ['Approval / Next Step', 'TODO: confirm sign-off and next milestone'],
          ],
          caption: `Table 1.1: ${docMeta.name} Summary`,
        },
      ],
    },
  ];
}

export function generateStructuredDocument({ project, docType, codeFacts, moduleSummaries, diagrams }) {
  const docMeta = getDocTypeMeta(docType);
  const portal = docMeta.portal || project.portal || 'student';
  const ctx = buildContext(project, codeFacts, moduleSummaries);
  const frontMatter = buildFrontMatter(project, docMeta, codeFacts, diagrams, ctx);
  const chapters =
    portal === 'employee'
      ? buildEmployeeChapters(docType, project, codeFacts)
      : buildStudentChapters(docMeta.id, project, codeFacts, moduleSummaries, diagrams);

  const htmlContent = chaptersToHtml(chapters);
  const todos = extractTodoMarkers(htmlContent + '\n' + frontMatter.abstract);

  return {
    docType: docMeta.id,
    title: `${project.name} - ${docMeta.name}`,
    portal,
    frontMatter,
    chapters,
    htmlContent,
    todos,
    todoCount: todos.length,
  };
}
