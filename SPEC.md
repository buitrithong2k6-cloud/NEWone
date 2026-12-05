# SPEC.md — English Studio (Shadowing · Vocab SRS · Writing Lab)

## 1. Tổng quan & Phạm vi
- **Tên ứng dụng:** English Studio
- **Mục tiêu:** Xây dựng hoàn chỉnh 3 không gian học tập liền mạch tối ưu cho cả Desktop/iPad Landscape (`>= 768px`) và Mobile (`< 768px`, Safari iPadOS / iOS / Chrome):
  1. **Shadowing:** Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1 kèm tra từ ngữ cảnh, bóc tách Y khoa, Speaking Studio 2.0 & AI Coach.
  2. **Từ vựng (Vocab Vault & Flashcard SRS):** Ôn tập Flashcard theo thuật toán giãn cách 3 mức, AI Vocabulary Generator và quản lý kho từ chuyên ngành/cụm từ.
  3. **Writing (Dịch Việt – Anh 3 đoạn):** Sinh bài luyện viết 3 đoạn theo CEFR kèm 15 gợi ý ẩn, chấm sửa 3 tầng, phân tích thì và AI Tutor theo từng đoạn.

## 2. Hệ thống Thiết kế (Dual-Theme Design System: Warm Pastel Bento Light Mode mặc định + Flat Matte Dark Mode)
- **Màu sắc & Giao diện:** Hỗ trợ đồng bộ 100% Light Mode (Warm Pastel Bento `--es-canvas: #F7F6F2`, `--es-surface: #FFFFFF`, `--es-surface-inset: #F1EFEA`, `--es-border: #E5E2DC`, `--es-ink: #111827`) và Dark Mode (Flat Matte Dark `--es-canvas: #0B0E14`, `--es-surface: #181B22`, `--es-surface-inset: #12151B`, `--es-border: #262A34`, `--es-ink: #F1F5F9`) thông qua CSS Variables (`:root` & `.dark`), `@custom-variant dark` trong `src/index.css`, và nút gạt trên Header (`useTheme`). Toàn bộ component và modal dùng semantic tokens (`bg-canvas`, `bg-surface`, `bg-surface-inset`, `border-hairline`, `text-ink`, `text-ink-muted`, `bg-cta`, `bg-pastel-*`).
- **Thanh điều hướng trên cùng (`AppModeNav`):** Logo `/icons/app-icon.png` + "English Studio / AI Language Lab" và nút Pill Dropdown chuyển đổi giữa `Shadowing` | `Từ vựng` | `Writing` (portal `z-[999]`, kèm chấm báo số thẻ SRS đến hạn ôn); bên phải gồm nút chuyển chế độ Sáng/Tối, nút Đồng bộ Mã PIN / Sao lưu JSON / Cài đặt PWA (`SyncBackupModal`) và nút bánh răng cài đặt Gemini API Key cá nhân (`ApiKeyModal`).
- **Phân tầng hiển thị (`z-index`) & Safari iPadOS:**
  - `StickyMediaBar` (`z-20`), `AppModeNav` header (`z-40`), `WordLookupPopover` (`z-[900]`), `SelectionLookupPill` (`z-[950]`), các menu & drawer độc lập qua `createPortal(..., document.body)` (`AppModeNav` menu, `MediaSettingsMenu`, `SpeakingCoachDrawer`, `WritingTutorDrawer`) ở mức `z-[999]`, hộp thoại modal (`SyncBackupModal`, `LocalLessonModal`, `AiVocabGeneratorModal` ở `z-[1000]`; `ApiKeyModal` ở `z-[1005]`), toast thông báo (`z-[1010]`).
  - `SpeakingCoachDrawer` tự tạm dừng media và hủy ghi âm trước khi mở trên Safari iPadOS; `useGlobalTextSelection` tự tắt và xóa vùng chọn khi bất kỳ modal cài đặt nào đang mở (`isApiKeyModalOpen || isLocalModalOpen || isSyncModalOpen`).
