# Bước 4 — API ảnh để nhúng vào các website khác

Mục tiêu: mỗi sơ đồ đã lưu có URL ảnh **ổn định**, dùng được trong bài viết ở các site khác
(bo3dinhduong, thucduongphuctho, tienkhang, daythemnhantri, ytuongkh, CMS…):

```html
<img src="https://mermaid.duyvo.win/i/quy-trinh-nau-gao-lut-ab12cd.png" alt="Quy trình nấu gạo lứt" loading="lazy">
```

## 1. Thiết kế

Worker **không** tự render Mermaid (cần DOM). Thay vào đó, trình duyệt tạo cả SVG lẫn PNG khi lưu/cập nhật
và upload lên, server chỉ lưu và phục vụ. Cách này đơn giản, nhanh và không cần thêm hạ tầng.

### Khi lưu / cập nhật (frontend)

- Dùng `renderSnapshotSvg` (bước 2, `htmlLabels: false`) để lấy SVG sạch.
- Tạo PNG từ SVG đó bằng canvas, **rộng 1600px**, nền trắng (hoặc nền tối nếu theme dark),
  padding 32px. Tách logic canvas hiện có trong `src/utils/export.ts` (`renderSvgToCanvas`) thành hàm nhận SVG string,
  để `downloadPNG` và snapshot dùng chung.
- Gửi kèm trong body `pngSnapshot` (base64, không có tiền tố `data:`), tối đa **5 MB** sau decode.
  Cập nhật `SaveCloudDiagramSchema` (thêm `pngSnapshot` tuỳ chọn) và giới hạn body JSON của server lên 8 MB.

### Server

- `SaveDiagram` / `UpdateDiagram`: nếu có `pngSnapshot` → kiểm tra magic bytes PNG (`89 50 4E 47 0D 0A 1A 0A`),
  sai → `InvalidImageError` (400); đúng → lưu blob `png/<slug>.png`. SVG lưu ở key hiện có `snapshots/<slug>.svg`.
- Use-case `GetDiagramImage`: input `{ slug, format: 'svg' | 'png' }` → `{ body, contentType, etag }`.
  ETag = `"<slug>-v<version>"`. Không có blob → `DiagramImageNotFoundError` (404).

### Route công khai

| Route | Mô tả |
|---|---|
| `GET /i/:slug.svg` | SVG, header như `/assets/r2` (CSP sandbox, `nosniff`) |
| `GET /i/:slug.png` | PNG |

Header chung:
- `Cache-Control: public, max-age=300, stale-while-revalidate=86400` (vì nội dung đổi được khi cập nhật)
- `ETag`; hỗ trợ `If-None-Match` → 304
- `Access-Control-Allow-Origin: *` (để site khác dùng được qua `fetch`/canvas)

Thêm `run_worker_first` trong `wrangler.toml`: `"/i/*"`. Giữ `/assets/r2/:slug` để tương thích ngược.

Sơ đồ lưu trước bước này chưa có PNG → `/i/<slug>.png` trả 404. Cloud Library hiện nhãn "Chưa có PNG — bấm Cập nhật".

## 2. Giao diện chia sẻ (`ShareModal.tsx`)

Khi sơ đồ đang mở đã được lưu cloud (có slug), thêm mục **"Nhúng vào website"** với các nút copy:

- URL ảnh PNG, URL ảnh SVG
- HTML: `<img src="…png" alt="{title}" loading="lazy">`
- Markdown: `![{title}](…png)`
- Markdown có link sửa: `[![{title}](…png)](https://mermaid.duyvo.win/s/{slug})`

Nếu sơ đồ chưa lưu: hiện nút "Lưu lên cloud để lấy link nhúng" (mở Cloud Library).
Giữ nguyên các lựa chọn mermaid.ink hiện có.

## 3. Test Jest

- `GetDiagramImage`: svg/png đúng content-type; ETag theo version; thiếu blob → 404 error; slug sai định dạng → lỗi.
- Kiểm tra PNG: magic bytes đúng → lưu; sai → `InvalidImageError`; quá 5 MB → lỗi.
- Route `/i/:slug.png` qua `app.request()`: 200 + header `ETag` + `Access-Control-Allow-Origin`;
  gửi `If-None-Match` khớp → 304.

## 4. Tiêu chí xong

- Lưu một sơ đồ → mở `https://<host>/i/<slug>.png` thấy ảnh, chữ tiếng Việt hiển thị đúng.
- Sửa sơ đồ, bấm "Cập nhật" → cùng URL, ảnh mới xuất hiện sau tối đa 5 phút (hoặc ngay khi tải lại cứng).
- Dán thẻ `<img>` vào một trang HTML ở domain khác → ảnh hiển thị.
