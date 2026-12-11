# PROJECT CONSTITUTION & RULES (AGENTS.md)

## 1. Giao tiếp & Quản trị Ngữ cảnh (Tiết kiệm Token)
- Trả lời thẳng vào vấn đề, không dùng câu chào hỏi hay giải thích dài dòng.
- Chỉ hiển thị đoạn code thay đổi hoặc giải thích ngắn gọn lý do sửa lỗi.
- Luôn đọc SPEC.md và TASKS.md trước khi thực hiện bất kỳ thay đổi nào.

## 2. Kỷ luật Lập trình (Spec-Driven Development)
- Tuyệt đối không tự ý thêm tính năng ngoài SPEC.md. Nếu yêu cầu còn mơ hồ, hãy hỏi lại tối đa 3 câu để làm rõ trước khi viết code.
- Chia nhỏ code thành các component/module độc lập. Sửa tính năng A không được làm hỏng giao diện hay logic của tính năng B.
- Sau mỗi bước hoàn thành, tự động đối chiếu lại code với SPEC.md (Converge) và cập nhật trạng thái [x] vào TASKS.md.
- **Kiến trúc 5 không gian học tập (`AppMode`):** `Shadowing`, `Reading`, `Grammar`, `Writing`, `Từ vựng` hoạt động độc lập, chia sẻ chung cổng tra từ toàn cục (`WordLookupPopover`, luôn chặn chọn chữ trong `<input>`/`<textarea>`) và lớp đồng bộ `SyncBackupPayload` (gồm `grammarTopicPacks`, `grammarAttempts`, `grammarCustomFolders`).
- **Thang z-index chuẩn & Drawer trợ lý AI:** 
  - Khóa thang chuẩn: `AppModeNav` (`z-40`) < Quick-Peek FAB (`z-[60]`) < Quick-Peek Sheet (`z-[700]`) < 3 AI Drawers (`z-[800]`, không dùng `role="dialog"` để hỗ trợ bôi đen tra từ bên trong) < `WordLookupPopover` (`z-[900]`) < `SelectionLookupPill` (`z-[950]`) < Modals hệ thống (`z-[1000]`).
  - Các Drawer trợ lý AI (`SpeakingCoachDrawer`, `ReadingCoachDrawer`, `WritingTutorDrawer`) tự quản lý state và gọi API độc lập qua `createPortal` (không truyền prop vòng qua `App.tsx`); luôn tạm dừng media và hủy ghi âm trước khi mở Drawer trên Safari iPadOS.
- **Quy tắc Bắt buộc về Tầng Âm thanh & TTS (`en-US`):** Mọi tính năng phát âm giọng Anh-Mỹ (`en-US`) trong toàn ứng dụng PHẢI đi qua `src/services/pronunciationService.ts` (`playUsWord`, `playUsSentence`) để kế thừa `es_tts_rate` (`1.0x | 0.75x | 0.6x`) và cơ chế mở khóa audio trên Safari iPadOS; tuyệt đối KHÔNG gọi `window.speechSynthesis` rời rạc hoặc truyền cứng `rate` ghi đè tốc độ của người dùng.
- **Quy ước gắn điểm neo hướng dẫn (Auto-Spotlight v3):** Khi thêm nút chức năng mới ở màn hình Thư viện hoặc Làm bài của bất kỳ phân hệ nào, gắn thuộc tính `data-tour="..."` khớp với `TOUR_STEPS_BY_SCOPE` trong `src/components/guide/guideContent.ts` và luôn lọc phần tử hiển thị thực tế (`width > 0 && height > 0`) để tương thích cả Mobile lẫn iPad.

## 3. Kiểm thử & Bảo mật (QA & Security Gate)
- Không bao giờ đặt API Key hoặc thông tin nhạy cảm trực tiếp ở mã nguồn phía giao diện (Client-side); luôn đưa vào biến môi trường / Secrets.
- **Kỷ luật gọi Lõi AI Chung v2 & v2.1 (`server/`):** 
  - Mọi yêu cầu gọi Gemini API ở backend PHẢI đi qua `callGeminiWithFallback` trong `server/geminiModels.ts` với đúng `AiTier` (`fast` / `advanced` / `deep`) và ngưỡng `timeoutMs` phù hợp nhóm tác vụ; tuyệt đối KHÔNG đưa thư viện `@google/genai` xuống client; mọi thao tác `localStorage` / `IndexedDB` phải bọc trong `try/catch` an toàn cho Safari Private Mode.
  - 100% endpoint gọi Gemini phải đi qua `callGeminiWithFallback` và dùng duy nhất `resolveGeminiApiKey(req)` từ `server/geminiModels.ts`.
  - Tuyệt đối KHÔNG tự khởi tạo `GoogleGenAI` rời rạc, KHÔNG tạo thêm hàm đọc API Key riêng ở từng file và KHÔNG dùng lại wrapper cũ `runWithFixedGeminiModels`.
  - Giữ nguyên chính sách lỗi key: `401/403` dừng ngay (`fast-fail`), `429` trên key cá nhân mới được phép lùi sang `process.env.GEMINI_API_KEY` dự phòng.
- Trước khi báo hoàn thành một tính năng, phải tự rà soát các trường hợp lỗi (dữ liệu rỗng, nhập sai định dạng, hiển thị tốt trên màn hình iPad).

## Quy tắc Phân nhánh Git & Phối hợp Đa công cụ (AI Studio vs. Antigravity)
1. Nhánh `main` thuộc quyền đồng bộ của Google AI Studio và auto-deploy trên Render; mọi chỉnh sửa UI/UX nhẹ và xem Live Preview thực hiện trên AI Studio, còn **Google Antigravity** phụ trách sửa sâu Backend `server/`, rà soát đa tệp trên nhánh riêng.
2. Mọi phiên làm việc trên **Google Antigravity** **BẮT BUỘC** tạo hoặc chuyển sang nhánh `exp/antigravity` (`git checkout -B exp/antigravity main`) trước khi sửa bất kỳ tệp nào; **TUYỆT ĐỐI CẤM** commit hoặc push trực tiếp lên nhánh `main` nếu chưa có lệnh xác nhận tường minh từ chủ dự án.
3. Khi cần cài đặt thư viện/gói npm mới, **BẮT BUỘC** sử dụng `npm install --legacy-peer-deps`.
4. Trước khi commit và push lên `origin exp/antigravity`, **BẮT BUỘC** chạy `npx tsc --noEmit` xác nhận 0 lỗi TypeScript.
5. Sau khi hoàn tất bàn giao trên `exp/antigravity`, luôn nhắc chủ dự án duyệt và Merge Pull Request vào `main` trên GitHub, sau đó bấm **Pull Changes** trên Google AI Studio trước khi ra lệnh sửa tiếp để tránh xung đột `Both Changed`.

