import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import AdmZip from 'adm-zip';

const execFileAsync = promisify(execFile);

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
]);

const CODE_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.mjs',
  '.cjs',
  '.py',
  '.java',
  '.go',
  '.rb',
  '.php',
  '.cs',
  '.sql',
  '.prisma',
  '.json',
  '.md',
  '.yml',
  '.yaml',
  '.env.example',
]);

const MAX_FILE_BYTES = 250 * 1024;
const MAX_TOTAL_FILES = 350;

export function extractZipToDir(zipBuffer, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const zip = new AdmZip(zipBuffer);
  zip.extractAllTo(destDir, true);

  // If zip contains a single top-level directory, unwrap it for cleaner paths
  const entries = fs.readdirSync(destDir, { withFileTypes: true }).filter((e) => !e.name.startsWith('__MACOSX'));
  if (entries.length === 1 && entries[0].isDirectory()) {
    return path.join(destDir, entries[0].name);
  }
  return destDir;
}

export async function cloneGithubRepo(repoUrl, destDir, branch = 'main') {
  fs.mkdirSync(destDir, { recursive: true });
  const cleanUrl = repoUrl.trim();
  try {
    await execFileAsync('git', ['clone', '--depth', '1', '--branch', branch, cleanUrl, destDir], {
      timeout: 30000,
    });
  } catch {
    // Retry without explicit branch (handles master/default branch)
    await execFileAsync('git', ['clone', '--depth', '1', cleanUrl, destDir], {
      timeout: 30000,
    });
  }
  return destDir;
}

function collectFiles(rootDir) {
  const files = [];

  function walk(currentDir, depth = 0) {
    if (files.length >= MAX_TOTAL_FILES || depth > 8) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (files.length >= MAX_TOTAL_FILES) break;
      if (IGNORE_DIRS.has(entry.name) || entry.name.startsWith('.git')) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const isInteresting =
          CODE_EXTENSIONS.has(ext) ||
          entry.name === 'Dockerfile' ||
          entry.name === 'requirements.txt' ||
          entry.name === '.env.example';
        if (!isInteresting) continue;
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size <= MAX_FILE_BYTES) {
            files.push({
              relPath,
              fullPath,
              name: entry.name,
              ext,
              size: stat.size,
            });
          }
        } catch {
          // skip unreadable file
        }
      }
    }
  }

  walk(rootDir);
  return files;
}

function buildDirectoryTree(files) {
  const treeLines = [];
  const seenDirs = new Set();
  for (const file of files.slice(0, 120)) {
    const parts = file.relPath.split('/');
    for (let i = 0; i < parts.length - 1; i++) {
      const dirKey = parts.slice(0, i + 1).join('/');
      if (!seenDirs.has(dirKey)) {
        seenDirs.add(dirKey);
        treeLines.push(`${'  '.repeat(i)}📁 ${parts[i]}/`);
      }
    }
    treeLines.push(`${'  '.repeat(parts.length - 1)}📄 ${parts[parts.length - 1]}`);
  }
  return treeLines.join('\n');
}

function parsePackageJson(content, relPath) {
  try {
    const pkg = JSON.parse(content);
    return {
      relPath,
      name: pkg.name || '',
      version: pkg.version || '',
      description: pkg.description || '',
      scripts: pkg.scripts || {},
      dependencies: Object.keys(pkg.dependencies || {}),
      devDependencies: Object.keys(pkg.devDependencies || {}),
    };
  } catch {
    return null;
  }
}