- **Không gian Shadowing (ẩn bằng CSS `hidden` khi chuyển chế độ, không unmount để giữ nguyên media & câu đang học):**
  - **Thanh bài học (`ShadowingLessonBar`):** Menu chọn bài học gộp từ `public/lessons/index.json` + IndexedDB (`[Từ máy]`), nút xóa bài từ máy (chỉ hiện khi đang chọn bài `[Từ máy]`), nhãn CEFR và nút "Mở từ máy" (thu gọn thành icon thư mục nhỏ trên Mobile `< 768px`).
  - **Bố cục Desktop / iPad Landscape (`>= 768px`):** 2 cột cố định chiều cao: cột trái (35%) chứa trình phát HTML5 `<audio>` / `<video>` + `Segment List`; cột phải (65%) chứa thanh công cụ, Khung câu trọng tâm (karaoke từng từ) và `Speaking Studio`.
  - **Bố cục Mobile (`< 768px`):** `100dvh` + `env(safe-area-inset-bottom)` với `StickyMediaBar`, `MobileTabSwitcher` (`Đang luyện` / `Danh sách (N)`) và `ActivePracticePanel`.
- **Không gian Từ vựng (`VocabWorkspace`):**
  - **Hệ thống thư mục phân cấp (`VocabFolder`):** Phân chia thành nhóm `medical` (`med-general` + `med-ch01..med-ch22` theo giáo trình *The Language of Medicine* Ch.01-Ch.22) và `general` (`daily-life`, `daily-phrases`, `daily-work`), hỗ trợ lọc hàng đợi SRS theo `selectedFolderId` và nạp gói dữ liệu tĩnh từ `public/vocab-packs/manifest.json` (`med-ch01.json`).
  - **Chiết tự Y khoa song ngữ 3 vế chuẩn Chabner:** Cấu trúc `medicalBreakdown` (`prefix`, `root`, `suffix`) luôn tuân thủ định dạng song ngữ `"<token>: <English meaning> (<Nghĩa tiếng Việt ngắn gọn>)"`; cơ chế khử trùng lặp từ gốc và làm mới `medicalBreakdown` khi nạp lại gói sách nhưng giữ nguyên 100% lịch sử SRS (`repetitions`, `intervalDays`, `nextReviewAt`, `lastReviewedAt`) và `folderId` của thẻ cũ.
  - **Thanh phụ & Tiến trình SRS:** 2 sub-tab `Ôn tập (SRS)` và `Kho từ vựng (N)` + dropdown lọc nhanh chuyên ngành bên phải; thanh tiến trình ngang `Card X / Y` kèm cặp nút **`← Thẻ trước`** / **`Thẻ sau →`** (hỗ trợ phím `ArrowLeft`/`ArrowRight`, lướt thẻ tự do không làm thay đổi SRS) và `% hoàn thành`.
  - **Thẻ Flashcard Mobile (`< 768px`):** Mặt trước gọn giữa màn hình (nhãn chuyên ngành + CEFR, 1 nút loa `US`, từ + IPA, nút gạt `Hiện câu ngữ cảnh gốc` mặc định ẩn, gợi ý chạm lật); Mặt sau 1 cột dọc cuộn nội bộ (Từ + IPA → Khối `THÀNH TỐ` 3 ô chỉ hiện khi Y khoa → `ĐỊNH NGHĨA NGỮ CẢNH` + từ loại + sắc thái `nuance` + chip `Cụm đi kèm` → `CÂU VÍ DỤ THỰC TẾ` highlight từ kèm nút `Nghe câu mẫu (US)` + gạt tốc độ `0.8x / 1.0x` → nút ẩn/hiện câu ngữ cảnh gốc); đáy màn hình ghim cố định (`safe-area-inset-bottom`) 3 nút ngang hàng `✕ Quên` | `⊙ Khó` | `✓ Thuộc`.
  - **Thẻ Flashcard Desktop / iPad (`>= 768px`):** Vùng thẻ cuộn nội bộ căn giữa (`max-w-[780px]`), đỉnh thẻ hiện nhãn chuyên ngành + CEFR + 1 nút loa `US` + từ lớn + IPA + hàng phân tách thành tố (nếu Y khoa); thân thẻ chia 2 cột song song trong 2 hộp chìm (`ĐỊNH NGHĨA NGỮ CẢNH` kèm sắc thái `nuance` & chip `Cụm đi kèm` bên trái, `CÂU VÍ DỤ THỰC TẾ` highlight từ + nút `Nghe câu mẫu (US)` + gạt tốc độ `0.8x / 1.0x` bên phải); mép dưới ghim cố định thanh 3 nút chấm điểm kèm phím tắt `[1]` Quên, `[2]` Khó, `[3]` Thuộc, `[Space]` lật thẻ và `[←/→]` chuyển thẻ.

