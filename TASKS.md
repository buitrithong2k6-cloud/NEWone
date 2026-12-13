# TASKS.md — Hạng mục Đang làm & 10 Task Hoàn thành Gần nhất

> Quy ước: Chỉ lưu các hạng mục đang thực hiện và tối đa **10 task hoàn thành gần nhất**. Toàn bộ lịch sử hoàn thành cũ hơn (Tasks 1–20) được lưu trữ tại `CHANGELOG.md`.

## Đang thực hiện
- *(Không có hạng mục tồn đọng)*

## 10 Task Hoàn thành Gần nhất
- [x] **Task 30: Thiết lập bộ kiểm thử Vitest bảo vệ tầng lưu trữ & đồng bộ + Nâng chốt chặn 3 cổng**
  - Cài đặt `vitest` (`npm test` -> `vitest run`), cấu hình môi trường Node nhẹ kèm bộ giả lập `localStorage` trên RAM (`vitest.config.ts`, `src/test/setupStorage.ts`) và tách helper xóa thư mục an toàn `src/modules/grammar/grammarFolderHelpers.ts`.
  - Viết 2 bộ unit test trọng tâm chạy `< 1.5s`: `src/modules/grammar/__tests__/grammarStorage.test.ts` (thư mục 2 cấp, chặn cấp 3, đổi tên, xóa an toàn giữ nguyên bài tập, chống lỗi corrupted JSON) và `src/services/__tests__/syncService.test.ts` (bảo toàn `parentId`, tương thích ngược backup cũ, lọc phần tử lỗi); nâng chốt chặn trong `AGENTS.md` và Workspace Skills lên 3 cổng `npx tsc --noEmit && npm test && npm run build`.
- [x] **Task 29: Nâng cấp điều hướng Ngữ pháp (Pha 1) & Hệ thống thư mục 2 cấp + `FolderPickerModal` (Pha 2)**
  - **Pha 1 (`GrammarPracticeView.tsx`):** Đưa nút quay lại thư viện chuyên đề (`handleBackToLibrary`, vùng bấm tối thiểu `40x40px`) lên góc trên bên trái cùng hàng tiêu đề `<h1>{topic.title}</h1>`; đổi nút góc dưới bên trái trong `<footer>` thành nút `← Câu trước` (`Trước` trên màn hình hẹp) đồng bộ với thanh điều hướng câu hỏi giữa màn hình.
  - **Pha 2 (`grammarTypes.ts`, `grammarStorage.ts`, `syncService.ts`, `useGrammarStudio.ts`, `FolderPickerModal.tsx`, `GrammarLibraryView.tsx`, `GrammarWorkspace.tsx`):** Mở rộng `GrammarFolder` thêm `parentId?: string | null` (tối đa 2 cấp), bảo toàn `parentId` khi đồng bộ Supabase, hỗ trợ lọc phân cấp (`all` / `uncategorized` / thư mục gốc gồm cả con / thư mục con), xóa thư mục an toàn giữ nguyên bài tập về **Chưa phân loại**, thay dải chip ngang bằng nút chọn thư mục chính mở `FolderPickerModal` (`z-[1000]`) và cập nhật dropdown chuyển thư mục 2 cấp.
- [x] **Task 28: Nâng cấp Cẩm nang Hướng dẫn Chi tiết kèm Ví dụ mẫu & Bổ sung 8 điểm neo Spotlight (`Auto-Spotlight v3.1`)**
  - Mở rộng `src/components/guide/guideContent.ts` thêm 8 `TourTargetId` cốt lõi (`theme-toggle`, `shadowing-settings`, `reading-timed-mode`, `grammar-jump`, `grammar-bookmark`, `writing-hints`, `vocab-domain-filter`, `vocab-add`) và bộ dữ liệu `DETAILED_GUIDE_BY_SECTION` cho 6 mục (`Chung` + 5 phân hệ) kèm ví dụ thực hành `Có sẵn → Thứ tự thao tác → Kết quả`.
  - Nâng cấp `src/components/OnboardingGuideModal.tsx` thành 2 chế độ xem (`Tổng quan` | `Chi tiết & Ví dụ`) cuộn nội bộ chuẩn iPad/Mobile (`max-h-[88dvh]`, `safe-area-inset-bottom`, giữ nguyên Dual-Theme tokens & `data-no-lookup="true"`), gắn đủ 8 điểm neo `data-tour` mới.
