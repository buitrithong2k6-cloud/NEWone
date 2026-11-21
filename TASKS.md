# TASKS.md — Lộ trình Thi công Shadowing V1

- [ ] **Task 1: Khung giao diện 2 cột & Hệ thống màu**
  - Dựng bố cục 2 cột chuẩn iPad Landscape (Flat Dark Mode) khớp ảnh thiết kế tham khảo, kèm dữ liệu mẫu (mock data) gồm 5 câu để kiểm tra hiển thị IPA, danh sách câu và nút điều khiển.
- [ ] **Task 2: Trình phát Audio (TTS) & Tạo bài học mới**
  - Tích hợp đọc từng câu bằng Web Speech API (chỉnh tốc độ 0.5x–1.5x, Repeat) và Modal "+ New Lesson" gọi Gemini tạo bài theo CEFR hoặc tự dán văn bản.
- [ ] **Task 3: Popover tra từ, Bóc tách Y khoa & AI Caching 2 tầng**
  - Làm tính năng chạm từng từ trên câu chính, gọi Gemini trả về nghĩa/ngữ cảnh/thành tố Y khoa và lưu Cache 2 tầng qua `storageService.ts`.
- [ ] **Task 4: Thu âm iPad & Gemini Audio chấm phát âm**
  - Tích hợp nút thu âm `MediaRecorder`, gửi audio lên Gemini chấm điểm từng từ (chip Xanh/Đỏ), cập nhật `% độ chính xác` và hiển thị bảng nhận xét 5 mục.
- [ ] **Task 5: Kiểm thử & Tinh chỉnh trên iPad**
  - Rà soát lỗi dữ liệu rỗng, lỗi từ chối quyền micro, tối ưu vùng chạm cảm ứng trên iPadOS và cập nhật `CHANGELOG.md`.
