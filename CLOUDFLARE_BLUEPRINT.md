# Cloudflare Deployment Blueprint — `mermaidliveeditor`

## Provisioned Cloudflare Resources
- **Worker Name**: `mermaidliveeditor`
- **D1 Database**: `mermaidliveeditor-db` (`1d77f060-4682-436d-a8cd-6a536ea71117`)
- **KV Namespace**: `mermaidliveeditor-kv` (`32fde741317f407dae6b7fcba035d0b6`)
- **R2 Bucket**: `mermaidliveeditor-r2`

## Architecture
- **Frontend SPA**: Built with Vite + React (`npm run build` -> `./dist`), served directly by Cloudflare Workers `[assets]` with `single-page-application` routing.
- **Edge API (`src/worker/index.ts`)**: Hono router handling `/api/*`, `/s/*`, and `/assets/r2/*` via `run_worker_first`:
  - `GET /api/health` — Binding health check (`DB`, `KV`, `R2`)
  - `GET /api/diagrams` — Lists saved cloud diagrams from D1
  - `POST /api/diagrams` — Saves diagram metadata/code to D1, caches in KV, and stores sanitized SVG snapshot in R2
  - `GET /api/diagrams/:slug` — Reads diagram from KV cache with D1 fallback
  - `DELETE /api/diagrams/:slug` — Removes diagram from D1, KV, and R2
  - `GET /s/:slug` — Resolves short link from KV/D1 and redirects to `/#<pako:...>`
  - `GET /assets/r2/:slug` — Streams stored SVG snapshot from R2 with sandbox CSP

## Deploy Commands
1. Apply D1 schema migration to remote database:
   ```bash
   npm run cf:migrate:remote
   ```
2. Build client bundle and deploy Worker + Static Assets to Cloudflare:
   ```bash
   npm run cf:deploy
   ```
3. (Optional) Local Wrangler preview with local D1/KV/R2 emulation:
   ```bash
   npm run cf:migrate:local
   npm run cf:dev
   ```
