---
name: wrap-up
description: Chốt phiên làm việc: rà soát git diff, đồng bộ SPEC.md, TASKS.md, CHANGELOG.md, chạy kiểm tra chốt chặn và dừng chờ xác nhận trước khi push main.
---

# Wrap-Up — Chốt Phiên Làm Việc & Cổng Kiểm Tra `main`

## Quy trình bắt buộc (4 bước)

1. **Rà soát thay đổi Git:**
   - Chạy `git status` và `git diff --stat` để kiểm tra toàn bộ tệp đã tạo, sửa hoặc xóa trên nhánh `main`.
   - Đảm bảo không còn tệp rác, log tạm hoặc bí mật/API Key bị lộ trong working tree.

2. **Đồng bộ Tài liệu Ba Tầng (`SPEC.md`, `TASKS.md`, `CHANGELOG.md`):**
   - `SPEC.md`: Chỉ cập nhật để phản ánh đúng trạng thái kiến trúc hiện tại (ghi đè mô tả cũ đã lỗi thời).
   - `TASKS.md`: Chỉ giữ các việc đang làm + tối đa **10 task hoàn thành gần nhất**; đẩy lịch sử hoàn thành cũ hơn sang `CHANGELOG.md`.
   - `CHANGELOG.md`: Ghi nhận tóm tắt tính năng mới, bản vá lỗi hoặc thay đổi cấu trúc theo mốc ngày.

3. **Chạy Chốt chặn Kiểm tra (Quality Gate):**
   - Bắt buộc chạy `npx tsc --noEmit && npm run build`.
   - Kiểm tra `package.json`: nếu có script `"test"` thì chạy thêm `npm test`.
   - **Quy tắc dừng cứng:** Nếu bất kỳ lệnh kiểm tra nào báo lỗi, dừng ngay lập tức để sửa dứt điểm (tuyệt đối không commit khi còn lỗi).

4. **Đóng gói Atomic Commit & Chốt chặn Push:**
   - Đóng gói toàn bộ thay đổi của tính năng/bản vá thành đúng **1 atomic commit** theo chuẩn Conventional Commits (`feat(...)`, `fix(...)`, `refactor(...)`, `chore(...)`) để dễ dàng `git revert` khi cần.
   - Xuất bảng tóm tắt ngắn gọn gồm:
     - **Tệp đã sửa / tạo mới**
     - **Hash & Message của commit trên `main`**
     - **Việc tồn đọng (nếu có)**
   - **DỪNG HỎI XÁC NHẬN:** Tuyệt đối không tự chạy `git push origin main` ngay; chờ người dùng xác nhận rõ ràng (ví dụ: `"push"`) rồi mới đẩy lên GitHub.
