// src/worker/index.ts
import { containerForWorker, type WorkerEnv } from '../composition/worker';
import { createApp } from '../interfaces/http/createApp';

const app = createApp((bindings) => containerForWorker(bindings as WorkerEnv));

// Everything that is not API / short link / image goes to the SPA static assets.
app.all('*', (c) => (c.env as WorkerEnv).ASSETS.fetch(c.req.raw));

export default app;
