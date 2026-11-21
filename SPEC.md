# SPEC.md — English Studio (V1: Shadowing Practice)

## 1. Tổng quan & Phạm vi V1
- **Tên ứng dụng:** English Studio
- **Mục tiêu V1:** Xây dựng hoàn chỉnh màn hình luyện tập Shadowing (Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1) tối ưu cho cả iPad Landscape (`>= 768px`) và Mobile (`< 768px`, Safari iOS / Chrome).
- **Ngoài phạm vi V1 (Làm ở V2):** Màn hình luyện trắc nghiệm từ vựng (Vocab Practice), đăng nhập tài khoản, đồng bộ Supabase.

## 2. Hệ thống Thiết kế (Flat Matte Dark Mode)
- **Màu sắc:** Nền chính `#0F1115`, thẻ nổi `#181B22`, viền 1px `#262A34`, màu nhấn chính `#6366F1` (Indigo), đúng/xanh `#10B981`, sai/đỏ `#F43F5E`.
- **Thanh điều hướng trên cùng:** Logo "English Studio", menu chọn bài học gộp từ `public/lessons/index.json` + IndexedDB (`[Từ máy]`), nút xóa bài từ máy (chỉ hiện khi đang chọn bài `[Từ máy]`), nhãn CEFR, nút "Mở từ máy" (tự thu gọn thành icon thư mục nhỏ trên Mobile `< 768px` để nhường chiều ngang cho dropdown) và icon cài đặt API Key Gemini cá nhân (`ApiKeyModal`).
- **Bố cục Desktop / iPad Landscape (`>= 768px`):** 2 cột cố định chiều cao (`100dvh`):
  - **Cột trái (35%):** Trình phát HTML5 `<audio>` / `<video>` ghim trên cùng (thanh mỏng cho `.mp3`, khung video tối đa ~190px cho `.mp4`) kèm thống kê tiến độ (`số câu đã làm / tổng số câu`, `% độ chính xác`), và `Segment List` cuộn độc lập phía dưới hiển thị rõ 4–5 câu có chấm trạng thái Xanh/Đỏ.
  - **Cột phải (65%):** Thanh công cụ (bật/tắt IPA, bật/tắt Dịch nghĩa, Repeat, nút gạt `playbackMode` `Dừng cuối câu` / `Chạy liên tục`, tốc độ `0.5x`–`1.5x`), Khung câu trọng tâm (karaoke từng từ), và Khung `Speaking Studio`.
- **Bố cục Mobile (`< 768px`):** Dùng `100dvh` và `env(safe-area-inset-bottom)`:
  - `StickyMediaBar`: Ghim trình phát ngay dưới Header (Video `~190px` `object-contain`; Audio co gọn thành thanh `~64px`).
  - `MobileTabSwitcher`: 2 tab `Đang luyện` (mặc định) và `Danh sách (N)`.
  - `ActivePracticePanel` (Tab `Đang luyện`): Thanh công cụ, câu trọng tâm (karaoke + IPA + dịch), 2 nút `◀ Trước` / `Sau ▶`, và `Speaking Studio` ngay bên dưới.
  - Tab `Danh sách (N)`: Tự cuộn mượt (`scrollIntoView`) tới câu đang học; chạm chọn bất kỳ câu nào sẽ chuyển ngay về tab `Đang luyện` và phát luôn câu đó.

## 3. Tính năng Cốt lõi
1. **Nạp bài học độc lập & Trình phát HTML5 Audio/Video:**
   - Nạp danh sách bài học từ `public/lessons/index.json` và tải chi tiết `public/lessons/<folder>/lesson.json` + file media đi kèm (`src/services/lessonLoader.ts`).
   - Mở bài học từ bộ nhớ thiết bị (cặp file `.mp3`/`.mp4` + `.json`), lưu bền vững vào IndexedDB (`src/services/localLessonStorage.ts`) và giữ nguyên danh sách khi chuyển bài.
   - Đồng bộ chạy chữ từng từ mượt mà bằng `requestAnimationFrame` và `src/utils/syncEngine.ts` theo mốc thời gian chuẩn trong `lesson.json` (thuật toán 2 tầng: ưu tiên khớp chính xác `words: WordTimestamp[]`, tự động fallback ước lượng theo độ dài ký tự nếu thiếu `words`).
   - Xử lý an toàn khi thiếu file media trên đĩa (hiển thị hướng dẫn nạp file, không crash ứng dụng).
