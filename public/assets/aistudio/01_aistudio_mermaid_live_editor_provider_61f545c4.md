# Hướng dẫn AI Studio (Phía Provider): Nâng cấp `Mermaid Live Editor` để tích hợp vào `bo3dinhduong.duyvo.win`

Nạp file `.md` này vào **Google AI Studio** của dự án **[Mermaid-Live\_Editor](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fquocduy240%2FMermaid-Live_Editor)** (`mermaidliveeditor` — chạy tại `https://mermaid.duyvo.win/`). File này đi cặp với `02_aistudio_bo3dinhduong_consumer.md` (nạp cho dự án `bo3dinhduong.duyvo.win`) và dùng chung **Hợp đồng Giao tiếp (Shared Contract v1)** để hai AI Studio code khớp 100% với nhau.

## 1. Hợp đồng Giao tiếp Chung (Shared Contract v1 — BẮT BUỘC GIỮ NGUYÊN)

Hai Worker cùng nằm trong một tài khoản Cloudflare và giao tiếp nội bộ qua **Cloudflare Service Bindings (Workers RPC)** ở độ trễ ~0ms, không đi qua mạng public và không tốn thêm phí request:

| Thông số hợp đồng | Giá trị chuẩn (Khóa cứng ở cả 2 dự án) |
| :--- | :--- |
| Tên Worker Provider (`wrangler.toml`) | `mermaidliveeditor` |
| Tên Named Entrypoint (RPC Class) | `MermaidService` |
| Tên Binding bên Consumer (`bo3`) | `MERMAID_SVC` |
| Mã phân vùng dự án (`projectKey`) | `'bo3dinhduong'` |
| URL Public trực tiếp (tùy chọn) | `https://mermaid.duyvo.win/i/<slug>.png` và `/i/<slug>.svg` |
| URL Mở trình soạn thảo (cho Admin) | `https://mermaid.duyvo.win/s/<slug>` |

### Interface TypeScript dùng chung (Shared RPC Signature)

```ts
export interface RpcDiagramSummary {
  slug: string;
  title: string;
  projectKey: string;
  diagramType?: string;
  rough: boolean;
  version: number;
  hasPng: boolean;
  hasSvg: boolean;
  updatedAt: number;
}

export interface RpcDiagramImageResult {
  found: boolean;
  bytes?: ArrayBuffer;
  contentType?: string;
  etag?: string;
}

export interface MermaidServiceRpc {
  listDiagrams(projectKey?: string): Promise<RpcDiagramSummary[]>;
  getDiagramImage(slug: string, format: 'png' | 'svg'): Promise<RpcDiagramImageResult>;
  generateDiagram(
    request: {
      sourceText: string;
      kind?: string;
      direction?: string;
      language?: string;
      detail?: string;
    },
    callerId?: string
  ): Promise<{ code: string }>;
  repairDiagram(code: string, error: string, callerId?: string): Promise<{ code: string }>;
}
```

## 2. Lý do kiến trúc phải dùng Service Binding RPC cho `bo3dinhduong.duyvo.win`

Qua kiểm tra header production của `https://bo3dinhduong.duyvo.win/`:
* Trang `bo3` đang bật **CSP rất chặt** (`img-src 'self' data: https://i.ytimg.com; connect-src 'self'`) và **`Cross-Origin-Opener-Policy: same-origin`**.
* Khi `mermaidliveeditor` cung cấp `getDiagramImage(slug, format)` và `listDiagrams('bo3dinhduong')` qua **Workers RPC**, Worker của `bo3` có thể tự proxy ảnh ngay tại cùng domain (`https://bo3dinhduong.duyvo.win/diagrams/<slug>.png`) và nạp danh sách sơ đồ cho Admin mà **không phải nới lỏng CSP/COOP** và **không bao giờ lộ `ADMIN_TOKEN`** ra trình duyệt.

## 3. Prompt Giao việc cho Google AI Studio (Dự án `Mermaid-Live_Editor`)