## Quy chuẩn Giao diện & Design Tokens (UI Architecture)
- **Hệ màu 60-30-10 & Bề mặt:** Nền giấy ấm (`#F7F6F2` light / `#0B0E14` dark) kết hợp màu nhấn Indigo (`#4F46E5` / `#6366F1`), bóng đổ bề mặt `--es-shadow-card` / `--es-shadow-float` và loại bỏ hoàn toàn viền đen cứng Wireframe Look.
- **Bộ màu Pastel chấm điểm & Sắc thái:** Sử dụng các tone `mint`, `peach`, `rose`, `lavender` cho trạng thái SRS, thẻ từ vựng và chỉ số tiến độ.
- **Quy tắc Typography:** Tách font tiếng Anh `.font-en` (`Satoshi`), giữ `Plus Jakarta Sans` cho UI tiếng Việt và `JetBrains Mono` cho IPA / thời gian / mã code.
- **Chuẩn chạm 60fps & Responsive:** Phản hồi chạm `.es-pressable`, vùng bấm tối thiểu `40–44px`, xử lý `safe-area-inset` cho Safari iPadOS/Mobile.
- **Nguyên tắc kỹ thuật UI:** Tinh chỉnh giao diện hoàn toàn không làm thay đổi hay ảnh hưởng đến logic cốt lõi của IndexedDB, Supabase Auth hay các route API backend.

## 3. Tính năng Cốt lõi
1. **Nạp bài học độc lập, Trình phát HTML5 Audio/Video & Ghi nhớ vị trí phát:**
   - Nạp danh sách bài học từ `public/lessons/index.json` và tải chi tiết `public/lessons/<folder>/lesson.json` + file media đi kèm (`src/services/lessonLoader.ts`).
   - Mở bài học từ bộ nhớ thiết bị (cặp file `.mp3`/`.mp4` + `.json`), lưu bền vững vào IndexedDB (`src/services/localLessonStorage.ts`) và giữ nguyên danh sách khi chuyển bài.
   - Đồng bộ chạy chữ từng từ mượt mà bằng `requestAnimationFrame` và `src/utils/syncEngine.ts`; tự động tạm dừng media khi chuyển sang tab `Từ vựng` (không unmount) và lưu `lastLessonId` + `lastCurrentTime` vào `localStorage` để mở lại trình duyệt vẫn nhớ đúng đoạn đang học dở.
