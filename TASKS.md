# TASKS.md — Lộ trình Thi công Shadowing V1

- [x] **Task 1: Khung giao diện 2 cột & Hệ thống màu**
  - Dựng bố cục 2 cột chuẩn iPad Landscape (Flat Dark Mode) khớp ảnh thiết kế tham khảo, kèm dữ liệu mẫu gồm 5 câu để kiểm tra hiển thị IPA, danh sách câu và nút điều khiển.
- [x] **Task 2: Nạp bài học độc lập (`public/lessons/`), IndexedDB, Trình phát HTML5 & Tối ưu Mobile**
  - Chuẩn hóa TypeScript (`src/types/lesson.ts`), `lessonLoader.ts` + `localLessonStorage.ts` (IndexedDB lưu bền vững bài `[Từ máy]`), `syncEngine.ts` (2 tầng word-timestamp/fallback dùng mốc chuẩn `lesson.json`), trình phát HTML5 `<audio>`/`<video>` chạy `requestAnimationFrame`, tối ưu bố cục Mobile (`< 768px`) với `100dvh`, `StickyMediaBar`, `MobileTabSwitcher`, `ActivePracticePanel` và giữ nguyên 2 cột Desktop/iPad (`>= 768px`).
- [x] **Task 3: Popover tra từ, Bóc tách Y khoa, Phát âm US/UK & AI Caching 2 tầng**
  - Hoàn thành tra từ theo ngữ cảnh (gọi trực tiếp `gemini-3.1-flash-lite` kèm fallback `gemini-3.8-flash` / `gemini-flash-latest` / `gemini-4-hydrogen` / `gemini-2.5-flash` tại `/api/dictionary/lookup`, timeout `AbortController` 10 giây chống treo, chống gọi trùng In-flight Promise, ưu tiên API Key cá nhân qua `ApiKeyModal`), bóc tách thuật ngữ Y khoa (Prefix/Root/Suffix chỉ hiện khi `isMedicalTerm === true`), phát âm giọng người thật US/UK + fallback TTS (`pronunciationService.ts`), Caching 2 tầng RAM + IndexedDB (`dictionaryCache.ts`), lưu từ vào `saved_vocab` và `WordLookupPopover` tự thích ứng Desktop Popover / Mobile Bottom Sheet.
- [ ] **Task 4: Thu âm iPad & Gemini Audio chấm phát âm**
  - Tích hợp nút thu âm `MediaRecorder`, gửi audio lên Gemini chấm điểm từng từ (chip Xanh/Đỏ), cập nhật `% độ chính xác` và hiển thị bảng nhận xét 5 mục.
- [ ] **Task 5: Kiểm thử & Tinh chỉnh trên iPad**
  - Rà soát lỗi dữ liệu rỗng, lỗi từ chối quyền micro, tối ưu vùng chạm cảm ứng trên iPadOS và cập nhật `CHANGELOG.md`.
