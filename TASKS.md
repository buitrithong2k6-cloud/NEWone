# TASKS.md — Lộ trình Thi công Shadowing V1

- [x] **Task 1: Khung giao diện 2 cột & Hệ thống màu**
  - Dựng bố cục 2 cột chuẩn iPad Landscape (Flat Dark Mode) khớp ảnh thiết kế tham khảo, kèm dữ liệu mẫu gồm 5 câu để kiểm tra hiển thị IPA, danh sách câu và nút điều khiển.
- [x] **Task 2: Nạp bài học độc lập (`public/lessons/`), IndexedDB, Trình phát HTML5 & Tối ưu Mobile**
  - Chuẩn hóa TypeScript (`src/types/lesson.ts`), `lessonLoader.ts` + `localLessonStorage.ts` (IndexedDB lưu bền vững bài `[Từ máy]`), `syncEngine.ts` (2 tầng word-timestamp/fallback dùng mốc chuẩn `lesson.json`), trình phát HTML5 `<audio>`/`<video>` chạy `requestAnimationFrame`, tối ưu bố cục Mobile (`< 768px`) với `100dvh`, `StickyMediaBar`, `MobileTabSwitcher`, `ActivePracticePanel` và giữ nguyên 2 cột Desktop/iPad (`>= 768px`).
- [x] **Task 3: Popover tra từ, Bóc tách Y khoa, Phát âm US/UK & AI Caching 2 tầng**
  - Hoàn thành tra từ theo ngữ cảnh (ưu tiên `gemini-3.1-flash-lite` và dự phòng `gemini-3.8-flash` tại `/api/dictionary/lookup`, timeout `15s` server / `20s` `AbortController` frontend, `maxOutputTokens: 400`, `ThinkingLevel.MINIMAL`, chống gọi trùng In-flight Promise, ưu tiên API Key cá nhân qua `ApiKeyModal`), bóc tách thuật ngữ Y khoa (Prefix/Root/Suffix chỉ hiện khi `isMedicalTerm === true`), phát âm giọng người thật US/UK + fallback TTS (`pronunciationService.ts`), Caching 2 tầng RAM + IndexedDB (`dictionaryCache.ts`), lưu từ vào `saved_vocab` và `WordLookupPopover` tự thích ứng Desktop Popover / Mobile Bottom Sheet.
- [x] **Task 4: Không gian Từ vựng, AI Vocabulary Generator, Phát âm US-only & Flashcard SRS**
  - Chuyển đổi `Shadowing` | `Từ vựng` (giữ nguyên trạng thái media bằng CSS `hidden` + lưu `lastLessonId`/`lastCurrentTime`), kho thẻ IndexedDB (`src/services/vocabStorage.ts`) tự động di trú từ `saved_vocab`, thuật toán SRS 3 mức (`Quên`/`Khó`/`Thuộc`), bộ máy `AI Vocabulary Generator` (`POST /api/vocab/generate` + `AiVocabGeneratorModal`), chuẩn hóa 100% phát âm chuẩn Mỹ US-only (`GET /api/audio/us-word` Cambridge US → Free Dictionary US → Edge Neural TTS `en-US-AndrewNeural`/`en-US-AvaNeural`; `POST /api/audio/tts` câu mẫu; cache Blob IndexedDB 0ms offline trong `pronunciationService.ts`), điều hướng thẻ độc lập `← Thẻ trước` / `Thẻ sau →` (`ArrowLeft`/`ArrowRight`), ghim cố định thanh 3 nút chấm điểm SRS ở đáy trên cả Mobile & Desktop/iPad và nút gạt tốc độ câu mẫu `0.8x / 1.0x`.
