import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { getDbMode, store } from './db/store.js';
import { getJobStatus, getQueueMode, listJobs } from './queue/jobQueue.js';
import projectsRouter from './routes/projects.js';
import documentsRouter from './routes/documents.js';
import webhooksRouter from './routes/webhooks.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dbMode: getDbMode(),
      queueMode: getQueueMode(),
      llmMode: env.openaiApiKey ? 'openai' : env.geminiApiKey ? 'gemini' : 'code-grounded-synthesizer',
    });
  });

  app.get('/api/dashboard', async (_req, res) => {
    const [projects, documents, activities] = await Promise.all([
      store.listProjects(),
      store.listDocuments(),
      store.listActivities(12),
    ]);
    res.json({
      stats: {
        totalDocuments: documents.length,
        totalProjects: projects.length,
        reviewedDocuments: documents.filter((d) => d.reviewed).length,
        userGroups: 2,
        dbMode: getDbMode(),
        queueMode: getQueueMode(),
      },
      activities,
      projects,
      documents,
    });
  });

  app.get('/api/jobs', (_req, res) => {
    res.json({ jobs: listJobs() });
  });

  app.get('/api/jobs/:id', (req, res) => {
    const job = getJobStatus(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ job });
  });

  app.use('/api/projects', projectsRouter);
  app.use('/api/documents', documentsRouter);
  app.use('/api/webhooks', webhooksRouter);

  const clientDist = path.resolve(env.serverRoot, '../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
