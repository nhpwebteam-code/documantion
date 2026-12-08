import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import mongoose from 'mongoose';
import AdmZip from 'adm-zip';
import { initDatabase } from '../src/db/store.js';
import { initQueue } from '../src/queue/jobQueue.js';
import { runGenerationPipeline } from '../src/services/pipeline.js';
import { createApp } from '../src/app.js';
import { createSampleMernProjectOnDisk } from '../src/services/sampleProject.js';

async function waitForJob(baseUrl, jobId) {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${baseUrl}/api/jobs/${jobId}`);
    const { job } = await res.json();
    if (job.status === 'completed') return job;
    if (job.status === 'failed') throw new Error(job.error || 'Job failed');
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Job timed out');
}

test('HTTP API: zip upload -> generate -> review gate -> export -> GitHub webhook v2', async () => {
  await initDatabase();
  await initQueue(runGenerationPipeline);
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const sampleDir = createSampleMernProjectOnDisk();
  let createdDocIds = [];

  try {
    // 1. Zip upload
    const zip = new AdmZip();
    zip.addLocalFolder(sampleDir);
    const zipBuf = zip.toBuffer();

    const form = new FormData();
    form.append('archive', new Blob([zipBuf], { type: 'application/zip' }), 'campus-hostel.zip');
    form.append('name', 'Campus Hostel API Test');
    form.append('repoUrl', 'https://github.com/demo/campus-hostel-api-test');

    const uploadRes = await fetch(`${baseUrl}/api/projects/upload-zip`, { method: 'POST', body: form });
    assert.equal(uploadRes.status, 201);
    const { project, codeFacts } = await uploadRes.json();
    assert.ok(codeFacts.routes.length >= 5);

    // 2. Generate v1 draft
    const genRes = await fetch(`${baseUrl}/api/projects/${project.id}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ docType: 'project-report', fontFamily: 'Times New Roman' }),
    });
    assert.equal(genRes.status, 202);
    const { job: job1 } = await genRes.json();
    const done1 = await waitForJob(baseUrl, job1.id);
    const docId1 = done1.documentId;
    createdDocIds.push(docId1);

    // 3. Review gate MUST block unreviewed export with 403
    const blockedExport = await fetch(`${baseUrl}/api/documents/${docId1}/export/docx`);
    assert.equal(blockedExport.status, 403);

    // 4. Mark draft reviewed -> unlocks export
    const revRes = await fetch(`${baseUrl}/api/documents/${docId1}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewed: true, reviewerName: 'Student' }),
    });
    assert.equal(revRes.status, 200);

    const okDocx = await fetch(`${baseUrl}/api/documents/${docId1}/export/docx`);
    assert.equal(okDocx.status, 200);
    const docxBytes = Buffer.from(await okDocx.arrayBuffer());
    assert.equal(docxBytes.subarray(0, 2).toString('utf8'), 'PK');

    // 5. GitHub webhook push creates v2 while preserving v1
    const hookRes = await fetch(`${baseUrl}/api/webhooks/github`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repository: { html_url: 'https://github.com/demo/campus-hostel-api-test' },
        ref: 'refs/heads/main',
        after: 'abc1234',
        docType: 'project-report',
      }),
    });
    assert.equal(hookRes.status, 202);
    const { job: job2 } = await hookRes.json();
    const done2 = await waitForJob(baseUrl, job2.id);
    createdDocIds.push(done2.documentId);

    const doc2Res = await fetch(`${baseUrl}/api/documents/${done2.documentId}`);
    const { document: doc2 } = await doc2Res.json();
    assert.equal(doc2.versionNumber, 2);
    assert.equal(doc2.pushTrigger, 'github-webhook');

    // Verify v1 still exists untouched
    const doc1Res = await fetch(`${baseUrl}/api/documents/${docId1}`);
    const { document: doc1 } = await doc1Res.json();
    assert.equal(doc1.versionNumber, 1);
    assert.equal(doc1.reviewed, true);
  } finally {
    for (const id of createdDocIds) {
      await fetch(`${baseUrl}/api/documents/${id}`, { method: 'DELETE' }).catch(() => {});
    }
    fs.rmSync(sampleDir, { recursive: true, force: true });
    server.close();
    await mongoose.disconnect().catch(() => {});
  }
});
