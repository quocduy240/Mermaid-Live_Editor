// server.ts
import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { getRequestListener } from '@hono/node-server';
import { createServer as createViteServer } from 'vite';
import { containerForNode } from './src/composition/node';
import { createApp } from './src/interfaces/http/createApp';

const PORT = Number(process.env.PORT || 3000);
const API_PREFIXES = ['/api/', '/s/', '/assets/r2/', '/i/'];

async function startServer(): Promise<void> {
  const container = containerForNode();
  // Same Hono app as the Cloudflare Worker, backed by local file storage.
  const api = createApp(() => container);
  const apiListener = getRequestListener(api.fetch);

  const app = express();

  // Route API traffic to Hono before Vite/static handling. Express must not
  // parse bodies here: Hono reads the raw request itself.
  app.use((req, res, next) => {
    if (API_PREFIXES.some((prefix) => req.path.startsWith(prefix))) {
      void apiListener(req, res);
      return;
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mermaid Live Editor server listening on http://localhost:${PORT}`);
    if (!process.env.ADMIN_TOKEN) {
      console.warn('ADMIN_TOKEN is not set: cloud library writes and AI are disabled.');
    }
  });
}

void startServer();
