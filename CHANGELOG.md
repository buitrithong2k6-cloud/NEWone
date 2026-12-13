## [2026-12-13] — Bộ kiểm thử Vitest Bảo vệ Lưu trữ & Đồng bộ + Chốt chặn 3 Cổng
### Tính năng & Nâng cấp mới
- **Unit Test Vitest tối giản (`vitest.config.ts`, `src/test/setupStorage.ts`, `grammarFolderHelpers.ts`):**
  - Thiết lập `npm test` (`vitest run`) chạy dưới 2 giây với bộ giả lập `localStorage` nhẹ trên RAM, không cài thêm thư viện DOM nặng.
  - Bảo vệ cây thư mục Ngữ pháp 2 cấp, chặn cấp 3, đổi tên, xóa an toàn giữ nguyên chuyên đề và khả năng chịu lỗi `localStorage` hỏng JSON (`src/modules/grammar/__tests__/grammarStorage.test.ts`).
  - Bảo vệ `validateBackupPayload` giữ nguyên `parentId`, tương thích ngược 100% với bản sao lưu cũ và lọc bỏ dữ liệu lỗi (`src/services/__tests__/syncService.test.ts`).
  - Nâng chốt chặn kiểm tra trước khi commit/push `main` trong `AGENTS.md` và toàn bộ Workspace Skills lên 3 cổng: `npx tsc --noEmit && npm test && npm run build`.

## [2026-12-12] — Nâng cấp điều hướng, Thư mục Ngữ pháp 2 cấp & Quy trình `main`-only (`AGENTS.md` v2)
### Tính năng & Nâng cấp mới
- **Quy trình 100% Antigravity `main`-only & `AGENTS.md` v2:**
  - Hợp nhất sang nhánh `main` duy nhất (xóa nhánh phụ `exp/antigravity`), nâng cấp `AGENTS.md` v2 (chốt chặn kiểm tra trước khi `git push origin main`, cấm nhồi tính năng mới vào file `> 800` dòng, tự bật Live Preview khi sửa `src/`).
  - Chuẩn hóa 3 Workspace Skills (`.agents/skills/grill-me`, `.agents/skills/scoped-debugger`, và thêm mới `.agents/skills/wrap-up`), đồng bộ `SPEC.md` và rút gọn `TASKS.md` chỉ giữ việc đang làm + 10 task gần nhất.
- **Pha 1 — Bố trí lại nút quay lại & nút Câu trước (`src/components/grammar/GrammarPracticeView.tsx`):**
  - Đưa nút quay lại thư viện chuyên đề (`handleBackToLibrary`, vùng bấm tối thiểu `40x40px`) lên góc trên bên trái, nằm cùng hàng ngang ngay bên trái tiêu đề `<h1>{topic.title}</h1>`.
  - Đổi nút góc dưới bên trái trong `<footer>` thành nút `← Câu trước` (`Trước` trên màn hình hẹp), dùng chung điều kiện `disabled` và `onClick` chuyển câu trước như thanh điều hướng giữa màn hình.
- **Pha 2 — Hệ thống thư mục Ngữ pháp 2 cấp & Modal quản lý (`grammarTypes.ts`, `grammarStorage.ts`, `syncService.ts`, `useGrammarStudio.ts`, `FolderPickerModal.tsx`, `GrammarLibraryView.tsx`, `GrammarWorkspace.tsx`):**
  - Mở rộng `GrammarFolder` thêm `parentId?: string | null` và bảo toàn cấu trúc 2 cấp khi lưu/đồng bộ Supabase (`validateBackupPayload`, `saveCustomGrammarFolders`, `createCustomGrammarFolder`, `renameCustomGrammarFolder`, `deleteCustomGrammarFolder`).
  - Xóa an toàn thư mục (kèm thư mục con nếu là gốc) và gỡ `folderId` khỏi các chuyên đề liên quan để bài tập tự động về mục **Chưa phân loại**, không xóa bài tập.
  - Nâng cấp `filteredTopicPacks` hỗ trợ lọc `all`, `uncategorized`, thư mục gốc (bao gồm cả thư mục con) và thư mục con.
  - Thay dải chip ngang bằng nút chọn thư mục chính mở `FolderPickerModal` (`z-[1000]`) với cây 2 cấp trực quan, tạo gốc/con, đổi tên, xóa có xác nhận an toàn, và cập nhật dropdown chuyển thư mục 2 cấp trên từng thẻ chuyên đề.