2. **Chạm từ để tra cứu ngữ cảnh, Bóc tách Y khoa, Phát âm chuẩn Mỹ (US-only) & AI Caching 2 tầng:**
   - Chạm vào bất kỳ từ nào trong câu trọng tâm để tự động tạm dừng media và mở `WordLookupPopover` (Popover neo gọn trong viewport trên Desktop/iPad `>= 768px`; Bottom Sheet tối màu có lớp phủ trên Mobile `< 768px`).
   - Gọi Gemini qua chuỗi model khóa cứng `runWithFixedGeminiModels` trong `server/geminiModels.ts` (`gemini-3.1-flash-lite` và dự phòng `gemini-3.5-flash-lite`) cho toàn bộ route AI (`/api/dictionary/lookup`, `/api/vocab/generate`, `/api/vocab/lookup-phrase`, `/api/pronunciation/evaluate`, `/api/pronunciation/coach`, `/api/writing/*`); mọi route API trong `server.ts` luôn trả về `Content-Type: application/json` chuẩn ngay cả khi lỗi mạng, timeout hay API Key sai. Timeout tra từ `15s` server / `20s` `AbortController` frontend, `maxOutputTokens: 480`, tắt suy luận thừa `ThinkingLevel.MINIMAL`, trả về từ loại, IPA, nghĩa tiếng Việt sát ngữ cảnh, ví dụ, phân loại `category`/`domainLabel` và `medicalBreakdown` chỉ khi `isMedicalTerm === true`.
   - **Hệ thống phát âm chuẩn Mỹ 100% (US-only) & Cache Audio Blob IndexedDB:**
     + Loại bỏ hoàn toàn nút loa UK trên toàn ứng dụng; chỉ dùng duy nhất nút `US` (có vòng xoay tải & khóa bấm đúp).
     + Backend `GET /api/audio/us-word?term=...` lấy âm thanh theo chuỗi ưu tiên: (1) Cambridge Dictionary US (`us_pron` `.mp3`) → (2) Free Dictionary API US (chỉ chọn `-us.mp3`) → (3) Microsoft Edge Neural TTS (`en-US-AndrewNeural`, dự phòng `en-US-AvaNeural`, timeout 8s).
     + Backend `POST /api/audio/tts` đọc câu ví dụ tiếng Anh bằng Edge Neural TTS US (`en-US-AndrewNeural`) với ngữ điệu Shadowing tự nhiên (trả HTTP 503 JSON sạch nếu lỗi để frontend fallback).
     + Module `src/services/pronunciationService.ts` (`playUsWord`, `playUsSentence`) lưu `Blob` âm thanh vào IndexedDB (`english_studio_audio_cache_db`, khóa `word:<normalizedTerm>` & `sentence:<hash>`) giúp phát tức thì 0ms và offline từ lần bấm thứ 2, hỗ trợ `playbackRate` `0.8x / 1.0x` giữ cao độ tự nhiên, tự động fallback `Web Speech API` (`en-US`) nếu mất mạng mà chưa có cache.
   - **Caching 2 tầng từ điển (`src/services/dictionaryCache.ts`):** Tầng 1 là `Map` trên RAM (0ms); Tầng 2 là IndexedDB (lưu bền vững dùng được offline).
   - Nút "Lưu từ" đồng bộ trực tiếp vào kho từ vựng IndexedDB (`src/services/vocabStorage.ts`).