function extractRoutes(content, relPath) {
  const routes = [];
  const lowerPath = relPath.toLowerCase();

  // Express / Fastify router patterns: router.get('/path', ...), app.post('/api/...', ...)
  const expressRegex = /\b(?:app|router|server)\.(get|post|put|patch|delete|all)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*([^)\n]{1,80})/gi;
  let match;
  while ((match = expressRegex.exec(content)) !== null) {
    routes.push({
      method: match[1].toUpperCase(),
      path: match[2],
      handler: match[3].replace(/\s+/g, ' ').trim().slice(0, 60),
      file: relPath,
    });
  }

  // Flask / FastAPI decorators: @app.route('/path', methods=['GET']) or @router.get('/path')
  const pyRegex = /@(?:app|router|bp|blueprint)\.(route|get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]([^)]*)\)/gi;
  while ((match = pyRegex.exec(content)) !== null) {
    const decorator = match[1].toUpperCase();
    let method = decorator === 'ROUTE' ? 'GET' : decorator;
    const methodsMatch = /methods\s*=\s*\[([^\]]+)\]/i.exec(match[3] || '');
    if (methodsMatch) {
      method = methodsMatch[1].replace(/['"\s]/g, '').toUpperCase();
    }
    routes.push({
      method,
      path: match[2],
      handler: 'Python route handler',
      file: relPath,
    });
  }

  // Next.js App Router API routes
  if (lowerPath.includes('/api/') && (lowerPath.endsWith('route.js') || lowerPath.endsWith('route.ts'))) {
    const methodRegex = /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b/g;
    while ((match = methodRegex.exec(content)) !== null) {
      const apiPath = '/' + relPath.replace(/^.*?\/app\//, '').replace(/\/route\.(js|ts)$/, '');
      routes.push({
        method: match[1],
        path: apiPath,
        handler: `Next.js ${match[1]} handler`,
        file: relPath,
      });
    }
  }

  return routes;
}

function extractDatabaseModels(content, relPath) {
  const models = [];

  // Mongoose Schema: new mongoose.Schema({ ... }) or new Schema({ ... })
  const mongooseRegex = /(?:const|let|var)\s+(\w+)\s*=\s*new\s+(?:mongoose\.)?Schema\s*\(\s*\{([\s\S]*?)\}\s*(?:,|\))/g;
  let match;
  while ((match = mongooseRegex.exec(content)) !== null) {
    const rawName = match[1].replace(/Schema$/i, '');
    const body = match[2];
    const fields = [];
    const fieldRegex = /^\s*([a-zA-Z_]\w*)\s*:\s*(?:\{([^}]*)\}|([A-Za-z0-9_.\[\]]+))/gm;
    let fMatch;
    while ((fMatch = fieldRegex.exec(body)) !== null) {
      const fieldName = fMatch[1];
      if (['type', 'required', 'default', 'ref', 'enum', 'unique', 'trim', 'timestamps'].includes(fieldName)) continue;
      let fieldType = 'Mixed';
      let ref = null;
      let required = false;
      if (fMatch[2]) {
        const typeM = /type\s*:\s*([A-Za-z0-9_.]+)/.exec(fMatch[2]);
        if (typeM) fieldType = typeM[1].replace('mongoose.Schema.Types.', '');
        const refM = /ref\s*:\s*['"`](\w+)['"`]/.exec(fMatch[2]);
        if (refM) ref = refM[1];
        if (/required\s*:\s*true/.test(fMatch[2])) required = true;
      } else if (fMatch[3]) {
        fieldType = fMatch[3].replace(/,$/, '');
      }
      fields.push({ name: fieldName, type: fieldType, required, ref });
    }
    models.push({
      name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
      orm: 'Mongoose',
      file: relPath,
      fields: fields.slice(0, 20),
    });
  }

  // Prisma models
  if (relPath.endsWith('.prisma')) {
    const prismaRegex = /model\s+(\w+)\s*\{([\s\S]*?)\}/g;
    while ((match = prismaRegex.exec(content)) !== null) {
      const fields = [];
      for (const line of match[2].split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('@@')) continue;
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) {
          fields.push({
            name: parts[0],
            type: parts[1].replace('?', ''),
            required: !parts[1].endsWith('?'),
            ref: null,
          });
        }
      }
      models.push({ name: match[1], orm: 'Prisma', file: relPath, fields });
    }
  }

  // SQL CREATE TABLE
  const sqlRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?(\w+)[`"']?\s*\(([\s\S]*?)\);/gi;
  while ((match = sqlRegex.exec(content)) !== null) {
    const fields = [];
    for (const line of match[2].split('\n')) {
      const trimmed = line.trim().replace(/,$/, '');
      if (!trimmed || /^(PRIMARY|FOREIGN|UNIQUE|CONSTRAINT|INDEX|KEY)\b/i.test(trimmed)) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length >= 2) {
        fields.push({
          name: parts[0].replace(/[`"']/g, ''),
          type: parts[1],
          required: /NOT\s+NULL/i.test(trimmed),
          ref: null,
        });
      }
    }
    models.push({ name: match[1], orm: 'SQL', file: relPath, fields });
  }

  return models;
}

function extractKeyFunctionsAndComponents(content, relPath) {
  const symbols = [];
  const fnRegex = /(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_]\w*)\s*\(([^)]{0,80})\)/g;
  let match;
  while ((match = fnRegex.exec(content)) !== null) {
    symbols.push({ name: match[1], params: match[2].trim(), kind: 'function', file: relPath });
  }

  const arrowRegex = /export\s+(?:const|let)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?\(([^)]{0,80})\)\s*=>/g;
  while ((match = arrowRegex.exec(content)) !== null) {
    symbols.push({ name: match[1], params: match[2].trim(), kind: 'arrow-export', file: relPath });
  }

  const pyFnRegex = /^def\s+([A-Za-z_]\w*)\s*\(([^)]{0,80})\)\s*:/gm;
  while ((match = pyFnRegex.exec(content)) !== null) {
    symbols.push({ name: match[1], params: match[2].trim(), kind: 'python-def', file: relPath });
  }

  return symbols.slice(0, 12);
}

function detectModules(files, packageJsons, routes, models) {
  const groups = new Map();

  for (const file of files) {
    const parts = file.relPath.split('/');
    let moduleKey = parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join('/') : 'root';
    if (moduleKey === 'src' && parts.length > 2) {
      moduleKey = `${parts[0]}/${parts[1]}`;
    }
    if (!groups.has(moduleKey)) {
      groups.set(moduleKey, {
        name: moduleKey,
        files: [],
        routes: [],
        models: [],
        functions: [],
        snippet: '',
      });
    }
    groups.get(moduleKey).files.push(file.relPath);
  }

  for (const r of routes) {
    for (const mod of groups.values()) {
      if (mod.files.includes(r.file)) mod.routes.push(r);
    }
  }
  for (const m of models) {
    for (const mod of groups.values()) {
      if (mod.files.includes(m.file)) mod.models.push(m);
    }
  }

  return Array.from(groups.values()).slice(0, 20);
}