## [2026-12-11] — Lõi AI Backend v2.1 & Hệ thống Hướng dẫn Tự động (`Auto-Spotlight v3`)
### Tính năng & Nâng cấp mới
- **Lõi AI Backend v2.1 (`server/geminiModels.ts`, Reading, Writing, Pronunciation):**
  - Hợp nhất toàn bộ các endpoint gọi Gemini (Reading, Writing, Pronunciation) về chung `callGeminiWithFallback` và chính thức xóa bỏ wrapper cũ `runWithFixedGeminiModels`.
  - Gộp 3 hàm đọc API Key riêng thành hàm chuẩn duy nhất `resolveGeminiApiKey(req)`.
  - Tích hợp cơ chế chống lỗi `503` (`500ms` backoff + phao cứu sinh `3-flash/2.5-flash`), nới timeout tra từ lên `10s` và tự động lùi sang Server Key (`process.env.GEMINI_API_KEY`) khi key cá nhân chạm giới hạn `429` (giữ nguyên chính sách fast-fail `401/403`).
- **Auto-Spotlight v3 (`es_tour_state_v3`, `SpotlightTourOverlay.tsx`, `OnboardingGuideModal.tsx`):**
  - Nâng cấp Spotlight Tour sang cơ chế tự động dẫn đường theo 9 phạm vi `TourScope`, tự động nối tiếp từ Header sang chế độ đang mở và kích hoạt 1 lần duy nhất khi vào từng chế độ hoặc màn hình làm bài qua sự kiện `es:tour-screen-enter`.
  - Bảng Trợ giúp Nhanh (`?`) tích hợp 2 nút chạy Spotlight, 3 mẹo 1 dòng theo phân hệ, công tắc bật/tắt tự động hướng dẫn và nút `Chạy lại từ đầu`.
- **Service Worker v15:** Nâng cấp `public/sw.js` từ `english-studio-shell-v14` lên `english-studio-shell-v15` (giữ nguyên giới hạn runtime cache tối đa 60 mục).
- **Fix lỗi HTTP 503 chấm phát âm Audio (`server/geminiModels.ts`, `server/pronunciationEvaluator.ts`):**
  - Áp dụng tổng quỹ thời gian (`timeoutMs`) cho toàn chuỗi fallback thay vì cấp lặp `28s` cho từng model; bổ sung `perAttemptTimeoutMs` (`8.5s`) và `maxMatchesPerKeyword = 1` cho `evaluatePronunciationAudio` để tránh 1–2 model `flash-lite` treo hoặc phản hồi `503` chậm làm cạn sạch thời gian trước khi kịp nhảy sang `gemini-3-flash` / `gemini-2.5-flash` (trong giới hạn `30s` của client).
  - Bổ sung log chẩn đoán gọn theo từng attempt (`modelId`, mã HTTP, độ trễ `ms`) khi failover hoặc cạn chuỗi model.
