# SPEC.md — English Studio (V1: Shadowing Practice)

## 1. Tổng quan & Phạm vi V1
- **Tên ứng dụng:** English Studio
- **Mục tiêu V1:** Xây dựng hoàn chỉnh màn hình luyện tập Shadowing (Nghe - Nói - Đọc hiểu theo chuẩn CEFR A2–C1) tối ưu cho màn hình ngang iPad (Safari iPadOS).
- **Ngoài phạm vi V1 (Làm ở V2):** Màn hình luyện trắc nghiệm từ vựng (Vocab Practice), đăng nhập tài khoản, đồng bộ Supabase.

## 2. Hệ thống Thiết kế (Flat Matte Dark Mode)
- **Màu sắc:** Nền chính `#0F1115`, thẻ nổi `#181B22`, viền 1px `#262A34`, màu nhấn chính `#6366F1` (Indigo), đúng/xanh `#10B981`, sai/đỏ `#F43F5E`.
- **Bố cục:** 2 cột cố định trên màn hình ngang iPad:
  - **Thanh điều hướng trên cùng:** Logo "English Studio", nhãn trình độ CEFR, nút "+ New Lesson".
  - **Cột trái (35%):** Trình phát Audio kèm thống kê tiến độ (`số câu đã làm / tổng số câu`, `% độ chính xác`) và danh sách các câu cắt nhỏ (`#1`, `#2`...) có chấm trạng thái Xanh/Đỏ.
  - **Cột phải (65%):** Thanh công cụ (bật/tắt IPA, bật/tắt Dịch nghĩa, tốc độ phát `0.5x` – `1.5x`, nút Repeat), Khung câu trọng tâm, và Khung thu âm chấm phát âm phía dưới.

## 3. Tính năng Cốt lõi
1. **Tạo bài học (+ New Lesson):**
   - Chế độ 1: Chọn chủ đề + cấp độ CEFR (A2–C1) để Gemini sinh đoạn hội thoại/bài đọc ngắn (5–10 câu), tự động tách câu, kèm phiên âm IPA từng từ và bản dịch tiếng Việt.
   - Chế độ 2: Người dùng tự dán văn bản tiếng Anh, AI tự động tách câu và tạo IPA + bản dịch.
   - Âm thanh mẫu: Dùng Web Speech API (TTS) chuẩn giọng Anh/Mỹ hỗ trợ chỉnh tốc độ `0.5x` đến `1.5x` và đọc từng câu độc lập.
2. **Chạm từ để tra cứu & AI Caching 2 tầng:**
   - Chạm vào bất kỳ từ nào trong câu trọng tâm để mở Popover: Nghĩa tiếng Việt, từ loại, từ đồng nghĩa, nút "Giải thích trong câu".
   - Tự động hiển thị khung **Medical Etymology (Tiền tố - Gốc từ - Hậu tố)** CHỈ KHI từ đó là thuật ngữ y khoa.
   - **Caching 2 tầng (localStorage):** Tầng 1 lưu theo từ gốc; Tầng 2 lưu theo cặp `Từ + Câu gốc`. Nếu đã hỏi trước đó, hiển thị ngay lập tức không gọi lại Gemini API.
   - Nút "Lưu từ" lưu ngầm thẻ từ vào danh sách `saved_vocab` trong localStorage (dùng cho V2).
3. **Thu âm & AI Huấn luyện phát âm (Gemini Audio):**
   - Thu âm trực tiếp từ micro iPad bằng `MediaRecorder` (tối đa 30 giây, tương thích tốt Safari iPadOS).
   - Gửi file audio + câu gốc lên Gemini (Multimodal) để: (a) chép lại lời người dùng đọc, (b) chấm điểm từng từ và hiển thị dạng thẻ màu (Xanh = đúng, Đỏ = sai/thiếu), (c) mở bảng "Nhờ AI nhận xét phát âm" gồm 5 mục: Đánh giá chung, Điểm tốt, Điểm cần cải thiện, Mẹo luyện tập, Nút thử lại.

## 4. Kiến trúc Dữ liệu
- Tách riêng toàn bộ thao tác đọc/ghi `localStorage` vào một module độc lập (`src/services/storageService.ts`) để sẵn sàng thay thế bằng Supabase ở V2 mà không cần sửa giao diện.
