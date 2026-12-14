# Bước 3 — AI tạo sơ đồ từ văn bản (có vòng tự sửa lỗi)

## 1. Trải nghiệm người dùng

1. Nút **"✨ AI"** trên Navbar mở `AiPanel` (panel trượt bên phải, giống `CloudLibraryPanel`).
2. Người dùng dán một đoạn văn (đoạn bài viết, dàn ý, quy trình…), chọn:
   - Loại sơ đồ: `Tự động`, `flowchart`, `mindmap`, `sequenceDiagram`, `timeline`, `gantt`, `erDiagram`, `classDiagram`, `stateDiagram-v2`
   - Hướng (chỉ flowchart): `TD` / `LR`
   - Ngôn ngữ nhãn: `Tiếng Việt` (mặc định) / `English`
   - Độ chi tiết: `Ngắn gọn` (≤ 8 node) / `Vừa` (≤ 15) / `Chi tiết` (≤ 30)
3. Bấm **"Tạo sơ đồ"**. Panel hiện tiến trình: `Đang tạo…` → `Lần 1/3 lỗi cú pháp, đang tự sửa…` → `Xong`.
4. Kết quả hiện xem trước nhỏ trong panel. Có 2 nút: **"Thay thế code"** và **"Chèn vào cuối"**
   (chỉ hiện "Chèn" khi loại sơ đồ giống nhau). Trước khi áp dụng, lưu bản hiện tại vào History (manual).
5. Khi editor đang có lỗi cú pháp (`parseError` trong `App.tsx`), hiện thêm nút **"Sửa lỗi bằng AI"**
   cạnh thông báo lỗi. Nút này chạy cùng vòng sửa lỗi với code hiện tại.
6. Nếu chưa có admin token → mở `AdminTokenModal` (bước 2).

## 2. Thiết kế (Clean Architecture)

Vòng lặp **tạo → kiểm tra → sửa** chạy ở **trình duyệt**, vì `mermaid.parse` cần DOM và đã có sẵn ở frontend.
Server chỉ làm một việc: gọi Gemini một lần cho mỗi request, giữ API key ở phía server.

### Domain (`src/domain/`)

```ts
// src/domain/DiagramRequest.ts
export type DiagramKind = 'auto' | 'flowchart' | 'mindmap' | 'sequenceDiagram' | 'timeline'
  | 'gantt' | 'erDiagram' | 'classDiagram' | 'stateDiagram-v2';
export type Detail = 'brief' | 'normal' | 'detailed';
export interface DiagramRequest {
  sourceText: string;          // 10..8000 ký tự, sai → InvalidDiagramRequestError
  kind: DiagramKind;
  direction?: 'TD' | 'LR';
  language: 'vi' | 'en';
  detail: Detail;
}
```

