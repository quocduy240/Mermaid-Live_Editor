# Tuần 2 — Gợi ý hình minh hoạ (kiểu Napkin), AntV Infographic, ảnh OG

## Tính năng
1. **✨ AI → "3 visual ideas"** (mặc định): dán đoạn văn, AI đề xuất 3 cách minh hoạ khác nhau
   (ít nhất 1 infographic + 1 sơ đồ Mermaid). Trình duyệt kiểm tra từng phương án:
   Mermaid lỗi thì tự sửa (tối đa 2 lần), infographic lỗi thì bỏ. Bấm **Use this visual** để đưa vào editor.
2. **AntV Infographic trong editor**: code bắt đầu bằng `infographic <template>` được vẽ bằng AntV
   (tự nhận diện, không cần chọn). Có báo lỗi theo dòng; link Docs trỏ tới cú pháp AntV.
   Thư viện AntV (~690 KB) chỉ tải khi gặp infographic. Font: font hệ thống (đủ dấu tiếng Việt).
3. **Ảnh OG 1200×630** tạo khi lưu/cập nhật: `/i/<slug>.og.png`.
   `/s/<slug>` giờ là trang HTML có thẻ Open Graph (Facebook/Zalo/X hiện ảnh xem trước) rồi chuyển ngay sang editor.

## Kiến trúc
- Domain: `DiagramEngine` (`detectEngine`, `InfographicCode`), `VisualSuggestion`
  (20 template AntV đã thử render, `parseVisualSuggestions`).
- Use-cases: `SuggestVisuals` (server, 1 lần gọi Gemini, JSON mode), `PrepareVisualSuggestions` (browser).
- Interfaces: `POST /api/ai/visuals` (admin + chung hạn mức AI), `/i/<slug>.og.png`, trang `/s/<slug>`.
- Infrastructure: `infrastructure/browser/infographic.ts` (AntV lazy-load), `EngineAwareValidator`.

## Lưu ý thiết kế
- Infographic **không lưu SVG** (chỉ PNG + OG): AntV vẽ chữ bằng `<foreignObject>`, mà bộ lọc SVG phía server
  cố ý xoá thẻ này vì lý do bảo mật. `/i/<slug>.svg` của infographic trả 404; dùng `.png`.
- "Fix with AI" chỉ hiện với Mermaid.

## Triển khai
```bash
npx wrangler d1 migrations apply mermaidliveeditor-db --remote   # thêm 0003_og_image.sql (cột r2_og_key)
npm run cf:deploy
```
Chạy lệnh migration **trong thư mục dự án** và gõ `y` khi được hỏi.
Sơ đồ cũ: mở rồi bấm **Update** để có ảnh OG.
