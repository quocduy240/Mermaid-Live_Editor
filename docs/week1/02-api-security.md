# Bước 2 — Bảo mật API, rate limit, lọc SVG, cập nhật sơ đồ

## 1. Vấn đề hiện tại

- `GET /api/diagrams`, `POST /api/diagrams`, `DELETE /api/diagrams/:slug` **không có xác thực**:
  ai cũng có thể liệt kê, thêm, hoặc xoá toàn bộ thư viện.
- `sanitizeSvgForStorage` lọc bằng regex: chỉ bỏ `<script>` và `on*=`, còn lọt `javascript:` trong
  `href`/`xlink:href`, `<foreignObject>` chứa HTML, `<iframe>`, `<use href="data:...">`.
- Chưa có cách **cập nhật** một sơ đồ: mỗi lần lưu tạo slug mới, nên link ảnh nhúng sẽ không ổn định.

## 2. Xác thực bằng admin token

- Secret mới: `ADMIN_TOKEN` (Cloudflare: `wrangler secret put ADMIN_TOKEN`; AI Studio: thêm vào Secrets;
  local: `.dev.vars` và `.env`). Cập nhật `.env.example` và `.dev.vars.example` (chỉ để giá trị mẫu).
- Port mới `AuthVerifier { verify(token: string | null): Promise<boolean> }`, bản cài đặt so sánh
  **thời gian hằng** (constant-time) với `ADMIN_TOKEN`. Nếu `ADMIN_TOKEN` rỗng → mọi request cần quyền đều bị từ chối.
- Middleware `requireAdmin` đọc header `Authorization: Bearer <token>`. Sai/thiếu → `UnauthorizedError` → 401.

| Route | Quyền |
|---|---|
| `GET /api/health` | công khai |
| `GET /s/:slug`, `GET /assets/r2/:slug`, `GET /i/*` (bước 4) | công khai |
| `GET /api/diagrams/:slug` | công khai (cần cho link chia sẻ) |
| `GET /api/diagrams` (liệt kê) | **admin** |
| `POST /api/diagrams`, `PUT /api/diagrams/:slug`, `DELETE /api/diagrams/:slug` | **admin** |
| `POST /api/ai/*` (bước 3) | **admin** |

### Frontend

- Thêm `src/components/AdminTokenModal.tsx`: ô nhập token, nút Lưu/Xoá, lưu vào `localStorage`
  key `mle.adminToken`. Mở từ Navbar (icon `KeyRound` của lucide-react) và tự mở khi API trả 401.
- `src/utils/cloudApi.ts`: mọi request gắn `Authorization` nếu có token; đọc lỗi dạng `{ error: { code, message } }`.
- Cloud Library khi chưa có token: hiện thông báo "Nhập admin token để dùng thư viện cloud" thay cho danh sách.

## 3. Rate limit

- Port `RateLimiter` (đã khai báo ở bước 1).
  - Cloudflare: `KvRateLimiter` dùng key `rl:<bucket>:<cửa sổ thời gian>`, TTL = cửa sổ. Chấp nhận sai số nhỏ do KV
    eventually consistent.
  - Node: `MemoryRateLimiter` (Map trong bộ nhớ).
- Áp dụng: các route ghi tối đa **60 request/phút** theo IP (`CF-Connecting-IP`, fallback `x-forwarded-for`).
  Hạn mức cho AI được đặt ở bước 3. Vượt hạn mức → `RateLimitedError` → 429.

## 4. Lọc SVG chắc chắn hơn

Thay `sanitizeSvgForStorage` bằng value object `SafeSvg` trong `src/domain/SafeSvg.ts`
(thuần chuỗi, không dùng DOM để chạy được trên Worker):

- Bắt buộc bắt đầu bằng `<svg` (cho phép `<?xml` đứng trước). Kích thước tối đa 2 MB.
- Loại bỏ toàn bộ các phần tử: `script`, `foreignObject`, `iframe`, `object`, `embed`, `audio`, `video`.
- Loại bỏ mọi thuộc tính `on*`.
- Loại bỏ `href` / `xlink:href` có giá trị bắt đầu bằng `javascript:`, `data:text/html`, hoặc bất kỳ `data:` nào
  không phải `data:image/(png|jpeg|gif|webp)`.
- Nếu sau khi lọc không còn thẻ `<svg` hợp lệ → `InvalidSvgError`.

Lưu ý: sơ đồ có `foreignObject` (Mermaid dùng nó cho nhãn HTML) sẽ mất chữ trong bản lưu.
Vì vậy ở frontend, **khi chụp snapshot để lưu**, render lại sơ đồ với `htmlLabels: false`
(`flowchart.htmlLabels = false` và `htmlLabels = false` ở config gốc) vào một container ẩn, rồi mới lấy SVG.
Viết hàm `renderSnapshotSvg(code, config, rough)` trong `src/utils/snapshot.ts`. Không thay đổi cách hiển thị trong editor.

Giữ nguyên header CSP sandbox hiện có ở `/assets/r2/:slug`.

## 5. Cập nhật sơ đồ (slug ổn định)

- Use-case `UpdateDiagram`: tìm theo slug (không thấy → 404), cập nhật `title/code/config/rough/diagramType`,
  ghi đè snapshot SVG (và PNG ở bước 4), `updated_at = now`, xoá cache rồi ghi lại.
- Route `PUT /api/diagrams/:slug` (admin), body dùng chung schema `SaveCloudDiagramSchema`.
- Thêm cột `version INTEGER NOT NULL DEFAULT 1` (migration mới `migrations/0002_version.sql`),
  tăng 1 mỗi lần cập nhật. Dùng cho cache ảnh ở bước 4.
- Cloud Library: khi đang mở một sơ đồ từ cloud, nút "Lưu" đổi thành "Cập nhật" (gọi PUT);
  thêm "Lưu thành bản mới" (gọi POST).

## 6. Test Jest

- `SafeSvg`: các trường hợp `<script>`, `onload=`, `javascript:` trong href, `foreignObject`,
  `data:text/html`, ảnh `data:image/png` hợp lệ được giữ, chuỗi không phải SVG bị từ chối.
- `UpdateDiagram`: không tìm thấy → lỗi; tăng `version`; xoá rồi ghi lại cache; ghi đè blob.
- Middleware `requireAdmin` (test qua `app.request()` của Hono với container mock): thiếu token → 401,
  sai token → 401, đúng token → đi tiếp; lỗi repo giả lập dạng `D1_ERROR: ...` → 500 với body **không** chứa `D1_ERROR`.
- Rate limiter mock trả `false` → 429.

## 7. Tiêu chí xong

- Gọi `curl -X DELETE https://<host>/api/diagrams/<slug>` khi không có token → 401.
- Link chia sẻ `/s/<slug>` vẫn mở được mà không cần token.
- Cập nhật một sơ đồ giữ nguyên slug, `version` tăng.