- [x] **Task 5: Thu âm iPad/Android & Gemini Audio chấm phát âm**
  - Triển khai `src/types/pronunciation.ts`, `server/pronunciationEvaluator.ts` + `POST /api/pronunciation/evaluate`, `src/services/audioRecorderService.ts` (Safari iPadOS/Chrome Android `MediaRecorder`, lọc im lặng & `< 1s`, giới hạn 30s, giải phóng micro & `AudioContext`), `src/services/pronunciationEvalService.ts` (IndexedDB `english_studio_practice_db` lưu `Best Score` ≥ 75%, không lưu Blob), `usePronunciationPractice.ts` và giao diện 4 trạng thái chống tốn RPD trên `SpeakingStudio.tsx` (Nghe lại trước khi chấm AI, chip từ 3 màu chạm phát giọng US, bảng 5 nhận xét Desktop / Accordion Mobile, đồng bộ tiến độ Desktop & Mobile).
- [x] **Task 6: Đóng gói PWA & Đồng bộ Mã PIN**
  - Hoàn thiện cấu hình PWA cài đặt trên iPad/Mobile, đồng bộ dữ liệu qua Mã PIN và rà soát tối ưu cảm ứng iPadOS.
## Giai đoạn: Không gian Writing & AI Tutor (Hoàn thành)
- [x] Mở rộng `AppMode` thêm `'writing'` và định nghĩa kiểu dữ liệu chặt trong `src/types/writing.ts`.
- [x] Xây dựng `server/writingEngine.ts` và nối 3 route `POST /api/writing/generate`, `/api/writing/evaluate`, `/api/writing/tutor` trong `server.ts`.
- [x] Khóa thang điểm chống chấm ảo (Hard Guard < 4 từ cả client & server, Rubric bao phủ ý) và nâng cấp giải thích ngữ pháp 3 tầng + `tenseAnalysis`.
- [x] Tạo tầng lưu trữ IndexedDB `src/services/writingStorage.ts` (tối đa 50 bài, lọc trùng `mistakeLog`) và `src/services/writingService.ts`.
- [x] Tạo hook `src/hooks/useWritingStudio.ts` tích hợp autosave nháp, phát âm US tuần tự 3 đoạn, lưu từ vào Kho SRS và lưu tối đa 6 lượt hỏi–đáp AI Tutor/đoạn.
- [x] Nạp phông `Playfair Display` (Italic) và dựng trọn bộ UI (`WritingWorkspace`, `WritingLibraryView`, `WritingPracticeView`, `WritingSummaryView`, `WritingTutorDrawer`).
- [x] Thu gọn `AppModeNav.tsx` thành nút Pill Dropdown cạnh Logo và nối `WritingWorkspace` vào `src/App.tsx`.
- [x] Tích hợp `writingLessons` (kèm lịch sử AI Tutor) vào Đồng bộ Mã PIN & Sao lưu JSON trong `src/services/syncService.ts`.
- [x] **Task 7: Speaking Studio 2.0 & AI Coach**
  - Quy trình chấm 2 bước (`heardTranscript` trước, đối chiếu từng từ sau), 4 trạng thái từ (`'correct' | 'close' | 'incorrect' | 'omitted'`), Hard Guard `< 30%` từ bảo vệ `Best Score`, thẻ phân tích khẩu hình 3 tầng (`wordIssues`: `heardAs`, `ipa`, `l1Trap`, `articulationTip`), route `POST /api/pronunciation/coach`, và `SpeakingCoachDrawer` hoạt động độc lập qua `createPortal` (lưu tạm theo câu hiện tại, tự ngắt media/micro khi mở).
- [x] **Task 8: Writing Lab & Đồng bộ Mã PIN nâng cao**
  - Ghi nhận `writingLessons` đồng bộ đầy đủ trong `server/syncStore.ts` & `syncService.ts`, `WritingTutorDrawer` render Markdown sạch và hỗ trợ hỏi đáp AI Tutor không gián đoạn.
- [x] **Task 9: Thay bộ App Icon `ES` mới & Dọn sạch mã nguồn**
  - Cập nhật toàn bộ icon hệ thống (`index.html`, `manifest.webmanifest`, `AppModeNav.tsx`, `public/sw.js`) sang `/icons/app-icon.png` (bật cache `english-studio-shell-v5`), kiểm tra `--noUnusedLocals` và dọn sạch mã nguồn thừa.