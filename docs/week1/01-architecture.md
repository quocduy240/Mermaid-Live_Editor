# Bước 1 — Kiến trúc nền + quy ước (đọc trước mọi bước)

## 1. Hiện trạng (để AI Studio hiểu đúng repo)

- Frontend: React 19 + Vite 8 + Tailwind 4, Mermaid 12, `svg2roughjs` (chế độ vẽ tay), `svg-pan-zoom`.
- `src/App.tsx` (~600 dòng) giữ state chính; các panel trong `src/components/*`.
- Tiện ích: `src/utils/mermaidRenderer.ts` (`parseMermaid`, `renderMermaid`, `renderAndPlaceDiagram`),
  `src/utils/export.ts` (SVG/PNG/clipboard), `src/utils/cloudApi.ts` (gọi `/api/diagrams`).
- Backend có **2 bản trùng lặp**:
  - `server.ts`: Express + Vite middleware, lưu file JSON trong `.data/` (chạy trong AI Studio, `npm run dev`).
  - `src/worker/index.ts`: Hono trên Cloudflare Workers, dùng D1 + KV + R2 (production).
- Hợp đồng dữ liệu: `src/shared/cloudContracts.ts` (zod).
- Test hiện tại dùng `node:test` (5 file `*.test.ts`), nhưng `package.json` chưa có script `test`.
- `@google/genai` đã có trong dependencies nhưng **chưa được dùng**.

## 2. Mục tiêu kiến trúc

Gom logic backend về **một Hono app duy nhất**, chạy được trên cả Node (AI Studio) và Worker (Cloudflare).
Chỉ phần lưu trữ khác nhau, được tiêm vào qua interface (Dependency Injection).

```
src/
  domain/            # thực thể, value object, lỗi domain — KHÔNG import gì từ lớp ngoài
  use-cases/         # nghiệp vụ, chỉ phụ thuộc domain + các port (interface)
  interfaces/
    http/            # Hono app, routes, middleware, ánh xạ lỗi -> HTTP
    ports.ts         # (hoặc đặt port trong use-cases/ports) interface cho repo/AI/storage
  infrastructure/
    cloudflare/      # D1DiagramRepository, KvCache, R2BlobStore, KvRateLimiter
    node/            # FileDiagramRepository, FsBlobStore, MemoryRateLimiter (dev / AI Studio)
    gemini/          # GeminiDiagramAi
    browser/         # MermaidValidator, HttpDiagramAiClient (dùng ở frontend)
  composition/
    worker.ts        # tạo container cho Cloudflare -> export default app
    node.ts          # tạo container cho server.ts
  components/ utils/ types/ shared/   # GIỮ NGUYÊN, chỉ sửa khi bước yêu cầu
```

Quy tắc phụ thuộc: `domain` ← `use-cases` ← `interfaces` ← `infrastructure`/`composition`.
Lớp trong **không bao giờ** import lớp ngoài.

### Port tối thiểu (đặt ở `src/use-cases/ports.ts`)

```ts
// src/use-cases/ports.ts
export interface DiagramRepository {
  list(limit: number): Promise<Diagram[]>;
  findBySlug(slug: string): Promise<Diagram | null>;
  insert(d: Diagram): Promise<void>;
  update(d: Diagram): Promise<void>;
  delete(slug: string): Promise<void>;
}
export interface BlobStore {
  put(key: string, body: string | Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: ReadableStream | Uint8Array; contentType: string } | null>;
  delete(key: string): Promise<void>;
}
export interface DiagramCache {
  get(slug: string): Promise<Diagram | null>;
  set(d: Diagram): Promise<void>;
  invalidate(slug: string): Promise<void>;
}
export interface RateLimiter {
  /** trả về false nếu đã vượt hạn mức */
  consume(bucket: string, limit: number, windowSeconds: number): Promise<boolean>;
}
export interface Clock { now(): number }
export interface IdGenerator { uuid(): string; slugSuffix(): string }
```

