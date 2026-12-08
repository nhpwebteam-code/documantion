import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { env } from '../config/env.js';

let redisConnection = null;
let bullQueue = null;
let bullWorker = null;
let queueMode = 'in-process';

const jobs = new Map();
let jobProcessor = null;

export async function initQueue(processorFn) {
  jobProcessor = processorFn;

  try {
    const conn = new IORedis(env.redisUrl, {
      maxRetriesPerRequest: null,
      connectTimeout: 1500,
      retryStrategy: () => null,
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Redis timeout')), 1600);
      conn.once('ready', () => {
        clearTimeout(timer);
        resolve();
      });
      conn.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    redisConnection = conn;
    bullQueue = new Queue('docuhub-generation', { connection: redisConnection });
    bullWorker = new Worker(
      'docuhub-generation',
      async (job) => {
        return await jobProcessor(job.data, (progress, stage) => {
          updateJobState(job.id, { progress, stage, status: 'processing' });
          job.updateProgress({ progress, stage }).catch(() => {});
        });
      },
      { connection: redisConnection }
    );
    queueMode = 'bullmq-redis';
    console.log('[Queue] Connected to BullMQ + Redis:', env.redisUrl);
  } catch {
    if (redisConnection) {
      redisConnection.disconnect();
      redisConnection = null;
    }
    queueMode = 'in-process';
    console.log('[Queue] Redis not reachable, using in-process BullMQ-compatible async runner');
  }

  return { mode: queueMode };
}

export function getQueueMode() {
  return queueMode;
}

function updateJobState(jobId, patch) {
  const existing = jobs.get(jobId) || { id: jobId };
  jobs.set(jobId, { ...existing, ...patch, updatedAt: new Date().toISOString() });
}

export async function enqueueDocJob(jobId, payload) {
  updateJobState(jobId, {
    id: jobId,
    status: 'queued',
    progress: 5,
    stage: 'Queued for processing',
    projectId: payload.projectId,
    docType: payload.docType,
    documentId: payload.documentId || null,
    createdAt: new Date().toISOString(),
  });

  if (queueMode === 'bullmq-redis' && bullQueue) {
    await bullQueue.add('generate-doc', payload, { jobId });
    return jobs.get(jobId);
  }

  // In-process async runner mimicking BullMQ lifecycle
  setImmediate(async () => {
    try {
      updateJobState(jobId, { status: 'processing', progress: 15, stage: 'Analyzing code facts' });
      const result = await jobProcessor(payload, (progress, stage, extra = {}) => {
        updateJobState(jobId, { status: 'processing', progress, stage, ...extra });
      });
      updateJobState(jobId, {
        status: 'completed',
        progress: 100,
        stage: 'Draft ready for student review',
        documentId: result?.id || payload.documentId,
        result,
      });
    } catch (err) {
      updateJobState(jobId, {
        status: 'failed',
        progress: 100,
        stage: 'Generation failed',
        error: err?.message || String(err),
      });
    }
  });

  return jobs.get(jobId);
}

export function getJobStatus(jobId) {
  return jobs.get(jobId) || null;
}

export function listJobs() {
  return Array.from(jobs.values()).sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );
}
