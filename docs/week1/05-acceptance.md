# Bước 5 — Nghiệm thu + triển khai Cloudflare

## 1. Kiểm tra tự động

```bash
npm run lint        # tsc strict cho app và worker
npm test            # Jest: domain + use-cases + routes
npm run test:legacy # 5 test node:test cũ
npm run build
```

## 2. Kiểm tra tay (trong AI Studio, `npm run dev`)

| # | Thao tác | Kỳ vọng |
|---|---|---|
| 1 | Mở app khi chưa nhập token, mở Cloud Library | Thông báo cần token, không lộ danh sách |
| 2 | `curl -X DELETE …/api/diagrams/<slug>` không token | 401 `{ error: { code: "UNAUTHORIZED" } }` |
| 3 | Nhập token đúng, lưu sơ đồ | Có slug, có `/i/<slug>.svg` và `.png` |
| 4 | Sửa sơ đồ, bấm Cập nhật | Slug giữ nguyên, `version` tăng, ảnh đổi |
| 5 | Mở `/s/<slug>` ở tab ẩn danh | Mở đúng sơ đồ, không cần token |
| 6 | AI: dán đoạn quy trình 5 bước | Flowchart tiếng Việt render được |
| 7 | AI: chọn `mindmap` với một dàn ý bài viết | Mindmap đúng phân cấp |
| 8 | Gõ sai cú pháp → "Sửa lỗi bằng AI" | Render lại được, bản cũ nằm trong History |
| 9 | Gọi AI 21 lần trong 1 giờ | Lần 21 trả 429, UI báo rõ |
| 10 | Đổi `GEMINI_API_KEY` sai | 503, UI báo "AI tạm thời không khả dụng" |
| 11 | Lưu SVG có `<script>`/`onload` (gọi API bằng curl) | Bản lưu đã bị lọc sạch |
| 12 | Editor, share link, history, export PNG/SVG, chế độ vẽ tay | Hoạt động như trước |

## 3. Triển khai Cloudflare

```bash
# 1) secrets (chỉ làm một lần)
npx wrangler secret put ADMIN_TOKEN       # chuỗi ngẫu nhiên ≥ 32 ký tự
npx wrangler secret put GEMINI_API_KEY
# tuỳ chọn, đặt trong [vars] của wrangler.toml:
#   GEMINI_MODEL = "gemini-flash-latest"
#   AI_DAILY_LIMIT = "200"

# 2) migration mới (cột version)
npm run cf:migrate:remote

# 3) deploy
npm run cf:deploy
```

Sau khi deploy:
- Kiểm tra lại các mục 2, 3, 5, 6 trên `https://mermaid.duyvo.win`.
- Mở một sơ đồ cũ (lưu trước Tuần 1) → bấm "Cập nhật" để sinh PNG.

## 4. Gợi ý thêm (không bắt buộc)

Nếu chỉ một mình bạn dùng phần quản trị, có thể đặt **Cloudflare Access** (Zero Trust) chặn `/api/diagrams`
và `/api/ai/*` ở tầng mạng, để thêm một lớp bảo vệ bên ngoài admin token.
Không chặn `/i/*` và `/s/*`, vì các site khác cần truy cập công khai.

## 5. Chuẩn bị cho Tuần 2

- Chế độ "Napkin": bôi đen đoạn văn → AI gợi ý 3 kiểu hình (Mermaid + AntV Infographic).
- Ảnh OG tự động cho bài viết.
- Plugin "Chèn sơ đồ" cho CMS và các site AI Studio.