- **Dọn rác Repo & Đồng bộ Timeout toàn bộ Engine AI (`server/`, `server.ts`, `src/`):**
  - Xóa thư mục ảnh nháp `public/assets/aistudio/` (~1.4 MB, giữ nguyên `/icons/app-icon.png`), bỏ `export` ở các type/hàm nội bộ dư thừa tại `useAuthSync.ts`, `cloudSyncService.ts`, `pronunciationService.ts`, `pronunciationEvalService.ts` và xóa `roundSeconds` trong `syncEngine.ts`.
  - Đồng bộ `perAttemptTimeoutMs`, `maxMatchesPerKeyword: 1` và `operationLabel` trên toàn bộ các điểm gọi `callGeminiWithFallback` tại `server/grammarEngine.ts` (`6.5s`–`8.5s`), `server/readingEngine.ts` (`15s` xử lý bài / `12s` coach), `server/writingEngine.ts` (`12s` tạo bài / `10.5s` chấm & tutor) và `runStructuredGeminiJson` trong `server.ts` (`6.5s`–`13s`).
  - Khóa đủ 5 quy tắc vận hành đa công cụ (`AI Studio` vs `exp/antigravity`, `--legacy-peer-deps`, `npx tsc --noEmit`, Merge PR & Pull Changes) trong `AGENTS.md`.
- **Bổ sung 2 Workspace Skills chuẩn (`.agents/skills/`):**
  - Tạo `.agents/skills/grill-me/SKILL.md` (quy trình phỏng vấn sâu 6 bước, định dạng câu hỏi chuẩn, 4 Gotchas).
  - Tạo `.agents/skills/scoped-debugger/SKILL.md` (chẩn đoán nguyên nhân gốc rễ, sửa lỗi khóa phạm vi, rà soát 5 trường hợp biên, 2 Gotchas).



## [2026-12-10] — Tích hợp phát âm giọng US cho phân hệ Ngữ pháp
### Tính năng & Nâng cấp mới
- **Phát âm giọng US (`en-US`) phân hệ Ngữ pháp (`grammarSpeech.ts`, `GrammarPracticeView.tsx`):**
  - Gắn nút `[ 🔊 Nghe ]` (chuyển sang `[ ⏹ Dừng ]` khi đang phát) dùng hệ màu `--es-*` ngay góc trên bên phải thẻ câu hỏi Ngữ pháp.
  - Xây dựng mô đun `buildGrammarSpeechText` chuẩn hóa chuỗi đọc thông minh cho 3 dạng `fill_blank`, `mcq`, và `rewrite` trước và sau khi nộp bài (lược bỏ gợi ý trong ngoặc đơn, đọc `"blank"` trước khi nộp và ghép đáp án đúng hoàn chỉnh sau khi nộp).
  - Tự động ngắt âm thanh sạch sẽ (`stopWordPronunciation`) khi chuyển câu, đổi bộ lọc, quay lại thư viện hoặc unmount.

## [2026-12-09] — Phân hệ Ngữ pháp (Không gian thứ 5) & Lõi AI Chung v2
### Tính năng & Nâng cấp mới
- **Hoàn thiện phân hệ Ngữ pháp (`GrammarWorkspace` & `es_grammar_db`):** Nâng cấp bộ đề luyện tập đa dạng 3 dạng câu hỏi (`mcq`, `fill_blank`, `rewrite`), hỗ trợ linh hoạt cấu trúc JSON cũ và `folderTitle`, bố cục `GrammarPracticeView` tối ưu (`[ ← ] [ ⊞ Câu X/Y ⌄ ] [ → ]`), gia sư AI hỏi tiếp nối (`/api/grammar/ask`) với bộ chọn 3 tầng (`fast`/`advanced`/`deep`) và tổng kết chuyên đề.
- **Nâng cấp Lõi AI Chung v2 (`server/geminiModels.ts`):** Tự dò `ListModels` động trên RAM server (tối đa 5 trang, lọc model không chuyên văn bản/model cũ/model khóa `0/0`), phân luồng 3 tầng `fast`/`advanced`/`deep`, `AbortController` timeout theo nhóm tác vụ (`8s`, `12s–18s`, `28s`), và cơ chế fast-fail `401`/`403` – tự nhảy model khi gặp lỗi mạng/timeout.
- **Cache tra từ 0ms & Vệ sinh API Key:** Bổ sung bộ nhớ cache đồng bộ cục bộ trong `localStorage` (`es_dict_lookup_cache`, FIFO 200 mục) cho tính năng Tra từ bôi đen; vệ sinh `.trim()` API Key an toàn cho Safari Private Mode.
- **Service Worker v10:** Nâng cấp `public/sw.js` lên phiên bản `v10` để tự động cập nhật asset trình duyệt trên iPadOS và Mobile.



