import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { store } from '../db/store.js';
import { enqueueDocJob } from '../queue/jobQueue.js';
import { analyzeCodeDirectory, cloneGithubRepo } from '../services/codeParser.js';
import { generateFollowUpQuestions } from '../services/questionnaire.js';

const router = express.Router();

function verifyGithubSignature(rawBody, signatureHeader) {
  if (!signatureHeader || !env.githubWebhookSecret) return true; // allow unsigned dev hooks if header omitted
  const expected =
    'sha256=' +
    crypto.createHmac('sha256', env.githubWebhookSecret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
  } catch {
    return false;
  }
}

router.post('/github', async (req, res) => {
  try {
    const sig = req.headers['x-hub-signature-256'];
    if (sig && req.rawBody && !verifyGithubSignature(req.rawBody, sig)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const payload = req.body || {};
    const repoUrl = payload.repository?.html_url || payload.repository?.clone_url || payload.repoUrl || '';
    const ref = payload.ref || '';
    const branch = ref.replace('refs/heads/', '') || payload.branch || 'main';
    const commitSha = payload.after || payload.head_commit?.id || '';

    const project = await store.findProjectByRepoUrl(repoUrl);
    if (!project) {
      return res.status(404).json({
        error: `No project connected to repository ${repoUrl || '(missing)'}`,
      });
    }

    let codeFacts = project.latestCodeFacts;
    if (repoUrl && project.sourceType === 'github') {
      try {
        const cloneDir = path.join(env.uploadsDir, `${project.id}-hook-${Date.now()}`);
        await cloneGithubRepo(repoUrl, cloneDir, branch);
        codeFacts = analyzeCodeDirectory(cloneDir, project.name);
      } catch {
        // Keep existing code facts if remote clone cannot reach network (e.g., offline demo)
      }
    }

    const questions = generateFollowUpQuestions(
      codeFacts,
      project.explanation || {},
      project.questionnaire?.answers || {}
    );

    await store.saveProject({
      ...project,
      latestCodeFacts: codeFacts,
      questionnaire: {
        questions,
        answers: project.questionnaire?.answers || {},
      },
      webhookEvents: [
        {
          receivedAt: new Date().toISOString(),
          branch,
          commitSha,
          pusher: payload.pusher?.name || 'github',
        },
        ...(project.webhookEvents || []),
      ].slice(0, 20),
    });

    const jobId = uuidv4();
    const job = await enqueueDocJob(jobId, {
      projectId: project.id,
      docType: payload.docType || 'project-report',
      pushTrigger: 'github-webhook',
      commitSha,
    });

    res.status(202).json({
      received: true,
      projectId: project.id,
      branch,
      commitSha,
      job,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
