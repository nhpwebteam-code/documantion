function sanitizeId(str) {
  return (
    String(str || 'node')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/^_+/, '')
      .slice(0, 32) || 'Node'
  );
}

export function generateMermaidDiagrams(codeFacts, explanation = {}) {
  const stack = codeFacts?.techStack || [];
  const routes = codeFacts?.routes || [];
  const models = codeFacts?.models || [];
  const modules = codeFacts?.modules || [];

  const hasFrontend =
    stack.some((s) => /React|Next|Vue|Tailwind/i.test(s)) ||
    modules.some((m) => /client|frontend|src\/components|pages/i.test(m.name));
  const hasBackend = routes.length > 0 || stack.some((s) => /Express|Fastify|Node|Python/i.test(s));
  const hasDb = models.length > 0 || stack.some((s) => /Mongo|Prisma|SQL/i.test(s));

  // 1. System Architecture Diagram (4.1)
  const archLines = ['flowchart TD'];
  archLines.push('  U["End User / Browser"]');
  if (hasFrontend) {
    archLines.push('  FE["Presentation Layer (Frontend UI)"]');
    archLines.push('  U --> FE');
  }
  if (hasBackend) {
    archLines.push('  API["Application & REST API Layer"]');
    archLines.push(hasFrontend ? '  FE -->|"HTTP / JSON"| API' : '  U -->|"HTTP Requests"| API');
    if (codeFacts?.authDetected) {
      archLines.push('  AUTH["Auth & Access Control Middleware"]');
      archLines.push('  API --> AUTH');
    }
    const routeModules = modules.filter((m) => m.routes?.length > 0).slice(0, 4);
    if (routeModules.length > 0) {
      routeModules.forEach((m, idx) => {
        const nid = `MOD_${idx}`;
        archLines.push(`  ${nid}["Module: ${m.name.replace(/"/g, "'")}"]`);
        archLines.push(`  API --> ${nid}`);
        if (hasDb) archLines.push(`  ${nid} --> DB`);
      });
    } else if (hasDb) {
      archLines.push('  API --> DB');
    }
  }
  if (hasDb) {
    const dbLabel =
      models.length > 0
        ? `Database (${models.map((m) => m.name).slice(0, 4).join(', ')})`
        : 'Database Layer';
    archLines.push(`  DB[("${dbLabel.replace(/"/g, "'")}")]`);
    if (!hasBackend && hasFrontend) archLines.push('  FE --> DB');
  }
  if (!hasFrontend && !hasBackend && !hasDb) {
    archLines.push('  CORE["Application Core Modules"]');
    archLines.push('  U --> CORE');
  }

  // 2. Data Flow Diagram (DFD) (4.2)
  const dfdLines = ['flowchart LR'];
  const rawActors = (explanation.targetUsers || '')
    .split(/[,;.\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2 && s.length < 32)
    .slice(0, 3);
  const actors = rawActors.length > 0 ? rawActors : ['User', 'Administrator'];
  dfdLines.push(`  EXT["${actors[0].replace(/"/g, "'")}"]`);
  dfdLines.push('  P1(("1.0 Request Validation"))');
  dfdLines.push('  P2(("2.0 Core Processing"))');
  dfdLines.push('  D1[("D1: Application Data Store")]');
  dfdLines.push('  EXT -->|"Input Data / Request"| P1');
  dfdLines.push('  P1 -->|"Validated Payload"| P2');
  dfdLines.push('  P2 -->|"Write / Query"| D1');
  dfdLines.push('  D1 -->|"Fetched Records"| P2');
  dfdLines.push('  P2 -->|"Formatted Output"| EXT');

  // 3. Use Case Diagram (4.3.1)
  const useCaseLines = ['flowchart LR'];
  actors.forEach((actor, idx) => {
    useCaseLines.push(`  A${idx}(["${actor.replace(/"/g, "'")}"])`);
  });
  const ucItems = [];
  if (codeFacts?.authDetected) ucItems.push('Register / Login & Auth');
  for (const r of routes.slice(0, 5)) {
    ucItems.push(`${r.method} ${r.path}`);
  }
  if (ucItems.length === 0) {
    for (const m of modules.slice(0, 4)) ucItems.push(`Manage ${m.name}`);
  }
  if (ucItems.length === 0) ucItems.push('Execute Core System Workflow');

  useCaseLines.push('  subgraph System ["System Boundary"]');
  ucItems.forEach((uc, idx) => {
    useCaseLines.push(`    UC${idx}("${uc.replace(/"/g, "'")}")`);
  });
  useCaseLines.push('  end');
  ucItems.forEach((_, uIdx) => {
    const actorIdx = uIdx === ucItems.length - 1 && actors.length > 1 ? 1 : 0;
    useCaseLines.push(`  A${actorIdx} --> UC${uIdx}`);
  });

  // 4. Activity Diagram (4.3.2a)
  const activityLines = ['flowchart TD'];
  activityLines.push('  Start(["Start"]) --> Input["User Submits Input / Action"]');
  if (codeFacts?.authDetected) {
    activityLines.push('  Input --> Auth{"Authenticated?"}');
    activityLines.push('  Auth -->|"No"| Login["Prompt Login / Return 401"]');
    activityLines.push('  Login --> Input');
    activityLines.push('  Auth -->|"Yes"| Validate["Validate Request Payload"]');
  } else {
    activityLines.push('  Input --> Validate["Validate Request Payload"]');
  }
  activityLines.push('  Validate --> Process["Execute Module Business Logic"]');
  activityLines.push(hasDb ? '  Process --> Save[("Persist / Query Database")]' : '  Process --> Render["Prepare Output"]');
  if (hasDb) activityLines.push('  Save --> Render["Return JSON / UI Response"]');
  activityLines.push('  Render --> Stop(["End"])');

  // 5. Sequence Diagram (4.3.2b)
  const seqLines = ['sequenceDiagram'];
  seqLines.push('  actor User');
  seqLines.push(`  participant UI as ${hasFrontend ? 'Frontend Client' : 'Client'}`);
  seqLines.push(`  participant Server as ${hasBackend ? 'Backend API' : 'App Service'}`);
  if (hasDb) seqLines.push('  participant DB as Database');
  const primaryRoute = routes[0];
  if (codeFacts?.authDetected) {
    seqLines.push('  User->>UI: Enter credentials');
    seqLines.push('  UI->>Server: POST /auth/login');
    if (hasDb) seqLines.push('  Server->>DB: Verify user record');
    if (hasDb) seqLines.push('  DB-->>Server: User verified');
    seqLines.push('  Server-->>UI: Issue session / JWT token');
  }
  if (primaryRoute) {
    seqLines.push(`  User->>UI: Trigger ${primaryRoute.path}`);
    seqLines.push(`  UI->>Server: ${primaryRoute.method} ${primaryRoute.path}`);
    if (hasDb) {
      seqLines.push('  Server->>DB: Query / Save entity');
      seqLines.push('  DB-->>Server: Result set');
    }
    seqLines.push('  Server-->>UI: 200 OK JSON');
    seqLines.push('  UI-->>User: Render updated interface');
  } else {
    seqLines.push('  User->>UI: Trigger action');
    seqLines.push('  UI->>Server: Execute handler');
    seqLines.push('  Server-->>UI: Response payload');
  }

  // 6. Class Diagram (4.3.3)
  const classLines = ['classDiagram'];
  if (models.length > 0) {
    for (const model of models.slice(0, 6)) {
      const clsName = sanitizeId(model.name);
      classLines.push(`  class ${clsName} {`);
      for (const f of (model.fields || []).slice(0, 7)) {
        classLines.push(`    +${sanitizeId(f.type || 'String')} ${sanitizeId(f.name)}`);
      }
      classLines.push('  }');
      for (const f of model.fields || []) {
        if (f.ref) {
          const target = sanitizeId(f.ref);
          if (target !== clsName) classLines.push(`  ${clsName} --> ${target} : ${sanitizeId(f.name)}`);
        }
      }
    }
  } else {
    classLines.push('  class ApplicationController {');
    classLines.push('    +handleRequest()');
    classLines.push('  }');
  }

  // 7. ER Diagram (4.5)
  const erLines = ['erDiagram'];
  if (models.length > 0) {
    const modelNames = new Set(models.map((m) => m.name.toUpperCase()));
    for (const model of models.slice(0, 8)) {
      const entityName = sanitizeId(model.name).toUpperCase();
      erLines.push(`  ${entityName} {`);
      const fields = (model.fields || []).slice(0, 8);
      if (fields.length === 0) {
        erLines.push('    string id "Primary identifier"');
      } else {
        for (const f of fields) {
          erLines.push(`    ${sanitizeId(f.type || 'string').toLowerCase()} ${sanitizeId(f.name)}`);
        }
      }
      erLines.push('  }');
      for (const f of model.fields || []) {
        if (f.ref) {
          const target = sanitizeId(f.ref).toUpperCase();
          if (modelNames.has(target) || target !== entityName) {
            erLines.push(`  ${target} ||--o{ ${entityName} : "references ${sanitizeId(f.name)}"`);
          }
        }
      }
    }
  } else {
    erLines.push('  PROJECT_DATA {\n    string id "TODO student to confirm schema"\n  }');
  }

  return {
    architecture: {
      title: 'System Architecture Diagram',
      caption: 'Figure 4.1: System Architecture Diagram',
      code: archLines.join('\n'),
    },
    dfd: {
      title: 'Data Flow Diagram (DFD)',
      caption: 'Figure 4.2: Data Flow Diagram (DFD)',
      code: dfdLines.join('\n'),
    },
    useCase: {
      title: 'Use Case Diagram',
      caption: 'Figure 4.3: Use Case Diagram',
      code: useCaseLines.join('\n'),
    },
    activity: {
      title: 'Activity Diagram',
      caption: 'Figure 4.4: Activity Diagram',
      code: activityLines.join('\n'),
    },
    sequence: {
      title: 'Sequence Diagram',
      caption: 'Figure 4.5: Sequence Diagram',
      code: seqLines.join('\n'),
    },
    classDiagram: {
      title: 'Class Diagram',
      caption: 'Figure 4.6: Class Diagram',
      code: classLines.join('\n'),
    },
    er: {
      title: 'Entity-Relationship (ER) Diagram',
      caption: 'Figure 4.7: Entity-Relationship (ER) Diagram',
      code: erLines.join('\n'),
    },
  };
}