3. **Không gian Từ vựng, AI Vocabulary Generator, Kho thẻ IndexedDB & Thuật toán SRS 3 mức:**
   - Lưu trữ bền vững bằng IndexedDB (`src/services/vocabStorage.ts`), tự động di trú dữ liệu cũ từ `saved_vocab` trong `localStorage` ở lần chạy đầu tiên; tương thích ngược 100% với các trường mở rộng tùy chọn (`cefrLevel`, `nuance`, `collocations`).
   - Định danh thẻ theo `normalizedTerm + contextHash` (cùng từ khác câu ngữ cảnh lưu thành 2 thẻ riêng; trùng cả 2 thì cập nhật nội dung đè nhưng bảo toàn lịch sử SRS qua `upsertVocabCardsPreserveSRS`).
   - Thuật toán SRS 3 mức: `Quên` (`intervalDays = 0`, giữ lại hỏi lại trong phiên hiện tại), `Khó` (`intervalDays = 1`), `Thuộc` (giãn ngày `3 -> 7 -> 14 -> 30`).
   - **AI Vocabulary Generator (`POST /api/vocab/generate` + `src/services/vocabGeneratorService.ts` + `src/components/AiVocabGeneratorModal.tsx`):** Tách riêng khỏi `/api/dictionary/lookup` (`maxOutputTokens: 2500`, timeout `25s` server / `30s` frontend, tối đa 8 thẻ/lần gọi), hỗ trợ 1 từ, danh sách từ hoặc dán đoạn văn (ưu tiên Y khoa/chuyên ngành → cụm động từ → từ học thuật B2–C2 và tự trích `contextSentence`), chọn mức câu ví dụ (`Tự động` | `Cơ bản` | `Chuyên sâu`), giữ nguyên input khi lỗi kèm nút `Thử lại` & `Đổi API Key`, Bước 2 xem trước thẻ kèm nhãn trùng `Đã có trong kho` (mặc định bỏ tích), `Chỉnh sửa nhanh` inline và nút loa `US` phát từ chuẩn Mỹ.
   - Chế độ `Kho từ vựng`: tìm kiếm, 5 chip lọc (`Tất cả`, `Cần ôn`, `Cụm từ & Giới từ`, `Y khoa`, `Chuyên ngành khác`), lưới thẻ 3/2/1 cột có loa `US`, trạng thái hạn ôn và nút xóa.
4. **Speaking Studio 2.0 & AI Coach (Chấm phát âm & Huấn luyện khẩu hình):**
   - **Bộ thu âm chuẩn Safari iPadOS & Chrome Android (`src/services/audioRecorderService.ts`):** Dùng `MediaRecorder` dò định dạng theo thứ tự `audio/webm;codecs=opus` → `audio/webm` → `audio/mp4` → `audio/aac` (`32kbps`), giới hạn tối đa 30 giây (đếm ngược `30s -> 0s`), chặn cục bộ bản thu `< 1s` hoặc im lặng (`AnalyserNode` peak RMS `< 0.012`) không gọi API, bắt buộc giải phóng toàn bộ `MediaStreamTrack` và đóng `AudioContext` ngay khi dừng/hủy/lỗi để tránh tụt âm lượng loa iPadOS.
   - **Quy trình chấm 2 bước & 4 trạng thái từ:** Chấm điểm qua `POST /api/pronunciation/evaluate` và phân tích AI Coach qua `POST /api/pronunciation/coach`. Hệ thống thực hiện quy trình 2 bước (lấy `heardTranscript` trước, đối chiếu từng từ sau) với 4 trạng thái từ (`'correct' | 'close' | 'incorrect' | 'omitted'`), áp dụng Hard Guard `< 30%` từ bảo vệ `Best Score`.
   - **Thẻ phân tích khẩu hình 3 tầng (`SpeakingCoachDrawer`):** Trả về `wordIssues` (`heardAs`, `ipa`, `l1Trap`, `articulationTip`). `SpeakingCoachDrawer` hoạt động độc lập qua `createPortal` (lưu tạm theo câu hiện tại, tự ngắt media/micro khi mở trên Safari iPadOS).
   - Lưu tiến độ `Best Score` (≥ 75%) trong IndexedDB (`english_studio_practice_db`).