## [2026-12-05] — Supabase Cloud Sync, Phân hệ Reading, Gói Vocab Ch.07 & Gia cố Kiểm toán Safari
### Tính năng & Nâng cấp mới
- **Chuyển đổi sang Supabase Google OAuth Cloud Sync:** Thay thế cơ chế Mã PIN cũ bằng xác thực Google OAuth (PKCE) qua Supabase, đồng bộ ngầm 2 chiều với bảng `user_cloud_states` (hỗ trợ `vocabCards`, `practiceRecords`, `writingLessons`, `readingPassages`, `vocabCustomFolders`, `readingCustomFolders`) kết hợp sao lưu/khôi phục tệp JSON ngoại tuyến.
- **Ra mắt phân hệ Reading (Đọc hiểu Y khoa & Luyện đề):** Hỗ trợ 3 chế độ nạp bài (`digitize-exam`, `raw-passage`, `topic-generate`) + Đọc tự do (`free`), cây thư mục 2 nhánh (`medical` trùng khớp Vocab + `general`), tự động nhận diện CEFR & genre, khóa tra từ + AI Reading Coach khi bật `Thi thử bấm giờ`, bố cục 2 cột iPad / Quick-Peek Mobile (`z-[700]`), tô sáng dẫn chứng và liên kết thư mục từ vựng `preferredFolderId`.
- **Mở rộng kho giáo trình Y khoa Ch.07 & Vá lỗi phát âm:** Bổ sung gói `med-ch07.json` (45 từ Hệ tiết niệu) vào kho giáo trình tĩnh; dứt điểm lỗi phát âm thuật ngữ Y khoa dài và thêm ngắt âm thanh tức thì khi chuyển phân hệ.
- **Gia cố kiểm toán kỹ thuật (Safari iPadOS & Mobile):** Chuẩn hóa thang `z-index` (`AppModeNav` `z-40` < FAB `z-[60]` < Quick-Peek `z-[700]` < AI Drawers `z-[800]` < Lookup `z-[900]` < Selection `z-[950]` < Modals `z-[1000]`); gỡ nhân đôi `safe-area-inset` trên `body`; bổ sung dọn dẹp audio/timer khi unmount/chuyển tab; nâng cấp xác nhận xóa 2 bước trên `VocabVaultList` với vùng chạm chuẩn di động; bổ sung nút `Thử lại` khi lỗi chat trong `SpeakingCoachDrawer`; tối ưu giới hạn cache và phiên bản `public/sw.js` (v8).

## [2026-12-04] — Từ vựng Y khoa, Tối ưu Mobile & Repeat Pause

### Tính năng & Nâng cấp mới
- **Hệ thống thư mục phân cấp & Gói giáo trình Y khoa Ch.01:** Quản lý kho từ vựng theo cấu trúc thư mục `VocabFolder` (`medical`: `med-general` + `med-ch01..med-ch22`; `general`: `daily-life`, `daily-phrases`, `daily-work`), hỗ trợ lọc hàng đợi SRS theo `selectedFolderId` và gói dữ liệu tĩnh `public/vocab-packs/med-ch01.json`.
- **Chiết tự Y khoa 3 vế song ngữ & Khử trùng lặp:** Chuẩn hóa chiết tự `prefix`, `root`, `suffix` theo định dạng chuẩn Chabner (`"<token>: <English meaning> (<Nghĩa tiếng Việt ngắn gọn>)"`), kết hợp cơ chế khử trùng lặp từ gốc và làm mới `medicalBreakdown` khi nạp lại gói sách nhưng vẫn giữ nguyên 100% lịch sử SRS.
- **Tối ưu trải nghiệm Mobile:** Bỏ cố định khung Video để Video cuộn trôi tự nhiên theo nội dung ở chế độ Shadowing Mobile kèm nút ẩn/hiện video; gom nhóm tiêu đề và nút nghe thành 1 hàng ngang, tối ưu cỡ chữ & khoảng cách Flashcard trên Mobile giúp hiển thị trọn vẹn trong 1 khung nhìn không phải cuộn liên tục.
- **Khoảng nghỉ 500ms khi lặp câu (`Repeat`):** Tạm dừng phát ở cuối câu và chờ đúng 500ms trước khi lặp lại, có cơ chế chống chồng timer và tự động hủy an toàn khi người dùng bấm pause, tua thanh thời gian, chuyển câu hoặc đổi bài học.

