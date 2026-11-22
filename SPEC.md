# SPEC.md — English Studio (V1: Shadowing Practice & Vocab SRS)

## 1. Tổng quan & Phạm vi V1
- **Tên ứng dụng:** English Studio
- **Mục tiêu V1:** Xây dựng hoàn chỉnh 2 không gian học tập liền mạch tối ưu cho cả Desktop/iPad Landscape (`>= 768px`) và Mobile (`< 768px`, Safari iOS / Chrome):
  1. **Shadowing:** Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1 kèm tra từ ngữ cảnh & bóc tách Y khoa.
  2. **Từ vựng (Vocab Vault & Flashcard SRS):** Ôn tập Flashcard theo thuật toán giãn cách 3 mức và quản lý kho từ chuyên ngành/cụm từ.
- **Lộ trình tiếp theo:** Thu âm iPad & Gemini Audio chấm phát âm (Task 5), Đóng gói PWA & Đồng bộ Mã PIN (Task 6).

## 2. Hệ thống Thiết kế (Flat Matte Dark Mode — Chuẩn Widescreen Thống nhất)
- **Màu sắc:** Nền chính `#0B0E14` / `#0F1219`, bề mặt thẻ nổi `#161A23` / `#1A1F2B` với viền mảnh `#262C3A` và ánh sáng nền (glow) nhẹ ở đỉnh thẻ; màu nhấn chính Indigo/Periwinkle `#7C83FF` / `#6366F1`; trạng thái/chuyên ngành: Emerald `#10B981` / `#34D399` (tiến trình SRS, `Y khoa`, nút `Thuộc`), Đỏ trầm (`Quên`), Xanh lam trầm (`Khó`), Hổ phách (`Cụm từ & Giới từ`), Tím (`Chuyên ngành khác`).
- **Thanh điều hướng trên cùng (`AppModeNav`):** Logo + tên "English Studio" bên trái, cụm chuyển đổi ngang hàng `Shadowing` | `Từ vựng` (kèm badge đếm số thẻ đến hạn ôn) ở giữa, icon bánh răng cài đặt Gemini API Key cá nhân (`ApiKeyModal`) bên phải.
- **Không gian Shadowing (ẩn bằng CSS `hidden` khi chuyển sang `Từ vựng`, không unmount để giữ nguyên media & câu đang học):**
  - **Thanh bài học (`ShadowingLessonBar`):** Menu chọn bài học gộp từ `public/lessons/index.json` + IndexedDB (`[Từ máy]`), nút xóa bài từ máy (chỉ hiện khi đang chọn bài `[Từ máy]`), nhãn CEFR và nút "Mở từ máy" (thu gọn thành icon thư mục nhỏ trên Mobile `< 768px`).
  - **Bố cục Desktop / iPad Landscape (`>= 768px`):** 2 cột cố định chiều cao: cột trái (35%) chứa trình phát HTML5 `<audio>` / `<video>` + `Segment List`; cột phải (65%) chứa thanh công cụ, Khung câu trọng tâm (karaoke từng từ) và `Speaking Studio`.
  - **Bố cục Mobile (`< 768px`):** `100dvh` + `env(safe-area-inset-bottom)` với `StickyMediaBar`, `MobileTabSwitcher` (`Đang luyện` / `Danh sách (N)`) và `ActivePracticePanel`.
- **Không gian Từ vựng (`VocabWorkspace`):**
  - **Thanh phụ & Tiến trình SRS:** 2 sub-tab `Ôn tập (SRS)` và `Kho từ vựng (N)` + dropdown lọc nhanh chuyên ngành bên phải; thanh tiến trình ngang `Card X / Y` kèm cặp nút **`← Thẻ trước`** / **`Thẻ sau →`** (hỗ trợ phím `ArrowLeft`/`ArrowRight`, lướt thẻ tự do không làm thay đổi SRS) và `% hoàn thành`.
  - **Thẻ Flashcard Mobile (`< 768px`):** Mặt trước gọn giữa màn hình (nhãn chuyên ngành + CEFR, 1 nút loa `US`, từ + IPA, nút gạt `Hiện câu ngữ cảnh gốc` mặc định ẩn, gợi ý chạm lật); Mặt sau 1 cột dọc cuộn nội bộ (Từ + IPA → Khối `THÀNH TỐ` 3 ô chỉ hiện khi Y khoa → `ĐỊNH NGHĨA NGỮ CẢNH` + từ loại + sắc thái `nuance` + chip `Cụm đi kèm` → `CÂU VÍ DỤ THỰC TẾ` highlight từ kèm nút `Nghe câu mẫu (US)` + gạt tốc độ `0.8x / 1.0x` → nút ẩn/hiện câu ngữ cảnh gốc); đáy màn hình ghim cố định (`safe-area-inset-bottom`) 3 nút ngang hàng `✕ Quên` | `⊙ Khó` | `✓ Thuộc`.
  - **Thẻ Flashcard Desktop / iPad (`>= 768px`):** Vùng thẻ cuộn nội bộ căn giữa (`max-w-[780px]`), đỉnh thẻ hiện nhãn chuyên ngành + CEFR + 1 nút loa `US` + từ lớn + IPA + hàng phân tách thành tố (nếu Y khoa); thân thẻ chia 2 cột song song trong 2 hộp chìm (`ĐỊNH NGHĨA NGỮ CẢNH` kèm sắc thái `nuance` & chip `Cụm đi kèm` bên trái, `CÂU VÍ DỤ THỰC TẾ` highlight từ + nút `Nghe câu mẫu (US)` + gạt tốc độ `0.8x / 1.0x` bên phải); mép dưới ghim cố định thanh 3 nút chấm điểm kèm phím tắt `[1]` Quên, `[2]` Khó, `[3]` Thuộc, `[Space]` lật thẻ và `[←/→]` chuyển thẻ.

