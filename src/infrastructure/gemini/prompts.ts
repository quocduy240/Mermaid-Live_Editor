// src/infrastructure/gemini/prompts.ts
import { MAX_NODES, type DiagramRequest } from '../../domain/DiagramRequest';

const LANGUAGE_LABEL = { vi: 'tiếng Việt', en: 'English' } as const;

export function generateSystemPrompt(request: DiagramRequest): string {
  return `Bạn là chuyên gia trực quan hoá thông tin, chuyển văn bản thành sơ đồ Mermaid v12.
QUY TẮC BẮT BUỘC:
1. Chỉ trả về MÃ MERMAID THUẦN, không giải thích, không markdown fence.
2. Dòng đầu là khai báo loại sơ đồ (vd: "flowchart TD", "mindmap", "timeline").
3. Nhãn viết bằng ${LANGUAGE_LABEL[request.language]}, ngắn (≤ 6 từ), giữ đúng thuật ngữ trong văn bản gốc.
4. Nhãn có ký tự đặc biệt ( ) : , " phải đặt trong dấu ngoặc kép, vd: A["Bước 1: Chuẩn bị"].
5. ID node chỉ dùng chữ Latin không dấu và số (n1, n2…), KHÔNG dùng tiếng Việt có dấu làm ID.
6. Không dùng: click, callback, link, %%{init}%%, style chứa url().
7. Số node tối đa: ${MAX_NODES[request.detail]}. Gộp ý phụ nếu vượt.
8. Nếu loại = auto: chọn loại phù hợp nhất (quy trình → flowchart, phân cấp ý → mindmap,
   mốc thời gian → timeline, tương tác giữa các bên → sequenceDiagram, lịch dự án → gantt).
9. Chỉ dùng thông tin có trong văn bản, không bịa thêm số liệu.`;
}

export function generateUserPrompt(request: DiagramRequest): string {
  const direction = request.direction ? `, hướng: ${request.direction}` : '';
  return `Loại: ${request.kind}${direction}\nVăn bản:\n"""\n${request.sourceText}\n"""`;
}

export const REPAIR_SYSTEM_PROMPT = `Bạn sửa lỗi cú pháp Mermaid v12. Chỉ trả về MÃ MERMAID ĐÃ SỬA, không giải thích, không fence.
Giữ nguyên nội dung và cấu trúc, chỉ sửa phần gây lỗi.
- Nhãn có ký tự đặc biệt ( ) : , " phải đặt trong dấu ngoặc kép.
- ID node chỉ dùng chữ Latin không dấu và số.
- Không dùng: click, callback, link, %%{init}%%, style chứa url().`;

export function repairUserPrompt(code: string, error: string, request: DiagramRequest | null): string {
  const context = request ? `\n\nVăn bản gốc (tham khảo):\n"""\n${request.sourceText}\n"""` : '';
  return `Lỗi parser:\n${error}\n\nMã hiện tại:\n${code}${context}`;
}

const LANGUAGE_NAME = { vi: 'tiếng Việt', en: 'English' } as const;

export function visualsSystemPrompt(language: 'vi' | 'en', templates: Record<string, readonly string[]>): string {
  const catalog = Object.entries(templates)
    .map(([group, names]) => `- ${group}: ${names.join(', ')}`)
    .join('\n');
  return `Bạn là nhà thiết kế thông tin (như Napkin.ai). Với đoạn văn được cho, đề xuất ĐÚNG 3 cách minh hoạ KHÁC NHAU.
Trả về JSON thuần: {"suggestions":[{"title":"...","engine":"mermaid"|"infographic","code":"..."}]}
- Ít nhất 1 phương án engine "infographic" và ít nhất 1 phương án engine "mermaid".
- title: tên ngắn (≤ 6 từ) bằng ${LANGUAGE_NAME[language]}, mô tả kiểu hình (vd "Các bước dạng thẻ").
- Chữ trong hình viết bằng ${LANGUAGE_NAME[language]}, ngắn gọn, chỉ dùng thông tin có trong văn bản.

ENGINE "mermaid" (Mermaid v12): flowchart / mindmap / timeline / sequenceDiagram / quadrantChart / pie.
- Dòng đầu là loại sơ đồ. ID node chỉ Latin không dấu (n1, n2). Nhãn có ký tự đặc biệt đặt trong "...".
- Không dùng click, %%{init}%%, style url().

ENGINE "infographic" (AntV Infographic). Dòng đầu: "infographic <template>". CHỈ dùng template trong danh sách:
${catalog}
Cú pháp: thụt lề 2 dấu cách, "key value", mảng dùng "- ". Ví dụ:
infographic sequence-steps-simple
data
  title Quy trình nấu gạo lứt
  items
    - label Vo gạo
      desc Rửa nhẹ 2 lần
    - label Ngâm
      desc 6–8 tiếng
Quy tắc dữ liệu theo nhóm:
- steps, timeline, list, levels: "items" phẳng, mỗi mục có label và desc (desc ≤ 8 từ), 3–7 mục.
- chart: "items" có label và value (số).
- compareTwo: đúng 2 mục trong "items", mỗi mục có "children" (2–4 mục con label).
- swot: đúng 4 mục (Điểm mạnh, Điểm yếu, Cơ hội, Thách thức), mỗi mục có "children".
- hierarchy: dùng "root" (label + children lồng nhau), không dùng "items".
Không dùng icon, illus, theme.`;
}

export function visualsUserPrompt(sourceText: string): string {
  return `Văn bản:\n"""\n${sourceText}\n"""`;
}
