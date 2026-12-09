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
- **An toàn Lưu trữ Trình duyệt:** Mọi thao tác đọc/ghi `localStorage` (gồm cờ `es_gm_sample_seeded`, cache AI cục bộ Ngữ pháp, thư mục tùy chỉnh) hoặc `IndexedDB` (bao gồm `es_grammar_db`) phải được bọc trong `try/catch` an toàn chống sập Safari Private Mode / QuotaExceededError.

## 3. Kiểm thử & Bảo mật (QA & Security Gate)
- Không bao giờ đặt API Key hoặc thông tin nhạy cảm trực tiếp ở mã nguồn phía giao diện (Client-side); luôn đưa vào biến môi trường / Secrets.
- **Kỷ luật gọi Lõi AI Chung v2:** Mọi yêu cầu gọi Gemini API ở backend PHẢI đi qua `callGeminiWithFallback` trong `server/geminiModels.ts` với đúng `AiTier` (`fast` / `advanced` / `deep`) và ngưỡng `timeoutMs` phù hợp nhóm tác vụ; tuyệt đối KHÔNG đưa thư viện `@google/genai` xuống client; mọi thao tác `localStorage` / `IndexedDB` phải bọc trong `try/catch` an toàn cho Safari Private Mode.
- Trước khi báo hoàn thành một tính năng, phải tự rà soát các trường hợp lỗi (dữ liệu rỗng, nhập sai định dạng, hiển thị tốt trên màn hình iPad).