## 3. Bước 1 cần làm

1. Tạo cấu trúc thư mục ở trên và các port.
2. Chuyển logic CRUD sơ đồ hiện có (list/get/save/delete/short link/đọc snapshot) thành use-case:
   `ListDiagrams`, `GetDiagram`, `SaveDiagram`, `DeleteDiagram`, `ResolveShortLink`, `GetSnapshot`.
3. Tạo `src/interfaces/http/createApp.ts`: hàm `createApp(container)` trả về Hono app có đủ route hiện tại
   (`/api/health`, `/api/diagrams*`, `/s/:slug`, `/assets/r2/:slug`), **giữ nguyên URL và format JSON trả về**
   để frontend không phải đổi.
4. `src/worker/index.ts` chỉ còn: dựng container Cloudflare, gọi `createApp`, fallback `ASSETS.fetch`.
5. `server.ts`: thay toàn bộ route Express bằng Hono app chạy qua `@hono/node-server`
   (`getRequestListener`), mount trước Vite middleware. Dữ liệu dev vẫn ở `.data/`.
6. Thêm dependency: `@hono/node-server`; dev: `jest`, `ts-jest`, `@types/jest`.

## 4. Quy ước code (bắt buộc ở mọi bước)

- TypeScript strict (`"strict": true` cho cả `tsconfig.json` và `tsconfig.worker.json`; sửa lỗi phát sinh).
- SOLID, DI qua constructor; use-case là class có method `execute(input)`.
- Chỉ dùng `async/await`, không dùng `.then/.catch`.
- Lỗi nghiệp vụ là class kế thừa `DomainError` (`src/domain/errors.ts`), mỗi lỗi có `code` cố định, ví dụ
  `DIAGRAM_NOT_FOUND`, `INVALID_DIAGRAM`, `UNAUTHORIZED`, `RATE_LIMITED`, `AI_UNAVAILABLE`, `AI_GENERATION_FAILED`.
- Middleware lỗi ở `interfaces/http` ánh xạ `DomainError` → HTTP status + `{ error: { code, message } }`.
  Lỗi không xác định → 500 với message chung `"Internal error"`. **Không bao giờ** trả nguyên lỗi D1/SQL/Gemini ra HTTP;
  chỉ log phía server.
- Đầu mỗi khối code có comment đường dẫn file, ví dụ `// src/use-cases/SaveDiagram.ts`.

## 5. Test

- Thêm Jest chạy ESM gốc, transform bằng `@swc/jest` (repo dùng TypeScript 7 nên `ts-jest` không chạy được;
  Hono chỉ có bản ESM nên cần `node --experimental-vm-modules`). **Đã triển khai** trong `jest.config.mjs`.
- `package.json`:
  - `"test": "jest"`
  - `"test:legacy": "tsx --test src/**/*.test.ts"` (giữ 5 test `node:test` cũ).
- Test Jest mới đặt cạnh mã nguồn với đuôi `*.spec.ts` (đuôi `*.test.ts` vẫn dành cho test `node:test` cũ).
- Use-case test **mock toàn bộ port**, không chạm D1/KV/R2/filesystem/Gemini.
- Bước 1 tối thiểu: test `SaveDiagram` (tạo slug, lưu snapshot khi có SVG, ghi cache), `GetDiagram`
  (cache hit, cache miss → repo → ghi cache, không tìm thấy → `DiagramNotFoundError`), `DeleteDiagram`
  (xoá repo + cache + blob).

## 6. Tiêu chí xong bước 1

- `npm run lint` và `npm test` xanh.
- `npm run dev` chạy, lưu/mở/xoá sơ đồ trong Cloud Library như trước.
- `npm run cf:dev` chạy với D1/KV/R2 local, hành vi giống hệt.
- `server.ts` không còn định nghĩa route API riêng.
