# Tuần 1 — Mermaid Live Editor: Bảo mật API + AI tạo sơ đồ + API ảnh

Bộ tài liệu này dành cho Google AI Studio (Build mode) để nâng cấp repo
`quocduy240/Mermaid-Live_Editor` (commit `ea10e79`, "integrate Cloudflare Workers backend and Cloud Library panel").

## Cách dùng với AI Studio

1. Chép cả thư mục này vào repo tại `docs/week1/` (để AI Studio đọc được).
2. Làm **tuần tự, mỗi lần một file**. Mỗi bước dán prompt mẫu bên dưới vào AI Studio.
3. Sau mỗi bước, chạy `npm run lint` và `npm test`. Chỉ khi cả hai đều xanh mới sang bước sau.
4. Commit sau mỗi bước, ví dụ `feat(week1): step 02 api security`.

| Bước | File | Kết quả |
|---|---|---|
| 1 | `01-architecture.md` | Khung Clean Architecture, Jest, Hono dùng chung cho Node + Worker |
| 2 | `02-api-security.md` | Khoá API bằng token, rate limit, lọc SVG, cập nhật sơ đồ |
| 3 | `03-ai-diagram.md` | AI tạo sơ đồ từ văn bản, tự sửa lỗi tối đa 3 lần, nút "Sửa lỗi bằng AI" |
| 4 | `04-render-api.md` | `/i/<slug>.svg` và `/i/<slug>.png` để nhúng vào các website khác |
| 5 | `05-acceptance.md` | Checklist nghiệm thu + triển khai Cloudflare |

## Prompt mẫu cho từng bước

```
Đọc kỹ docs/week1/01-architecture.md (quy ước chung, BẮT BUỘC tuân theo ở mọi bước)
và docs/week1/0X-<tên>.md. Triển khai ĐÚNG phạm vi của file 0X, không làm phần của
bước khác. Không đổi hành vi các tính năng hiện có (editor, share, history, export,
cloud library). Viết test Jest như mô tả. Cuối cùng liệt kê các file đã tạo/sửa.
```

## Nguyên tắc chung (nhắc lại cho AI Studio)

- Không xoá hay viết lại các component hiện có trừ khi file bước yêu cầu.
- Không đưa `GEMINI_API_KEY` hay `ADMIN_TOKEN` xuống trình duyệt.
- Không tự thêm thư viện ngoài danh sách được nêu trong từng file.

## Trạng thái

Tuần 1 đã được triển khai trên nhánh `feat/week1-ai-security-render`, xem PR trên GitHub.
Những điểm khác so với spec ban đầu:
- Test Jest dùng đuôi `*.spec.ts` và chạy bằng `@swc/jest` (TypeScript 7 không hỗ trợ `ts-jest`).
- Giao diện mới giữ tiếng Anh cho đồng bộ với app; prompt AI và nhãn sơ đồ mặc định là tiếng Việt.
- Bỏ nút "Chèn vào cuối": ghép hai đoạn mã Mermaid thường không hợp lệ. Thay bằng "Copy code".
- Bộ kiểm tra cú pháp của AI vừa parse vừa render thử, vì có mã qua được `mermaid.parse` nhưng vẫn lỗi khi render.