## [2026-12-04] — UI/UX System Overhaul & Design Token Standardization
### Tính năng & Nâng cấp mới
- **UI/UX System Overhaul (Scoped Polish):** Chuẩn hóa toàn bộ ứng dụng sang hệ Design Token mới (nền giấy ấm `#F7F6F2` / tối `#0B0E14`, màu nhấn Indigo `#4F46E5` / `#6366F1`, bóng đổ bề mặt `--es-shadow-card` / `--es-shadow-float`, loại bỏ hoàn toàn viền đen cứng Wireframe Look).
- **Dual-Language Typography & 60fps:** Tách font tiếng Anh `.font-en` (`Satoshi`), giữ `Plus Jakarta Sans` chuẩn dấu cho UI tiếng Việt và `JetBrains Mono` cho IPA/thời gian; bổ sung phản hồi chạm `.es-pressable` và `safe-area-inset` cho Safari iPadOS/Mobile.
- **Đồng bộ 100% thành phần:** Hoàn tất tinh chỉnh toàn bộ 3 phân hệ chính (Shadowing, Writing, Từ vựng SRS + Popup Tra từ) cùng 11 tệp phụ (Modal, Menu nổi, AI Coach Drawer, Writing Tutor/Summary, Kho bài Writing, Tạo từ AI, Fallback).