## 3. Tính năng Cốt lõi
1. **Nạp bài học độc lập, Trình phát HTML5 Audio/Video & Ghi nhớ vị trí phát:**
   - Nạp danh sách bài học từ `public/lessons/index.json` và tải chi tiết `public/lessons/<folder>/lesson.json` + file media đi kèm (`src/services/lessonLoader.ts`).
   - Mở bài học từ bộ nhớ thiết bị (cặp file `.mp3`/`.mp4` + `.json`), lưu bền vững vào IndexedDB (`src/services/localLessonStorage.ts`) và giữ nguyên danh sách khi chuyển bài.
   - Đồng bộ chạy chữ từng từ mượt mà bằng `requestAnimationFrame` và `src/utils/syncEngine.ts`; tự động tạm dừng media khi chuyển sang tab `Từ vựng` (không unmount) và lưu `lastLessonId` + `lastCurrentTime` vào `localStorage` để mở lại trình duyệt vẫn nhớ đúng đoạn đang học dở.
2. **Chạm từ để tra cứu ngữ cảnh, Bóc tách Y khoa, Phát âm chuẩn Mỹ (US-only) & AI Caching 2 tầng:**
   - Chạm vào bất kỳ từ nào trong câu trọng tâm để tự động tạm dừng media và mở `WordLookupPopover` (Popover neo gọn trong viewport trên Desktop/iPad `>= 768px`; Bottom Sheet tối màu có lớp phủ trên Mobile `< 768px`).
   - Gọi Gemini (chỉ dùng 2 model `gemini-3.1-flash-lite` và dự phòng `gemini-3.8-flash` trong `server.ts` tại `/api/dictionary/lookup`, timeout `15s` server / `20s` `AbortController` frontend, `maxOutputTokens: 480`, tắt suy luận thừa `ThinkingLevel.MINIMAL`, trả về từ loại, IPA, nghĩa tiếng Việt sát ngữ cảnh, ví dụ, phân loại `category`/`domainLabel` và `medicalBreakdown` chỉ khi `isMedicalTerm === true`).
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
4. **Thu âm & AI Huấn luyện phát âm (Gemini Audio — Task 5):**
   - Thu âm trực tiếp từ micro iPad bằng `MediaRecorder` (tối đa 30 giây, tương thích tốt Safari iPadOS) và chấm điểm phát âm từng từ kèm bảng nhận xét 5 mục.

## 4. Kiến trúc Dữ liệu
- Kiểu dữ liệu TypeScript chặt (không dùng `any`) tại `src/types/lesson.ts`, `src/types/dictionary.ts` và `src/types/vocab.ts` (`VocabCard`, `VocabCardInput`, `GeneratedVocabCandidate`, `ExampleDifficultyLevel`, `VocabCategory`, `SrsRating`, `AppMode`).
- Tách riêng toàn bộ dịch vụ & hook: `src/services/storageService.ts` (`localStorage` + vị trí phát), `src/services/localLessonStorage.ts` (IndexedDB bài học), `src/services/dictionaryCache.ts` (RAM + IndexedDB từ điển), `src/services/vocabStorage.ts` (IndexedDB kho từ + di trú + SRS), `src/services/vocabGeneratorService.ts` (AI Generator + đối chiếu trùng), `src/services/pronunciationService.ts` (US-only Audio Engine + IndexedDB Blob Cache + Web Speech fallback), `src/services/geminiDictionary.ts`, `src/hooks/useWordLookup.ts`, `src/hooks/useVocabVault.ts`.
