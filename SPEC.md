# SPEC.md — English Studio (V1: Shadowing Practice)

## 1. Tổng quan & Phạm vi V1
- **Tên ứng dụng:** English Studio
- **Mục tiêu V1:** Xây dựng hoàn chỉnh màn hình luyện tập Shadowing (Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1) tối ưu cho màn hình ngang iPad (Safari iPadOS).
- **Ngoài phạm vi V1 (Làm ở V2):** Màn hình luyện trắc nghiệm từ vựng (Vocab Practice), đăng nhập tài khoản, đồng bộ Supabase.

## 2. Hệ thống Thiết kế (Flat Matte Dark Mode)
- **Màu sắc:** Nền chính `#0F1115`, thẻ nổi `#181B22`, viền 1px `#262A34`, màu nhấn chính `#6366F1` (Indigo), đúng/xanh `#10B981`, sai/đỏ `#F43F5E`.
- **Bố cục:** 2 cột cố định chiều cao (`h-screen`) trên màn hình ngang iPad:
  - **Thanh điều hướng trên cùng:** Logo "English Studio", menu chọn bài học từ `public/lessons/index.json`, nhãn trình độ CEFR, nút "Mở từ máy".
  - **Cột trái (35%):** Trình phát HTML5 `<audio>` / `<video>` ghim trên cùng (tự co gọn dạng thanh mỏng cho `.mp3`, khung video tối đa ~190px cho `.mp4`) kèm thống kê tiến độ (`số câu đã làm / tổng số câu`, `% độ chính xác`), và danh sách câu (`Segment List`) cuộn độc lập phía dưới hiển thị rõ 4–5 câu có chấm trạng thái Xanh/Đỏ.
  - **Cột phải (65%):** Thanh công cụ (bật/tắt IPA, bật/tắt Dịch nghĩa, nút Repeat, nút gạt `playbackMode` `Dừng cuối câu` / `Chạy liên tục`, tốc độ phát `0.5x` – `1.5x`), Khung câu trọng tâm (hiệu ứng karaoke từng từ + cụm tinh chỉnh cục bộ `Start/End ±0.2s` & `Reset`), và Khung thu âm chấm phát âm phía dưới.

## 3. Tính năng Cốt lõi
1. **Nạp bài học độc lập & Trình phát HTML5 Audio/Video:**
   - Nạp danh sách bài học từ `public/lessons/index.json` và tải chi tiết `public/lessons/<folder>/lesson.json` + file media đi kèm (`src/services/lessonLoader.ts`).
   - Hỗ trợ mở bài học trực tiếp từ bộ nhớ thiết bị (chọn cặp file `.mp3`/`.mp4` + `.json` qua `URL.createObjectURL`) phù hợp với video `.mp4` dung lượng lớn trên iPad Files.
   - Đồng bộ chạy chữ từng từ mượt mà bằng `requestAnimationFrame` và `src/utils/syncEngine.ts` theo thuật toán 2 tầng: ưu tiên khớp chính xác `words: WordTimestamp[]`, tự động fallback ước lượng theo độ dài ký tự nếu câu chưa có mảng `words`.
   - Tinh chỉnh mốc thời gian cục bộ từng câu (`Start ±0.2s`, `End ±0.2s`, `Reset`), tự động lưu vào `storageService.ts`.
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
- Kiểu dữ liệu TypeScript chặt (không dùng `any`) tập trung tại `src/types/lesson.ts` (`WordTimestamp`, `Segment`, `LessonData`, `LessonManifestItem`, `SegmentAdjustment`).
- Tách riêng toàn bộ thao tác đọc/ghi `localStorage` vào module độc lập (`src/services/storageService.ts`) để sẵn sàng thay thế bằng Supabase ở V2 mà không cần sửa giao diện.
