---
name: scoped-debugger
description: Chẩn đoán nguyên nhân gốc rễ (Root Cause Analysis), sửa lỗi khóa phạm vi (Scope Lock) và kiểm thử trường hợp biên (Edge-Case Checklist) trên mã nguồn thật.
---

# Scoped Debugger — Chẩn đoán gốc rễ & Sửa lỗi khóa phạm vi

## Bước 1: Chẩn đoán Nguyên nhân Gốc rễ (Root Cause Analysis)

- **Triệu chứng & Vị trí:** Lỗi xảy ra ở component/hàm nào (tên file + dòng) và tại thời điểm tương tác nào (render lần đầu, bấm nút, hay đọc dữ liệu rỗng).
- **Nguyên nhân kỹ thuật:** Lý do cốt lõi (truy cập thuộc tính của `undefined`, vòng lặp vô hạn `useEffect`, lỗi parse `localStorage`, xung đột CSS/z-index, timeout API...).
- **Tác động dây chuyền:** Các phần liên quan cần kiểm tra để không phát sinh lỗi mới sau khi vá.

## Bước 2: Sửa lỗi Khóa Phạm Vi (Scope Lock)

- **Khóa phạm vi (Scope Lock):** Nêu rõ danh sách tối thiểu file/component/hàm được phép chỉnh sửa; giữ nguyên 100% bố cục, màu sắc, design tokens và các tính năng đang chạy tốt.
- **Vá lỗi cụ thể:** Làm việc trên nhánh `main` (`git pull --rebase origin main`), thêm kiểm tra an toàn chính xác (optional chaining `?.`, fallback, cleanup function...), chạy `npx tsc --noEmit && npm test && npm run build` đạt 0 lỗi, đóng gói 1 atomic commit và dừng chờ xác nhận trước khi `git push origin main`.
- **Tiêu chí nghiệm thu:** Liệt kê 2–3 thao tác cụ thể để người dùng tự bấm kiểm tra sau khi triển khai.

## Bước 3: Rà soát Trường hợp Biên (Edge-Case Checklist — 5 kịch bản)

1. **Dữ liệu rỗng hoặc `null`:** Xóa sạch bản ghi hoặc `localStorage` trống trơn.
2. **Thao tác lặp nhanh (Double-Submit):** Bấm liên tiếp 2–3 lần vào nút Lưu/Gửi có tạo bản ghi trùng lặp không.
3. **Đầu vào cực đoan:** Chuỗi rất dài, ký tự đặc biệt, số âm, hoặc bỏ trống trường không bắt buộc.
4. **Hủy ngang thao tác:** Đóng modal giữa chừng hoặc chuyển trang khi đang nhập dở có lưu nhầm dữ liệu rác không.
5. **Tải lại trang (Hard Reload):** Nhấn F5 ngay sau thao tác có giữ đúng trạng thái mới nhất không.

## Gotchas

- Tuyệt đối không "tối ưu lại toàn bộ code" khi đang sửa lỗi (dễ đổi tên biến hoặc làm hỏng chi tiết UI nhỏ).
- Nếu lỗi do dữ liệu cũ trong trình duyệt bị lệch cấu trúc sau khi nâng cấp code, luôn nhắc người dùng xóa `localStorage` hoặc thêm cơ chế tự reset dữ liệu lỗi.