## 4. Kiến trúc Dữ liệu
- Kiểu dữ liệu TypeScript chặt (0 `any`) tại các module `src/types/`.
- Tách riêng toàn bộ dịch vụ & hook: `server/pronunciationEvaluator.ts`, `server/syncStore.ts`, `src/services/audioRecorderService.ts`, `src/services/pronunciationEvalService.ts`, `src/services/storageService.ts`, `src/services/localLessonStorage.ts`, `src/services/dictionaryCache.ts`, `src/services/vocabStorage.ts`, `src/services/vocabGeneratorService.ts`, `src/services/pronunciationService.ts`, `src/services/geminiDictionary.ts`, `src/services/phraseLookupService.ts`, `src/hooks/useGlobalTextSelection.ts`, `src/components/SelectionLookupPill.tsx`.
- **Global Text Selection & Phrase Lookup (`GlobalSelectionLookup` & `POST /api/vocab/lookup-phrase`):**
  - Kích hoạt tra từ & cụm từ bằng tô đen toàn ứng dụng (tương thích tuyệt đối Safari iPadOS) qua `useGlobalTextSelection` và `SelectionLookupPill` (render sát mép dưới qua `createPortal`, chống mất vùng chọn bằng `e.preventDefault()`).
  - Gom về 1 cổng `WordLookup` duy nhất (tự động phân luồng tra từ đơn hoặc tra cụm từ qua `lookupPhraseWithCache` với session cache `Map`, hỗ trợ phát âm và lưu Sổ từ vựng).
   - Mở khóa tô đen mượt mà trên Safari iPadOS (`select-text` cho văn bản tiếng Anh, `select-none` cho IPA/số thứ tự/mốc thời gian, `data-no-lookup="true"` cho bản dịch tiếng Việt & header).

## Không gian Writing (Dịch ngược Việt – Anh 3 đoạn, AI Tutor & Đồng bộ Mã PIN)
- **Kiểu dữ liệu & Chế độ (`src/types/vocab.ts`, `src/types/writing.ts`):**
  - Mở rộng `AppMode = 'shadowing' | 'vocab' | 'writing'`.
  - Cấu trúc `WritingLesson` gồm 3 đoạn (`segments`), 15 cụm từ gợi ý ẩn, trạng thái `in_progress | completed`, điểm `overallScore`, và bộ đếm `readAloudCount`.
  - Giải thích 3 tầng & phân tích thì (`tenseAnalysis`).
  - **AI Tutor (`WritingTutorDrawer`):** Render qua `createPortal(..., document.body)` với `z-[999]` (đồng bộ tầng hiển thị với `SpeakingCoachDrawer`), lưu tối đa 12 tin nhắn (6 lượt hỏi–đáp) mỗi đoạn, render Markdown sạch (bold/code/list) và cung cấp 4 chip gợi ý 1 chạm.
- **Backend & Đồng bộ:**
  - Route backend: `POST /api/writing/generate`, `POST /api/writing/evaluate`, `POST /api/writing/tutor`.
  - **Onboarding Guide & Supabase Google Cloud Sync (`src/components/OnboardingGuideModal.tsx`, `src/services/supabaseClient.ts`, `src/services/cloudSyncService.ts`, `src/hooks/useAuthSync.ts`):**
    - Hướng dẫn thao tác nhanh Guest-First 4 bước qua `OnboardingGuideModal` (`z-[999]`, Warm Pastel Bento, lưu cờ `es_onboarding_seen`).
    - Kiến trúc xác thực Google OAuth (chuẩn PKCE, tương thích tuyệt đối Safari iPadOS PWA) qua Supabase.
    - Dịch vụ đồng bộ ngầm Local-First 2 chiều với bảng `user_cloud_states` (`pullAndMergeCloudState`, `pushLocalStateToCloud`), tự động đồng bộ debounce 2000ms sau thao tác học và kéo lại khi `visibilitychange` trên iPad; kết hợp xuất/nhập tệp JSON sao lưu ngoại tuyến làm phương án dự phòng offline.
  - App Icon `ES` mới (`/icons/app-icon.png`) được cập nhật đồng bộ trong `index.html`, `manifest.webmanifest`, `AppModeNav.tsx` và `public/sw.js`.

## Định hướng tương lai (Roadmap)
- **Phân hệ Reading (Đọc hiểu lâm sàng & Bôi đen tra từ theo chương):** Tích hợp phân hệ đọc tài liệu/bệnh án y khoa chuyên sâu kèm tra từ trực tiếp và lưu tự động vào kho SRS.