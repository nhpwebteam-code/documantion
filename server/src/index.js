import { env } from './config/env.js';
import { initDatabase } from './db/store.js';
import { initQueue } from './queue/jobQueue.js';
import { runGenerationPipeline } from './services/pipeline.js';
import { createApp } from './app.js';

async function start() {
  await initDatabase();
  await initQueue(runGenerationPipeline);
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[DocuHub Server] Listening on http://localhost:${env.port}`);
  });
}

start();