2. **Chạm từ để tra cứu ngữ cảnh, Bóc tách Y khoa, Phát âm US/UK & AI Caching 2 tầng:**
   - Chạm vào bất kỳ từ nào trong câu trọng tâm để tự động tạm dừng media và mở `WordLookupPopover` (Popover neo gọn trong viewport trên Desktop/iPad `>= 768px`; Bottom Sheet tối màu có lớp phủ trên Mobile `< 768px`).
   - Gọi Gemini (gọi trực tiếp `gemini-3.1-flash-lite` kèm chuỗi fallback `gemini-3.8-flash` / `gemini-flash-latest` / `gemini-4-hydrogen` / `gemini-2.5-flash` khi 404/timeout trong `server.ts` tại `/api/dictionary/lookup`, kèm `AbortController` timeout 10 giây ở frontend, `responseMimeType: "application/json"`, `responseSchema` chặt chẽ, chống gọi trùng In-flight Promise và phân loại lỗi `MISSING_KEY` / `INVALID_KEY` / `RATE_LIMIT` / `NETWORK_ERROR`) trả về: từ loại, phiên âm IPA, nghĩa tiếng Việt sát ngữ cảnh câu gốc, ví dụ ngắn.
   - Tự động hiển thị khung **Phân tích thuật ngữ Y khoa (Tiền tố - Gốc từ - Hậu tố + giải thích)** CHỈ KHI `isMedicalTerm === true`.
   - Phát âm giọng người thật US / UK từ Free Dictionary API (`src/services/pronunciationService.ts`), tự động fallback sang `window.speechSynthesis` (`en-US` / `en-GB`) khi không có file audio, kèm liên kết mở nhanh `Cambridge ↗`.
   - **Caching 2 tầng (`src/services/dictionaryCache.ts`):** Tầng 1 là `Map` trên RAM (0ms); Tầng 2 là IndexedDB (lưu bền vững dùng được offline, khóa theo `normalizedWord + hash(contextSentence)`, lưu kèm URL audio US/UK).
   - Hỗ trợ nhập Gemini API Key cá nhân trong `ApiKeyModal` (`localStorage`: `english_studio_gemini_key`) ưu tiên trước biến môi trường máy chủ (`GEMINI_API_KEY`).
   - Nút "Lưu từ" lưu ngầm thẻ từ vào danh sách `saved_vocab` trong `localStorage` (dùng cho V2).
3. **Thu âm & AI Huấn luyện phát âm (Gemini Audio):**
   - Thu âm trực tiếp từ micro iPad bằng `MediaRecorder` (tối đa 30 giây, tương thích tốt Safari iPadOS).
   - Gửi file audio + câu gốc lên Gemini (Multimodal) để: (a) chép lại lời người dùng đọc, (b) chấm điểm từng từ và hiển thị dạng thẻ màu (Xanh = đúng, Đỏ = sai/thiếu), (c) mở bảng "Nhờ AI nhận xét phát âm" gồm 5 mục: Đánh giá chung, Điểm tốt, Điểm cần cải thiện, Mẹo luyện tập, Nút thử lại.

## 4. Kiến trúc Dữ liệu
- Kiểu dữ liệu TypeScript chặt (không dùng `any`) tập trung tại `src/types/lesson.ts` (`WordTimestamp`, `Segment`, `LessonData`, `LessonManifestItem`, `LessonListEntry`, `SelectedWordInfo`) và `src/types/dictionary.ts` (`WordLookupResult`, `MedicalBreakdown`, `DictionaryAudioUrls`, `DictionaryLookupError`, `SavedVocabItem`).
- Tách riêng toàn bộ dịch vụ dữ liệu và hook: `src/services/storageService.ts` (`localStorage` + `saved_vocab`), `src/services/localLessonStorage.ts` (IndexedDB bài học), `src/services/dictionaryCache.ts` (RAM + IndexedDB từ điển), `src/services/pronunciationService.ts` (US/UK audio + TTS fallback), `src/services/geminiDictionary.ts` (tra từ ngữ cảnh + chống gọi trùng), `src/hooks/useWordLookup.ts` để giữ `src/App.tsx` gọn nhẹ và sẵn sàng mở rộng V2.
