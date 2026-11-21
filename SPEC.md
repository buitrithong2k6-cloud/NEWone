# SPEC.md — English Studio (V1: Shadowing Practice)

## 1. Tổng quan & Phạm vi V1
- **Tên ứng dụng:** English Studio
- **Mục tiêu V1:** Xây dựng hoàn chỉnh màn hình luyện tập Shadowing (Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1) tối ưu cho cả iPad Landscape (`>= 768px`) và Mobile (`< 768px`, Safari iOS / Chrome).
- **Ngoài phạm vi V1 (Làm ở V2):** Màn hình luyện trắc nghiệm từ vựng (Vocab Practice), đăng nhập tài khoản, đồng bộ Supabase.

## 2. Hệ thống Thiết kế (Flat Matte Dark Mode)
- **Màu sắc:** Nền chính `#0F1115`, thẻ nổi `#181B22`, viền 1px `#262A34`, màu nhấn chính `#6366F1` (Indigo), đúng/xanh `#10B981`, sai/đỏ `#F43F5E`.
- **Thanh điều hướng trên cùng:** Logo "English Studio", menu chọn bài học gộp từ `public/lessons/index.json` + IndexedDB (`[Từ máy]`), nút xóa bài từ máy (chỉ hiện khi đang chọn bài `[Từ máy]`), nhãn CEFR, nút "Mở từ máy" (tự thu gọn thành icon thư mục nhỏ trên Mobile `< 768px` để nhường chiều ngang cho dropdown).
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
2. **Chạm từ để tra cứu & AI Caching 2 tầng:**
   - Chạm vào bất kỳ từ nào trong câu trọng tâm để mở Popover: Nghĩa tiếng Việt, từ loại, từ đồng nghĩa, nút "Giải thích trong câu".
   - Tự động hiển thị khung **Medical Etymology (Tiền tố - Gốc từ - Hậu tố)** CHỈ KHI từ đó là thuật ngữ y khoa.
   - **Caching 2 tầng (localStorage):** Tầng 1 lưu theo từ gốc; Tầng 2 lưu theo cặp `Từ + Câu gốc`. Nếu đã hỏi trước đó, hiển thị ngay lập tức không gọi lại Gemini API.
   - Nút "Lưu từ" lưu ngầm thẻ từ vào danh sách `saved_vocab` trong localStorage (dùng cho V2).
3. **Thu âm & AI Huấn luyện phát âm (Gemini Audio):**
   - Thu âm trực tiếp từ micro iPad bằng `MediaRecorder` (tối đa 30 giây, tương thích tốt Safari iPadOS).
   - Gửi file audio + câu gốc lên Gemini (Multimodal) để: (a) chép lại lời người dùng đọc, (b) chấm điểm từng từ và hiển thị dạng thẻ màu (Xanh = đúng, Đỏ = sai/thiếu), (c) mở bảng "Nhờ AI nhận xét phát âm" gồm 5 mục: Đánh giá chung, Điểm tốt, Điểm cần cải thiện, Mẹo luyện tập, Nút thử lại.

## 4. Kiến trúc Dữ liệu
- Kiểu dữ liệu TypeScript chặt (không dùng `any`) tập trung tại `src/types/lesson.ts` (`WordTimestamp`, `Segment`, `LessonData`, `LessonManifestItem`, `LessonListEntry`).
- Tách riêng toàn bộ thao tác đọc/ghi `localStorage` (`src/services/storageService.ts`) và IndexedDB (`src/services/localLessonStorage.ts`) để sẵn sàng mở rộng ở V2 mà không cần sửa giao diện.
