# TASKS.md — Lộ trình Thi công Shadowing V1

- [x] **Task 1: Khung giao diện 2 cột & Hệ thống màu**
  - Dựng bố cục 2 cột chuẩn iPad Landscape (Flat Dark Mode) khớp ảnh thiết kế tham khảo, kèm dữ liệu mẫu gồm 5 câu để kiểm tra hiển thị IPA, danh sách câu và nút điều khiển.
- [x] **Task 2: Nạp bài học độc lập (`public/lessons/`), IndexedDB, Trình phát HTML5 & Tối ưu Mobile**
  - Chuẩn hóa TypeScript (`src/types/lesson.ts`), `lessonLoader.ts` + `localLessonStorage.ts` (IndexedDB lưu bền vững bài `[Từ máy]`), `syncEngine.ts` (2 tầng word-timestamp/fallback dùng mốc chuẩn `lesson.json`), trình phát HTML5 `<audio>`/`<video>` chạy `requestAnimationFrame`, tối ưu bố cục Mobile (`< 768px`) với `100dvh`, `StickyMediaBar`, `MobileTabSwitcher`, `ActivePracticePanel` và giữ nguyên 2 cột Desktop/iPad (`>= 768px`).
- [x] **Task 3: Popover tra từ, Bóc tách Y khoa, Phát âm US/UK & AI Caching 2 tầng**
  - Hoàn thành tra từ theo ngữ cảnh (ưu tiên `gemini-3.1-flash-lite` và dự phòng `gemini-3.8-flash` tại `/api/dictionary/lookup`, timeout `15s` server / `20s` `AbortController` frontend, `maxOutputTokens: 400`, `ThinkingLevel.MINIMAL`, chống gọi trùng In-flight Promise, ưu tiên API Key cá nhân qua `ApiKeyModal`), bóc tách thuật ngữ Y khoa (Prefix/Root/Suffix chỉ hiện khi `isMedicalTerm === true`), phát âm giọng người thật US/UK + fallback TTS (`pronunciationService.ts`), Caching 2 tầng RAM + IndexedDB (`dictionaryCache.ts`), lưu từ vào `saved_vocab` và `WordLookupPopover` tự thích ứng Desktop Popover / Mobile Bottom Sheet.
- [x] **Task 4: Không gian Từ vựng, AI Vocabulary Generator, Phát âm US-only & Flashcard SRS**
  - Chuyển đổi `Shadowing` | `Từ vựng` (giữ nguyên trạng thái media bằng CSS `hidden` + lưu `lastLessonId`/`lastCurrentTime`), kho thẻ IndexedDB (`src/services/vocabStorage.ts`) tự động di trú từ `saved_vocab`, thuật toán SRS 3 mức (`Quên`/`Khó`/`Thuộc`), bộ máy `AI Vocabulary Generator` (`POST /api/vocab/generate` + `AiVocabGeneratorModal`), chuẩn hóa 100% phát âm chuẩn Mỹ US-only (`GET /api/audio/us-word` Cambridge US → Free Dictionary US → Edge Neural TTS `en-US-AndrewNeural`/`en-US-AvaNeural`; `POST /api/audio/tts` câu mẫu; cache Blob IndexedDB 0ms offline trong `pronunciationService.ts`), điều hướng thẻ độc lập `← Thẻ trước` / `Thẻ sau →` (`ArrowLeft`/`ArrowRight`), ghim cố định thanh 3 nút chấm điểm SRS ở đáy trên cả Mobile & Desktop/iPad và nút gạt tốc độ câu mẫu `0.8x / 1.0x`.
- [ ] **Task 5: Thu âm iPad & Gemini Audio chấm phát âm**
  - Tích hợp nút thu âm `MediaRecorder`, gửi audio lên Gemini chấm điểm từng từ (chip Xanh/Đỏ), cập nhật `% độ chính xác` và hiển thị bảng nhận xét 5 mục.
- [ ] **Task 6: Đóng gói PWA & Đồng bộ Mã PIN**
  - Hoàn thiện cấu hình PWA cài đặt trên iPad/Mobile, đồng bộ dữ liệu qua Mã PIN và rà soát tối ưu cảm ứng iPadOS.