```markdown
Bạn là Senior Full-Stack Engineer chuyên về Cloudflare Workers (Hono, D1, KV, R2, Workers RPC) và Clean Architecture.
Hãy nâng cấp kho mã nguồn `Mermaid-Live_Editor` để vừa vá lỗi production hiện tại vừa đóng vai trò Provider RPC (`MermaidService`) cho dự án `bo3dinhduong.duyvo.win`.

### NGUYÊN TẮC BẮT BUỘC
1. Giữ nguyên kiến trúc Clean Architecture 4 lớp (`domain` -> `use-cases` -> `interfaces/http` -> `infrastructure` / `composition`).
2. Không dùng Node-only APIs (`fs`, `path`, `express`) trong code Worker.
3. Giữ tương thích ngược 100% với các route hiện có (`/api/*`, `/i/:slug.png`, `/i/:slug.svg`, `/s/:slug`, `/assets/r2/:slug`).
4. Mọi câu lệnh SQL trong migration D1 chỉ dùng cú pháp SQLite đơn giản, không dùng CTE phức tạp.
5. `npm run lint` và `npm run test:all` phải pass 100% sau khi hoàn tất.

---

### BƯỚC 1: Migration `0003_project_and_soft_delete.sql` (Phân vùng `bo3dinhduong` & Xóa mềm)
Tạo file `migrations/0003_project_and_soft_delete.sql`:
```sql
ALTER TABLE diagrams ADD COLUMN project_key TEXT NOT NULL DEFAULT 'general';
ALTER TABLE diagrams ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE diagrams ADD COLUMN deleted_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_diagrams_project_active
  ON diagrams (project_key, deleted_at, updated_at DESC);
```

Cập nhật `Diagram`, `DiagramDraft`, `SaveCloudDiagramSchema`, `CloudDiagramRecord`, `D1DiagramRepository`, `LocalStores`, `fakes.ts`:
- Thêm `projectKey` (mặc định `'general'`, chỉ cho phép `^[a-z0-9-]{1,32}$`) và `tags: string[]` (tối đa 10 tag).
- `list(limit, projectKey?)`: mặc định chỉ lấy `deleted_at IS NULL`; nếu có `projectKey` thì lọc thêm `AND project_key = ?`.
- `DELETE /api/diagrams/:slug`: mặc định thực hiện **Soft Delete** (`UPDATE diagrams SET deleted_at = ? WHERE slug = ?`, xóa KV cache, **KHÔNG xóa file trên R2** để tránh vỡ ảnh 404 trên các bài viết `bo3dinhduong.duyvo.win` đang nhúng). Chỉ xóa cứng DB + R2 khi có query `?hard=1`.
- Thêm `POST /api/diagrams/:slug/restore` (qua `requireAdmin`) để khôi phục bản ghi đã xóa mềm (`deleted_at = NULL`).
- Trong `CloudLibraryPanel.tsx`: thêm dropdown chọn dự án khi lưu và lọc (`all`, `general`, `bo3dinhduong`, `phucthoshop`, `nangtambanle`, `nhantri`, `byd`, `video-studio`).

---

### BƯỚC 2: Export Named Entrypoint `MermaidService` trong `src/worker/index.ts`
Giữ `export default app`, bổ sung `export class MermaidService extends WorkerEntrypoint<WorkerEnv>` khớp chính xác **Shared Contract v1**:
1. `async listDiagrams(projectKey?: string)`:
   - Gọi `containerForWorker(this.env).listDiagrams.execute(projectKey)`.
   - Trả về mảng `RpcDiagramSummary[]` gồm `{ slug, title, projectKey, diagramType, rough, version, hasPng: Boolean(d.pngKey), hasSvg: Boolean(d.svgKey), updatedAt }`.
2. `async getDiagramImage(slug: string, format: 'png' | 'svg')`:
   - Gọi `containerForWorker(this.env).getDiagramImage.execute({ slug, format })`.
   - Đọc stream thành `ArrayBuffer` (qua `new Response(image.blob.body).arrayBuffer()`) để truyền an toàn qua Workers RPC (giới hạn 32 MiB; ảnh PNG tối đa 5 MB, SVG tối đa 2 MB nên hoàn toàn nằm gọn trong giới hạn).
   - Trả về `{ found: true, bytes, contentType: format === 'svg' ? 'image/svg+xml; charset=utf-8' : 'image/png', etag: image.etag }`.
   - Nếu `DiagramImageNotFoundError` hoặc `InvalidSlugError`, trả về `{ found: false }` thay vì ném exception.
3. `async generateDiagram(request, callerId = 'bo3dinhduong')`:
   - Gọi `containerForWorker(this.env).requestDiagramFromAi.execute({ mode: 'generate', request }, callerId)`.
4. `async repairDiagram(code: string, error: string, callerId = 'bo3dinhduong')`:
   - Gọi `containerForWorker(this.env).requestDiagramFromAi.execute({ mode: 'repair', code, error }, callerId)`.

---

### BƯỚC 3: Vá kiểm tra Schema ở `/api/health` & Xác thực Token ở `AdminTokenModal`
- Thêm `checkSchema()` trong `D1DiagramRepository` (`SELECT id, version, r2_png_key, project_key, deleted_at FROM diagrams LIMIT 0`) và đưa `schemaOk: boolean` vào JSON của `GET /api/health` để phát hiện ngay nếu quên chạy `wrangler d1 migrations apply --remote`.
- Thêm `GET /api/auth/verify` (bảo vệ bằng `requireAdmin`) và cập nhật `AdminTokenModal.tsx` gọi xác thực trước khi lưu token vào `localStorage`.
- Trong `ShareModal.tsx`: đổi CDN `mermaid@11` thành `mermaid@12` và thêm nút copy nhanh cú pháp shortcode cho `bo3`: `[diagram slug="{slug}" caption="{title}"]`.

---

### BƯỚC 4: Viết Test & Báo cáo
- Bổ sung Jest test cho Soft Delete, lọc `projectKey = 'bo3dinhduong'`, và các hàm của `MermaidService`.
- Chạy `npm run lint && npm run test:all` và liệt kê các file đã sửa.
```

## 4. Lệnh triển khai bắt buộc trên macOS (Chạy Provider TRƯỚC Consumer)

```bash
# 1. Apply cả migration 0002 (đang thiếu trên prod) và 0003 lên Remote D1
npx wrangler d1 migrations apply mermaidliveeditor-db --remote

# 2. Thiết lập GEMINI_API_KEY (nếu /api/health vẫn đang báo ai: false)
npx wrangler secret put GEMINI_API_KEY

# 3. Deploy Worker Provider (phải deploy trước khi deploy bo3dinhduong)
npm run cf:deploy

# 4. Xác minh nhanh
curl -s https://mermaid.duyvo.win/api/health
```