function inferTechStack(packageJsons, files) {
  const stack = new Set();
  const allDeps = new Set();

  for (const pkg of packageJsons) {
    for (const d of [...pkg.dependencies, ...pkg.devDependencies]) {
      allDeps.add(d.toLowerCase());
    }
  }

  if (allDeps.has('react') || files.some((f) => f.ext === '.jsx' || f.ext === '.tsx')) stack.add('React');
  if (allDeps.has('next')) stack.add('Next.js');
  if (allDeps.has('vue')) stack.add('Vue.js');
  if (allDeps.has('express')) stack.add('Express.js');
  if (allDeps.has('fastify')) stack.add('Fastify');
  if (allDeps.has('mongoose') || allDeps.has('mongodb')) stack.add('MongoDB / Mongoose');
  if (allDeps.has('prisma') || allDeps.has('@prisma/client')) stack.add('Prisma ORM');
  if (allDeps.has('pg') || allDeps.has('sequelize')) stack.add('PostgreSQL / SQL');
  if (allDeps.has('bullmq') || allDeps.has('redis') || allDeps.has('ioredis')) stack.add('Redis / BullMQ');
  if (allDeps.has('tailwindcss')) stack.add('Tailwind CSS');
  if (allDeps.has('jsonwebtoken') || allDeps.has('bcrypt') || allDeps.has('bcryptjs')) stack.add('JWT / Auth');
  if (allDeps.has('vite')) stack.add('Vite');
  if (files.some((f) => f.ext === '.py')) stack.add('Python');
  if (files.some((f) => f.name === 'requirements.txt')) stack.add('Python Packages');
  if (files.some((f) => f.ext === '.ts' || f.ext === '.tsx')) stack.add('TypeScript');
  if (packageJsons.length > 0) stack.add('Node.js');

  return Array.from(stack);
}

export function analyzeCodeDirectory(rootDir, projectNameHint = '') {
  const files = collectFiles(rootDir);
  const packageJsons = [];
  const routes = [];
  const models = [];
  const functions = [];
  const envVariables = new Set();
  let readmeContent = '';
  const keySnippets = [];

  for (const file of files) {
    let content = '';
    try {
      content = fs.readFileSync(file.fullPath, 'utf8');
    } catch {
      continue;
    }

    if (file.name.toLowerCase() === 'readme.md' && !readmeContent) {
      readmeContent = content.slice(0, 4000);
    }

    if (file.name === 'package.json') {
      const parsed = parsePackageJson(content, file.relPath);
      if (parsed) packageJsons.push(parsed);
    }

    if (file.name === '.env.example' || file.name === '.env.sample') {
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          envVariables.add(trimmed.split('=')[0].trim());
        }
      }
    }

    if (['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.py', '.prisma', '.sql'].includes(file.ext)) {
      const fileRoutes = extractRoutes(content, file.relPath);
      routes.push(...fileRoutes);

      const fileModels = extractDatabaseModels(content, file.relPath);
      models.push(...fileModels);

      const fileFns = extractKeyFunctionsAndComponents(content, file.relPath);
      functions.push(...fileFns);

      if (
        keySnippets.length < 4 &&
        (fileRoutes.length > 0 || fileModels.length > 0 || /server|app|index|main/i.test(file.name))
      ) {
        keySnippets.push({
          file: file.relPath,
          code: content.split('\n').slice(0, 26).join('\n'),
        });
      }
    }
  }

  const modules = detectModules(files, packageJsons, routes, models);
  for (const mod of modules) {
    mod.functions = functions.filter((fn) => mod.files.includes(fn.file)).slice(0, 10);
  }

  const techStack = inferTechStack(packageJsons, files);
  const primaryPkg = packageJsons[0] || {};
  const inferredName = projectNameHint || primaryPkg.name || path.basename(rootDir) || 'Untitled Project';

  const authDetected =
    routes.some((r) => /auth|login|register|signup|token/i.test(r.path)) ||
    packageJsons.some((p) =>
      [...p.dependencies, ...p.devDependencies].some((d) => /jwt|passport|auth|bcrypt/i.test(d))
    );

  return {
    analyzedAt: new Date().toISOString(),
    projectName: inferredName,
    fileCount: files.length,
    directoryTree: buildDirectoryTree(files),
    files: files.map((f) => ({ relPath: f.relPath, size: f.size, ext: f.ext })),
    readme: readmeContent,
    packageJsons,
    techStack,
    routes,
    models,
    functions: functions.slice(0, 50),
    modules,
    envVariables: Array.from(envVariables),
    authDetected,
    keySnippets,
  };
}