- [x] **Task 27: Hợp nhất Lõi AI Backend v2.1 (`server/geminiModels.ts`), Chống lỗi `503` & Chuẩn hóa Đọc API Key**
  - Nâng cấp `server/geminiModels.ts`: bổ sung `resolveGeminiApiKey(req)` duy nhất (ưu tiên `x-gemini-api-key` -> `req.body.apiKey` -> `process.env.GEMINI_API_KEY` kèm `serverFallbackKey`), mở rộng chuỗi `'fast'` thêm phao cứu sinh `'gemini-3-flash'` / `'gemini-2.5-flash'`, nâng `FAST_LOOKUP_TIMEOUT_MS` lên `10000ms`, retry bỏ `thinkingConfig` chống lỗi `400`, backoff `500ms` chống `503`/`429`/`504`, `401/403` fast-fail và tự lùi sang `serverFallbackKey` khi chạm `429`; xóa `runWithFixedGeminiModels` và `FIXED_GEMINI_MODELS`.
  - Chuyển trọn bộ `server/readingEngine.ts`, `server/writingEngine.ts`, `server/pronunciationEvaluator.ts`, `server/grammarEngine.ts` và `server.ts` sang `callGeminiWithFallback` + `resolveGeminiApiKey(req)`.
- [x] **Task 26: Nâng cấp Auto-Spotlight v3 (Tự động dẫn đường nối tiếp theo từng chế độ & màn hình làm bài)**
  - Tách `TourScope` thành 9 phạm vi thực tế (`header`, `shadowing`, `reading-library`, `reading-practice`, `grammar-library`, `grammar-practice`, `writing-library`, `writing-practice`, `vocab`), nâng cấp `useOnboardingGuide(currentMode)` lưu `es_tour_state_v3` (`{ autoEnabled, seenScopes }`), tự nối tiếp Header -> màn hình đang mở và nhận sự kiện `es:tour-screen-enter`.
  - Bổ sung nhãn phạm vi + nút `Tắt tự động` trên `SpotlightTourOverlay.tsx`, công tắc `Tự động hướng dẫn chế độ mới` + nút `Chạy lại từ đầu` trong `OnboardingGuideModal.tsx`.
- [x] **Task 25: Chuyển đổi sang Hệ thống Spotlight Tour Theo Ngữ Cảnh (Header & 5 Phân hệ) + Bảng Trợ giúp Nhanh**
  - Tinh gọn `guideContent.ts`, nâng cấp `useOnboardingGuide.ts` với hàm lọc phần tử đang hiển thị `findVisibleTourElement` & `resolveVisibleSteps`, tự `scrollIntoView` trên Mobile tại `SpotlightTourOverlay.tsx`, gắn 20 điểm neo `data-tour` cốt lõi và nâng `public/sw.js` lên `english-studio-shell-v14`.
- [x] **Task 24: Hệ thống Hướng dẫn 2 tầng (Spotlight Tour 4 bước & Cẩm nang Tương tác 7 Tab)**
  - Tạo tầng dữ liệu `src/components/guide/guideContent.ts`, hook `src/hooks/useOnboardingGuide.ts`, lớp phủ `SpotlightTourOverlay.tsx` (`z-[950]`, 60fps cutout, `ResizeObserver`, phím tắt), nâng cấp `OnboardingGuideModal.tsx` (`z-[1000]`) và gắn 4 điểm neo `data-tour` trên `AppModeNav.tsx`.
- [x] **Task 23: Đồng bộ tốc độ đọc TTS dùng chung (`es_tts_rate`) cho Từ vựng, Writing & Popup tra từ**
  - Gỡ tốc độ cục bộ `0.8x` trong `VocabFlashcardStage.tsx` & `useVocabVault.ts`, đồng bộ `useWritingStudio.ts`, `WritingPracticeView.tsx`, `WritingSummaryView.tsx` và `useWordLookup.ts` về 3 mức `1.0x / 0.75x / 0.6x` qua `es_tts_rate` và `playUsWord` / `playUsSentence`.
- [x] **Task 22: Cơ chế tốc độ đọc TTS dùng chung (`es_tts_rate`) & Cụm nút đôi `[ 🔊 Nghe | 1.0x ]`**
  - Nâng cấp `src/services/pronunciationService.ts` bổ sung `TtsSpeechRate` (`1 | 0.75 | 0.6`), `getStoredTtsRate`, `setStoredTtsRate`, `cycleTtsRate` (sự kiện `es:tts-rate-changed`, bọc `try/catch` an toàn Safari) và nâng cấp nút nghe trong `GrammarPracticeView.tsx` thành cụm pill đôi `[ 🔊 Nghe | 1.0x ]`.
- [x] **Task 21: Tích hợp phát âm giọng US (`en-US`) & Làm sạch chuỗi điền khuyết Ngữ pháp**
  - Tạo `src/modules/grammar/grammarSpeech.ts` (`buildGrammarSpeechText`) chuẩn hóa câu đọc cho 3 dạng `fill_blank`, `mcq`, `rewrite` trước và sau khi nộp bài; gắn nút nghe ở góc trên bên phải thẻ câu hỏi và tự ngắt âm thanh (`stopWordPronunciation`) khi chuyển câu/bộ lọc/thoát bài.