- **2026-11-21:** Tái cấu trúc Task 2 sang kiến trúc nạp bài học độc lập từ `public/lessons/` + mở file từ bộ nhớ máy (`URL.createObjectURL`), trình phát HTML5 Audio/Video với karaoke highlight `requestAnimationFrame` (`syncEngine.ts` 2 tầng) và tinh chỉnh cục bộ `Start/End ±0.2s` lưu qua `storageService.ts`.
- **2026-11-21:** Lưu bền vững bài học `[Từ máy]` vào IndexedDB (`localLessonStorage.ts`), tách `allLessons`/`currentLessonId` giữ nguyên danh sách & `objectUrl` khi chuyển bài, tự ghi đè bài trùng và thêm nút xóa bài từ máy trên thanh tiêu đề.
- **2026-11-21:** Gỡ bỏ cụm chỉnh `Start/End/Reset`, thu gọn nút "Mở từ máy" thành icon trên Mobile và triển khai bố cục Mobile (`< 768px`) dùng `100dvh` với `StickyMediaBar`, `MobileTabSwitcher`, `ActivePracticePanel` cùng tự cuộn `scrollIntoView` ở tab danh sách.
- **2026-11-21:** Tái cấu trúc gọn mã nguồn: xóa tàn dư YouTube (`youtube.ts`, route cũ trong `server.ts`) và ảnh rác, tách `useLessonLibrary`/`useMediaSync`, gộp lõi trình phát HTML5 vào `MediaPlayerCore.tsx` và rút gọn `src/App.tsx` dưới 250 dòng.
- **2026-11-21:** Hoàn thiện Task 3: Popover/Bottom Sheet tra từ theo ngữ cảnh (`gemini-2.5-flash` + bóc tách thuật ngữ Y khoa), phát âm giọng người thật US/UK kèm fallback TTS, Caching 2 tầng RAM + IndexedDB, lưu từ `saved_vocab` và modal cài đặt Gemini API Key cá nhân.
- **2026-11-21:** Hoàn thiện Task 4: Không gian Từ vựng & Flashcard SRS (`AppModeNav`, `VocabWorkspace`, `VocabFlashcardStage`, `VocabVaultList`, `AddVocabModal`), kho từ IndexedDB tự động di trú `saved_vocab`, thuật toán SRS 3 mức, phím tắt `Space`/`1`/`2`/`3`, thêm từ/cụm từ bằng Gemini và giữ nguyên trạng thái Shadowing kèm lưu vị trí phát.
- **2026-11-21:** Nâng cấp `+ Thêm từ / cụm từ` thành AI Vocabulary Generator (`POST /api/vocab/generate`, `vocabGeneratorService.ts`, `AiVocabGeneratorModal.tsx`) hỗ trợ nhập 1 từ/nhiều từ/đoạn văn (tối đa 8 thẻ), chọn mức câu ví dụ, đối chiếu trùng bảo toàn SRS, sửa nhanh inline, loa US/UK nạp lười và hiển thị CEFR/sắc thái/collocations trên Flashcard.
- **2026-11-21:** Chuẩn hóa 100% phát âm chuẩn Mỹ US-only (gỡ toàn bộ nút UK), tích hợp proxy Cambridge US → Free Dictionary US → Microsoft Edge Neural TTS (`GET /api/audio/us-word`, `POST /api/audio/tts`), cache Audio Blob trong IndexedDB (`pronunciationService.ts`), thêm chuyển thẻ độc lập `← Thẻ trước / Thẻ sau →` (`ArrowLeft`/`ArrowRight`), ghim cố định thanh chấm điểm SRS trên cả Mobile/Desktop và gạt tốc độ câu mẫu `0.8x / 1.0x`.
- **2026-11-21:** Hoàn thiện Task 5: Thu âm iPad/Android (`audioRecorderService.ts` hỗ trợ Safari/Chrome, lọc im lặng, giải phóng micro/AudioContext), chấm phát âm đa phương thức Gemini Audio (`server/pronunciationEvaluator.ts`, `POST /api/pronunciation/evaluate`), luồng 4 trạng thái chống tốn RPD kèm Nghe lại giọng mình (`SpeakingStudio.tsx`, `usePronunciationPractice.ts`), chip từ 3 màu phát giọng US, 5 mục nhận xét (Accordion trên Mobile) và đồng bộ `Best Score` (≥ 75%) trong IndexedDB (`pronunciationEvalService.ts`).
- **2026-11-21:** Tối ưu Task 5: gom 1 nguồn API Key duy nhất tại `storageService.ts`, phân loại lỗi minh bạch trong `server/pronunciationEvaluator.ts` (không đổ oan API Key cho lỗi 400/403/404/429/500, tự bỏ `thinkingConfig` khi 400 với audio), thêm nút 1 chạm `Dừng & Chấm ngay` + `Nghe thử` + `Hủy` và giữ thanh mini `Nghe lại giọng mình` ngay trong khung kết quả.
- **2026-11-22:** Hoàn thiện Task 6: đóng gói PWA (manifest, Service Worker, icon 180/192/512, cài đặt iPad/Mobile qua `usePwaInstall`), đồng bộ & sao lưu dữ liệu qua Mã PIN (`server/syncStore.ts`, `syncService.ts`, `SyncBackupModal.tsx`) và tối ưu cảm ứng iPadOS.

## [2026-11-24] — Nâng cấp Speaking Studio 2.0, AI Coach, Writing Lab & App Icon ES
### Tính năng & Nâng cấp mới
- **Speaking Studio 2.0 & AI Coach:**
  - Quy trình chấm phát âm 2 bước thông minh (`heardTranscript` trước, đối chiếu từng từ sau) với 4 trạng thái từ (`'correct' | 'close' | 'incorrect' | 'omitted'`), áp dụng Hard Guard `< 30%` từ bảo vệ `Best Score`.
  - Thẻ phân tích khẩu hình 3 tầng (`wordIssues`: `heardAs`, `ipa`, `l1Trap`, `articulationTip`) qua route backend `POST /api/pronunciation/coach`.
  - `SpeakingCoachDrawer` hoạt động độc lập qua `createPortal` (lưu tạm theo câu hiện tại, tự ngắt media và micro khi mở trên Safari iPadOS).
