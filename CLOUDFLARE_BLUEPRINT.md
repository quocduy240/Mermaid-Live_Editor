# Cloudflare Deployment Blueprint — `mermaidliveeditor`

## Provisioned Cloudflare Resources
- **Worker Name**: `mermaidliveeditor`
- **D1 Database**: `mermaidliveeditor-db` (`1d77f060-4682-436d-a8cd-6a536ea71117`)
- **KV Namespace**: `mermaidliveeditor-kv` (`32fde741317f407dae6b7fcba035d0b6`)
- **R2 Bucket**: `mermaidliveeditor-r2`

## Architecture
- **Frontend SPA**: Built with Vite + React (`npm run build` -> `./dist`), served directly by Cloudflare Workers `[assets]` with `single-page-application` routing.
- **Edge API**: one Hono app (`src/interfaces/http/createApp.ts`) shared by the Worker (`src/worker/index.ts`)
  and the Node dev server (`server.ts`). Clean Architecture: `src/domain` → `src/use-cases` → `src/interfaces`
  → `src/infrastructure` + `src/composition`.
  - `GET /api/health` — runtime, bindings and whether AI is configured
  - `GET /api/diagrams` — list cloud diagrams (**admin**)
  - `POST /api/diagrams` — save diagram + SVG/PNG snapshots (**admin**, 60 writes/min/IP)
  - `GET /api/diagrams/:slug` — read one diagram (public, used by share links)
  - `PUT /api/diagrams/:slug` — update in place, same slug, `version + 1` (**admin**)
  - `DELETE /api/diagrams/:slug` — delete record, cache and snapshots (**admin**)
  - `POST /api/ai/diagram` — Gemini text → Mermaid / repair (**admin**, 20/h/IP, `AI_DAILY_LIMIT`/day)
  - `POST /api/ai/visuals` — Gemini paragraph → 3 visual suggestions, Mermaid + AntV Infographic (**admin**, same AI quota)
  - `GET /s/:slug` — share page with Open Graph tags, forwards to the editor
  - `GET /i/:slug.png`, `GET /i/:slug.svg`, `GET /i/:slug.og.png` — public images (ETag, CORS, 5 min cache);
    infographics have PNG/OG only
  - `GET /assets/r2/:slug` — legacy SVG URL (kept for old links)

**Admin** = `Authorization: Bearer <ADMIN_TOKEN>`. Errors are always `{ "error": { "code", "message" } }`;
infrastructure errors are logged and returned as `500 Internal error`.

## Secrets & variables
```bash
npx wrangler secret put ADMIN_TOKEN      # random string, 32+ chars
npx wrangler secret put GEMINI_API_KEY
```
`[vars]` in `wrangler.toml`: `GEMINI_MODEL`, `AI_DAILY_LIMIT`, `AI_HOURLY_LIMIT`, `WRITE_LIMIT_PER_MINUTE`.

## Deploy Commands
1. Apply D1 schema migrations to the remote database (run inside the project folder; includes `0002_version_png.sql` and `0003_og_image.sql`):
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
