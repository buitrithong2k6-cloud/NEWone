# TASKS.md — Lộ trình Thi công Shadowing V1

- [x] **Task 1: Khung giao diện 2 cột & Hệ thống màu**
  - Dựng bố cục 2 cột chuẩn iPad Landscape (Flat Dark Mode) khớp ảnh thiết kế tham khảo, kèm dữ liệu mẫu gồm 5 câu để kiểm tra hiển thị IPA, danh sách câu và nút điều khiển.
- [x] **Task 2: Nạp bài học độc lập (`public/lessons/`), Trình phát HTML5 & Đồng bộ từng từ**
  - Chuẩn hóa TypeScript (`src/types/lesson.ts`), xây dựng `lessonLoader.ts` (manifest + mở cặp file từ máy qua `URL.createObjectURL`), `syncEngine.ts` (2 tầng word-timestamp/fallback + `effectiveStart`/`effectiveEnd`), trình phát HTML5 `<audio>`/`<video>` chạy `requestAnimationFrame` karaoke highlight, tốc độ `0.5x–1.5x`, `Repeat`, `playbackMode`, và tinh chỉnh cục bộ `Start/End ±0.2s` + `Reset` lưu qua `storageService.ts`.
- [ ] **Task 3: Popover tra từ, Bóc tách Y khoa & AI Caching 2 tầng**
  - Làm tính năng chạm từng từ trên câu chính, gọi Gemini trả về nghĩa/ngữ cảnh/thành tố Y khoa và lưu Cache 2 tầng qua `storageService.ts`.
- [ ] **Task 4: Thu âm iPad & Gemini Audio chấm phát âm**
  - Tích hợp nút thu âm `MediaRecorder`, gửi audio lên Gemini chấm điểm từng từ (chip Xanh/Đỏ), cập nhật `% độ chính xác` và hiển thị bảng nhận xét 5 mục.
- [ ] **Task 5: Kiểm thử & Tinh chỉnh trên iPad**
  - Rà soát lỗi dữ liệu rỗng, lỗi từ chối quyền micro, tối ưu vùng chạm cảm ứng trên iPadOS và cập nhật `CHANGELOG.md`.