- **Writing Lab & Đồng bộ Mã PIN:**
  - Tích hợp trọn bộ `writingLessons` (kèm lịch sử AI Tutor `tutorMessages`) vào `server/syncStore.ts` & `syncService.ts` cho phép đồng bộ qua Mã PIN và tệp sao lưu JSON giữa iPad và điện thoại.
  - `WritingTutorDrawer` render Markdown sạch (bold, code, list) với 4 chip gợi ý hỏi nhanh.
- **Thay bộ App Icon `ES` mới & Dọn sạch mã nguồn:**
  - Cập nhật toàn bộ biểu tượng hệ thống sang `/icons/app-icon.png` (`index.html`, `manifest.webmanifest`, `AppModeNav.tsx`, `public/sw.js` với `english-studio-shell-v5`).
  - Kiểm tra và dọn sạch mã nguồn thừa, đảm bảo tuân thủ `--noUnusedLocals` với 0 lỗi TypeScript.

## Lưu trữ Lộ trình Hoàn thành Cũ (Tasks 1–20 từ `TASKS.md`)
- [x] **Task 20: Nâng cấp Lõi AI Chung v2 (`server/geminiModels.ts`), Phân luồng 3 tầng & Cache Tra từ 0ms** — Tự dò `ListModels` động trên RAM server (lọc model không chuyên văn bản/model cũ/model khóa `0/0`), phân luồng 3 tầng `fast/advanced/deep`, vệ sinh `.trim()` API Key trong `storageService.ts` và bổ sung cache tra từ đồng bộ 0ms `es_dict_lookup_cache` (FIFO 200 mục) trong `geminiDictionary.ts`.
- [x] **Task 19: Tích hợp hoàn chỉnh phân hệ Ngữ pháp (Không gian học tập thứ 5)** — Mở rộng `AppMode` thêm `'grammar'`, nạp tự động bộ đề mẫu `public/grammar-packs/sample-tenses.json` vào IndexedDB `es_grammar_db` (`es_gm_sample_seeded`), bố cục `GrammarPracticeView` hiện hành (header có nút quay lại cạnh tiêu đề, thanh nhảy nhanh `[ < ] [ ⊞ Câu X/Y ⌄ ] [ > ]`, footer có `← Câu trước`, cụm `Làm lại` và CTA `Kiểm tra / Câu tiếp / Xem tổng kết`), cây thư mục 2 cấp + `FolderPickerModal`, đồng bộ `SyncBackupPayload` (`grammarTopicPacks`, `grammarAttempts`, `grammarCustomFolders`), 4 route `/api/grammar/*` và tra từ bôi đen toàn cục.
- [x] **Task 18: Gói từ vựng Ch.07 · Urinary System (45 từ) & Vá rò rỉ kiểm toán Safari iPadOS** — Bổ sung `med-ch07.json`, chuẩn hóa thang `z-index` toàn app (`z-40` -> `z-[1000]`), gỡ nhân đôi `safe-area-inset` trên `body`, dọn dẹp âm thanh/timer khi chuyển tab và xác nhận xóa 2 bước trên `VocabVaultList`.
- [x] **Task 17: Phân hệ Reading Hoàn chỉnh** — 3 chế độ nạp bài (`digitize-exam`, `raw-passage`, `topic-generate`) + Đọc tự do, cây thư mục 2 nhánh (`medical`/`general`), khóa tra từ + AI Coach khi thi thử bấm giờ, bố cục 2 cột iPad / Quick-Peek Mobile (`z-[700]`) và liên kết `preferredFolderId`.
- [x] **Task 16: Tối ưu Shadowing Mobile & Khoảng nghỉ 500ms Repeat** — Video cuộn tự nhiên kèm ẩn/hiện trên Mobile, gom tiêu đề + nút nghe 1 hàng ngang và thêm khoảng nghỉ 500ms khi lặp câu (`useMediaSync.ts`).
- [x] **Task 15: Hệ thống thư mục phân cấp Từ vựng & Gói giáo trình Y khoa Ch.01** — Cây thư mục `VocabFolder` (`medical` Ch.01–Ch.22 & `general`), định dạng chiết tự 3 vế song ngữ Chabner, gói `med-ch01.json` và bảo tồn 100% lịch sử SRS khi nạp lại.
- [x] **Task 14: UI/UX System Overhaul, Design Tokens, 60fps & Component Sync** — Chuẩn hóa hệ màu giấy ấm `#F7F6F2` / tối `#0B0E14`, tách font `.font-en` (`Satoshi`) + `Plus Jakarta Sans` + `JetBrains Mono`, phản hồi `.es-pressable` và đồng bộ toàn bộ phân hệ/modal.
- [x] **Task 13: Onboarding Guide Modal, Supabase Google OAuth PKCE & Auto Cloud Sync** — Xác thực Google OAuth PKCE qua Supabase, đồng bộ Local-First 2 chiều bảng `user_cloud_states` (debounce 2000ms, auto-pull `visibilitychange`), sao lưu JSON ngoại tuyến và dọn sạch Mã PIN cũ.
- [x] **Task 12: Kiểm toán toàn dự án, đồng bộ Dual-Theme & khóa tầng hiển thị Safari iPadOS** — Sạch 0 lỗi TypeScript (`--noUnusedLocals --noUnusedParameters`), chuẩn hóa phản hồi JSON lỗi, giải phóng `MediaStreamTrack`/`AudioContext` và tắt `useGlobalTextSelection` khi mở modal.
- [x] **Task 11: Mở khóa tô đen iPadOS** — `select-text` cho văn bản tiếng Anh, `select-none` cho IPA/mốc thời gian và `data-no-lookup="true"` cho bản dịch tiếng Việt/header.
- [x] **Task 10: Global Text Selection & Phrase Lookup (`GlobalSelectionLookup`)** — Hook `useGlobalTextSelection`, `SelectionLookupPill` (`createPortal`), route `POST /api/vocab/lookup-phrase` và gom về 1 cổng `WordLookup` duy nhất.
- [x] **Task 9: Thay bộ App Icon `ES` mới & Dọn sạch mã nguồn** — Đồng bộ `/icons/app-icon.png` trên `index.html`, `manifest.webmanifest`, `AppModeNav.tsx` và `public/sw.js`.
- [x] **Task 8 & Không gian Writing + AI Tutor** — Dịch ngược Việt – Anh 3 đoạn, 15 gợi ý ẩn, giải thích 3 tầng + `tenseAnalysis`, `WritingTutorDrawer` (`createPortal`, tối đa 6 lượt hỏi–đáp/đoạn) và đồng bộ `writingLessons`.
- [x] **Task 7: Speaking Studio 2.0 & AI Coach** — Chấm phát âm 2 bước (`heardTranscript` + 4 trạng thái từ), Hard Guard `< 30%`, phân tích khẩu hình 3 tầng (`POST /api/pronunciation/coach`) và `SpeakingCoachDrawer`.
- [x] **Tasks 1–6: Nền tảng Shadowing, Tra từ Y khoa, Vocab SRS, Chấm phát âm Audio & PWA** — Khung 2 cột iPad / `100dvh` Mobile, nạp bài tĩnh + IndexedDB `[Từ máy]`, `WordLookupPopover` + chiết tự Y khoa, phát âm chuẩn Mỹ US-only + cache Audio Blob IndexedDB, Flashcard SRS 3 mức + AI Vocabulary Generator, thu âm `MediaRecorder` chấm điểm đa phương thức và đóng gói PWA.