```ts
// src/domain/MermaidCode.ts  — value object làm sạch đầu ra AI (chạy được cả server lẫn browser)
// - bỏ fence ``` / ```mermaid, trim
// - tối đa 20_000 ký tự
// - CẤM: dòng bắt đầu bằng `click `, chuỗi `<script`, `javascript:`, `%%{init` có chứa `securityLevel`
//   -> UnsafeDiagramCodeError
// - rỗng sau khi làm sạch -> InvalidDiagramCodeError
```

Lỗi mới: `InvalidDiagramRequestError`, `UnsafeDiagramCodeError`, `InvalidDiagramCodeError`,
`AiUnavailableError`, `DiagramGenerationFailedError` (chứa `lastCode`, `lastError`, `attempts`).

### Port (`src/use-cases/ports.ts`, bổ sung)

```ts
export interface DiagramAi {
  generate(req: DiagramRequest): Promise<string>;                       // trả code thô
  repair(req: DiagramRequest | null, code: string, error: string): Promise<string>;
}
export interface DiagramValidator {
  validate(code: string): Promise<{ ok: true; diagramType: string } | { ok: false; error: string }>;
}
export interface ProgressReporter { report(e: { attempt: number; max: number; phase: 'generating' | 'repairing' | 'done' }): void }
```

### Use-case phía client: `GenerateDiagram`

```ts
// src/use-cases/GenerateDiagram.ts
// constructor(ai: DiagramAi, validator: DiagramValidator, maxAttempts = 3)
// execute(req, progress?) :
//   code = MermaidCode.from(await ai.generate(req))
//   for attempt in 1..maxAttempts:
//     r = await validator.validate(code)
//     if r.ok -> return { code, diagramType: r.diagramType, attempts: attempt }
//     if attempt == maxAttempts -> throw DiagramGenerationFailedError
//     code = MermaidCode.from(await ai.repair(req, code, r.error))
```

`RepairDiagram` dùng cùng vòng lặp nhưng bắt đầu từ code có sẵn (`req = null`).
Có thể gộp thành một class với 2 method nếu gọn hơn.

### Use-case phía server: `RequestDiagramFromAi`

- Input: `{ mode: 'generate' | 'repair', request?: DiagramRequest, code?: string, error?: string }` (validate bằng zod).
- Kiểm tra rate limit: bucket `ai:<ip>` tối đa **20 lần/giờ**, và bucket toàn cục `ai:global` tối đa
  `AI_DAILY_LIMIT` lần/ngày (biến môi trường, mặc định 200).
- Gọi `DiagramAi`, rồi chạy `MermaidCode.from()` trước khi trả về. Trả `{ code }`.
- Lỗi Gemini (timeout, quota, 5xx) → `AiUnavailableError` → HTTP 503, message chung. Không trả chi tiết lỗi gốc.

### Infrastructure

- `src/infrastructure/gemini/GeminiDiagramAi.ts`: dùng `@google/genai`.
  - Model đọc từ env `GEMINI_MODEL`, mặc định `gemini-flash-latest` (đổi được mà không cần sửa code).
  - `temperature: 0.2`, timeout 25 giây (bằng `AbortController`), nhận về văn bản thuần.
  - Key: `GEMINI_API_KEY` (AI Studio tự tiêm; Cloudflare: `wrangler secret put GEMINI_API_KEY`).
- `src/infrastructure/browser/HttpDiagramAiClient.ts`: cài đặt `DiagramAi` bằng cách gọi `POST /api/ai/diagram`
  kèm admin token.
- `src/infrastructure/browser/MermaidValidator.ts`: bọc `parseMermaid` có sẵn trong `src/utils/mermaidRenderer.ts`,
  bắt lỗi và trả `{ ok: false, error: message }` (cắt tối đa 1000 ký tự).

### Interface

- Route `POST /api/ai/diagram` (admin + rate limit) trong `createApp`.
- `src/components/AiPanel.tsx` + hook `src/components/useAiDiagram.ts` dựng `GenerateDiagram` với
  `HttpDiagramAiClient` và `MermaidValidator` (DI bằng factory đơn giản, không cần thư viện IoC).

## 3. Prompt cho Gemini (đặt trong `src/infrastructure/gemini/prompts.ts`)

**System prompt (generate):**

```
Bạn là chuyên gia trực quan hoá thông tin, chuyển văn bản thành sơ đồ Mermaid v12.
QUY TẮC BẮT BUỘC:
1. Chỉ trả về MÃ MERMAID THUẦN, không giải thích, không markdown fence.
2. Dòng đầu là khai báo loại sơ đồ (vd: "flowchart TD", "mindmap", "timeline").
3. Nhãn viết bằng {language}, ngắn (≤ 6 từ), giữ đúng thuật ngữ trong văn bản gốc.
4. Nhãn có ký tự đặc biệt ( ) : , " phải đặt trong dấu ngoặc kép, vd: A["Bước 1: Chuẩn bị"].
5. ID node chỉ dùng chữ Latin không dấu và số (n1, n2…), KHÔNG dùng tiếng Việt có dấu làm ID.
6. Không dùng: click, callback, link, %%{init}%%, style chứa url().
7. Số node tối đa: {maxNodes}. Gộp ý phụ nếu vượt.
8. Nếu loại = auto: chọn loại phù hợp nhất (quy trình → flowchart, phân cấp ý → mindmap,
   mốc thời gian → timeline, tương tác giữa các bên → sequenceDiagram, lịch dự án → gantt).
9. Chỉ dùng thông tin có trong văn bản, không bịa thêm số liệu.
```

**User prompt (generate):** `Loại: {kind}{, hướng: direction}\nVăn bản:\n"""\n{sourceText}\n"""`

**System prompt (repair):**

```
Bạn sửa lỗi cú pháp Mermaid v12. Chỉ trả về MÃ MERMAID ĐÃ SỬA, không giải thích, không fence.
Giữ nguyên nội dung và cấu trúc, chỉ sửa phần gây lỗi. Áp dụng các quy tắc 4–6 như khi tạo.
```

**User prompt (repair):** `Lỗi parser:\n{error}\n\nMã hiện tại:\n{code}`

## 4. An toàn khi render code từ AI

`renderMermaid` hiện dùng `securityLevel: 'loose'`. Code do AI sinh là **dữ liệu không tin cậy**.

- Thêm tham số `securityLevel` cho `renderMermaid`/`renderAndPlaceDiagram`.
- Khi xem trước trong `AiPanel` và khi code vừa được áp dụng từ AI, dùng `'strict'`.
- Sau khi người dùng tự sửa code bằng tay, trả về cấu hình như hiện tại.

## 5. Test Jest

- `MermaidCode`: bỏ fence, cắt khoảng trắng, chặn `click`, `<script`, `javascript:`, `%%{init` có securityLevel, code rỗng.
- `GenerateDiagram` (mock `DiagramAi` và `DiagramValidator`):
  - hợp lệ ngay lần đầu → `attempts = 1`, `repair` không được gọi;
  - sai lần 1, đúng lần 2 → `repair` được gọi với đúng thông báo lỗi, `attempts = 2`;
  - sai cả 3 lần → `DiagramGenerationFailedError` chứa `lastError`;
  - `ProgressReporter` nhận đúng thứ tự các phase.
- `RequestDiagramFromAi` (mock AI + RateLimiter): vượt hạn mức → `RateLimitedError`; AI ném lỗi → `AiUnavailableError`;
  AI trả code có `click` → `UnsafeDiagramCodeError`; input sai → `InvalidDiagramRequestError`.
- Route `/api/ai/diagram` qua `app.request()`: không token → 401; AI lỗi → 503 và body không chứa nội dung lỗi gốc.

## 6. Tiêu chí xong

- Dán đoạn: *"Quy trình nấu gạo lứt: vo gạo, ngâm 6–8 tiếng, nấu với tỉ lệ nước 1:2, ủ 15 phút, xới đều"* →
  ra flowchart tiếng Việt render được.
- Cố ý gõ sai cú pháp trong editor → bấm "Sửa lỗi bằng AI" → sơ đồ render lại được, bản cũ nằm trong History.
- Tắt mạng hoặc dùng key sai → panel báo "AI tạm thời không khả dụng", app không bị treo.
