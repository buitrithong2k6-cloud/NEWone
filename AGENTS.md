# PROJECT CONSTITUTION & RULES (AGENTS.md v2)

## 1. Giao tiếp & Kỷ luật Tài liệu (Tiết kiệm Token)
- Trả lời thẳng vào vấn đề, không chào hỏi hay giải thích dài dòng; chỉ nêu thay đổi cốt lõi hoặc nguyên nhân lỗi.
- Luôn đọc `SPEC.md` và `TASKS.md` trước khi sửa code. Tuyệt đối không tự ý thêm tính năng ngoài `SPEC.md` (nếu yêu cầu mơ hồ, hỏi tối đa 3 câu trước khi code).
- **Kỷ luật tài liệu:** `SPEC.md` chỉ phản ánh trạng thái kiến trúc hiện tại (ghi đè mô tả lỗi thời); `TASKS.md` chỉ giữ việc đang làm + tối đa 10 task hoàn thành gần nhất; toàn bộ lịch sử cũ lưu vào `CHANGELOG.md`.

## 2. Kiến trúc Cốt lõi, Chống Phình File & Chuẩn CRUD
- **Chống phình file & Minimal Diff:** Đọc kỹ luồng gọi hàm trước khi sửa; tạo diff nhỏ nhất nhưng trọn vẹn; sửa tính năng A không được làm hỏng tính năng B. **Cấm nhồi tính năng mới vào các tệp vượt quá 800 dòng** (như `useGrammarStudio.ts`, `GrammarPracticeView.tsx`) — mọi tính năng mới bắt buộc tách thành component/helper độc lập.
- **5 không gian học tập (`AppMode`):** `Shadowing`, `Reading`, `Grammar`, `Writing`, `Từ vựng` hoạt động độc lập, dùng chung cổng tra từ toàn cục (`WordLookupPopover`, luôn chặn chọn chữ trong `<input>`/`<textarea>`) và đồng bộ `SyncBackupPayload` (gồm `grammarTopicPacks`, `grammarAttempts`, `grammarCustomFolders`).
- **Chuẩn CRUD & Lưu trữ bền vững:** Khóa chặt TypeScript Interface (`id`, `createdAt`, `updatedAt`, 0 `any`); thao tác lọc/tìm kiếm giữ bất biến (`immutability`); xóa dữ liệu quan trọng phải có hộp thoại xác nhận hoặc bảo toàn dữ liệu con (như xóa thư mục trả bài tập về **Chưa phân loại**); bọc `try/catch` mọi thao tác `localStorage` / `IndexedDB` cho Safari Private Mode; giữ tương thích ngược 100% (như `GrammarFolder.parentId`) khi Export/Import JSON và đồng bộ Supabase.
- **Tầng Âm thanh & TTS (`en-US`):** Mọi phát âm Anh-Mỹ (`en-US`) PHẢI đi qua `src/services/pronunciationService.ts` (`playUsWord`, `playUsSentence`) để kế thừa `es_tts_rate` (`1.0x | 0.75x | 0.6x`) và mở khóa audio trên Safari iPadOS; tuyệt đối KHÔNG gọi `window.speechSynthesis` rời rạc hoặc truyền cứng `rate`.
- **Điểm neo hướng dẫn (`Auto-Spotlight v3`):** Khi thêm nút chức năng chính ở màn hình Thư viện hoặc Làm bài, gắn `data-tour="..."` khớp `TOUR_STEPS_BY_SCOPE` trong `src/components/guide/guideContent.ts` và luôn lọc phần tử hiển thị thực tế (`width > 0 && height > 0`).

## 3. Chuẩn UI Warm Paper Studio & Safari iPadOS
- **Design Tokens & Tương tác:** Dùng hệ token `--ui-*` / semantic tokens (`#F7F6F2` canvas, `#FFFFFF` surface, `#EFECE6` inset, `rgba(28, 27, 24, 0.09)` hairline, bảng màu pastel chức năng), phản hồi chạm `.ui-pressable` / `.es-pressable` (`150ms`, `scale(0.98)`), cặp font `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), vùng chạm tối thiểu `44x44px`, chiều cao `h-[100dvh]` (cấm gắn `env(safe-area-inset-*)` trực tiếp lên `body`).
- **Thang `z-index` & 3 AI Drawers:** Khóa thang chuẩn `AppModeNav` (`z-40`) < Quick-Peek FAB (`z-[60]`) < Bottom Sheet (`z-[700]`) < 3 AI Drawers (`SpeakingCoachDrawer`, `ReadingCoachDrawer`, `WritingTutorDrawer` ở `z-[800]`, không dùng `role="dialog"` để bôi đen tra từ, tự quản lý state qua `createPortal`, luôn dừng media & hủy ghi âm trước khi mở trên Safari iPadOS) < `WordLookupPopover` (`z-[900]`) < `SelectionLookupPill` / `SpotlightTourOverlay` (`z-[950]`) < Modals hệ thống & `FolderPickerModal` (`z-[1000]`).
- **5 trạng thái UX bắt buộc:** Default/Focus rõ ràng, Loading chống giật khung (CLS), Empty State kèm CTA hành động, Error kèm nút Retry, và xác nhận trước thao tác xóa.

## 4. Bảo mật & Lõi AI Backend v2 / v2.1 (`server/`)
- Không bao giờ đặt API Key hoặc bí mật ở client-side; luôn dùng biến môi trường / Secrets.
- 100% endpoint gọi Gemini ở backend PHẢI đi qua `callGeminiWithFallback` và dùng duy nhất `resolveGeminiApiKey(req)` trong `server/geminiModels.ts` với đúng `AiTier` (`fast` / `advanced` / `deep`) và `timeoutMs` theo nhóm tác vụ.
- Tuyệt đối KHÔNG đưa `@google/genai` xuống client, KHÔNG khởi tạo `GoogleGenAI` rời rạc, KHÔNG tạo hàm đọc API Key riêng ở từng file và KHÔNG dùng lại wrapper cũ `runWithFixedGeminiModels`.
- Giữ nguyên chính sách lỗi key: `401/403` dừng ngay (`fast-fail`), `429` trên key cá nhân mới được phép lùi sang `process.env.GEMINI_API_KEY` dự phòng.

## 5. Quy trình Git `main`-only, Live Preview & Chốt chặn Push
1. **Làm việc trực tiếp trên `main`:** Chạy `git pull --rebase origin main` trước khi sửa; bỏ hoàn toàn nhánh phụ `exp/antigravity` và quy trình đồng bộ Google AI Studio.
2. **Quản lý gói npm:** Khi cài đặt thư viện mới, **BẮT BUỘC** dùng `npm install --legacy-peer-deps`.
3. **Live Preview tự động:** Ở mọi phiên có chỉnh sửa thư mục `src/`, chủ động kiểm tra và khởi chạy nền dev server từ `package.json` (nếu chưa chạy) để người dùng xem ngay trên tab Web Preview.
4. **Atomic Commit & Chốt chặn 3 Cổng:** Mỗi tính năng hoặc bản vá đóng gói đúng **1 atomic commit** chuẩn Conventional Commits để dễ `git revert`. Trước khi commit/push `main`, **BẮT BUỘC** chạy sạch 3 cổng `npx tsc --noEmit && npm test && npm run build` đạt 0 lỗi.
5. **Chốt chặn Push:** Sau khi commit trên `main`, xuất tóm tắt danh sách tệp đã sửa và **DỪNG CHỜ NGƯỜI DÙNG XÁC NHẬN** trước khi chạy `git push origin main`.
