import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const DEFAULT_EDGE_PATHS = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].filter(Boolean);

export function resolveBrowserExecutable() {
  for (const candidate of DEFAULT_EDGE_PATHS) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore invalid path
    }
  }
  return null;
}

export const env = {
  port: Number(process.env.PORT || 4000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/docuhub',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  llmProvider: process.env.LLM_PROVIDER || 'auto',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET || 'docuhub-dev-secret',
  serverRoot: SERVER_ROOT,
  dataDir: path.join(SERVER_ROOT, 'data'),
  uploadsDir: path.join(SERVER_ROOT, 'uploads'),
  exportsDir: path.join(SERVER_ROOT, 'exports'),
};

for (const dir of [env.dataDir, env.uploadsDir, env.exportsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
