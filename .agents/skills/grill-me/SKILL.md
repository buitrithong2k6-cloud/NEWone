---
name: grill-me
description: Phỏng vấn sâu, đọc mã nguồn thực tế để soi lỗ hổng logic, chốt kiến trúc phần mềm trước khi xuất SPEC.md hoặc triển khai code.
---

# Grill Me — Phỏng vấn sâu & Chốt kiến trúc

## Quy trình 6 bước

1. **Khóa xuất code sớm & kiểm tra độ rõ:** Không viết code và không xuất `SPEC.md` ngay ở lượt đầu khi ý tưởng còn điểm mù. Tự đọc `SPEC.md`, `AGENTS.md` và mã nguồn liên quan trước; nếu đề bài đã đủ chặt thì chỉ hỏi đúng 1–2 điểm mù kỹ thuật thực sự hoặc chuyển thẳng sang bước 5.
2. **Hỏi cuốn chiếu có giới hạn (3–4 câu/lượt, tối đa 3 đợt):** Chỉ chọn các trục còn thiếu thông tin:
   - **Luồng người dùng (User Flow):** Bấm gì, thấy gì, trạng thái rỗng (empty state) và trạng thái lỗi.
   - **Ràng buộc kỹ thuật & Thiết bị:** Giới hạn trình duyệt (đặc biệt Safari iPadOS/di động), quyền micro/audio, CORS, lưu trữ cục bộ (`localStorage`/IndexedDB) hay đám mây.
   - **Trường hợp biên (Edge Cases):** Dữ liệu sai định dạng, mất mạng, gọi lặp API tốn chi phí, xung đột state/dữ liệu.
   - **Phạm vi MVP:** Tách rạch ròi phần làm ngay ở bản hiện tại và phần đẩy sang bản sau.
3. **Phản biện thẳng thắn sau mỗi lượt:** Trước khi hỏi đợt tiếp theo, chỉ ra ngắn gọn giả định ngầm, mâu thuẫn logic hoặc rủi ro kỹ thuật và đề xuất phương án đơn giản hơn.
4. **Chặn vòng lặp (Loop Guard) & Chốt Glossary:** Sau tối đa 3 đợt hỏi, dừng khai thác thêm; tự chọn phương án mặc định hợp lý nhất cho chi tiết phụ. Thống nhất từ điển thuật ngữ tiếng Anh (**Glossary**) cho các thực thể chính (tên module, đối tượng dữ liệu, màn hình) để tránh lệch ngữ cảnh.
5. **Bản chốt kiến trúc & Định tuyến đầu ra:** Dừng hỏi khi đã rõ hoặc khi người dùng nói "chốt" / "đủ rồi" / "xuất đi". Tóm tắt nhanh: Phạm vi MVP, Glossary, Trường hợp biên, Giả định mặc định đang dùng. Sau đó hỏi xác nhận để: (a) Cập nhật `SPEC.md` & `TASKS.md` với tính năng lớn, hoặc (b) Triển khai trực tiếp trên nhánh `main` theo `AGENTS.md` (kèm cổng kiểm tra `npx tsc --noEmit && npm test && npm run build`, tạo 1 atomic commit và dừng chờ xác nhận trước khi `git push origin main`).
6. **3 ràng buộc kỹ thuật khi thi công:**
   - **Module sâu, giao diện gọn:** Gom logic phức tạp (lưu trữ, gọi API, xử lý âm thanh) vào ít module độc lập với giao diện gọi hàm đơn giản; cấm nhồi tính năng mới vào file `> 800` dòng và tránh tách vụn không cần thiết.
   - **Vòng phản hồi chặt (TypeScript, Build & Bước nhỏ):** Dùng TypeScript nghiêm ngặt, hoàn thành trọn vẹn đúng 1 task nhỏ mỗi lượt, chạy `npx tsc --noEmit && npm test && npm run build` sạch 0 lỗi, đóng gói 1 atomic commit và dừng chờ xác nhận trước khi push `main`.
   - **Cập nhật tài liệu:** Cập nhật trạng thái hiện tại vào `SPEC.md`, danh sách việc đang làm + tối đa 10 task gần nhất vào `TASKS.md`, và lịch sử vào `CHANGELOG.md`.

## Định dạng câu hỏi chuẩn

- Đánh số `1., 2., 3.`, mỗi câu chỉ hỏi đúng 1 ý kỹ thuật duy nhất; kèm 2 phương án đề xuất ngắn gọn ngay bên dưới và luôn gắn nhãn `(Mặc định)` cho phương án tối giản, khả thi nhất để người dùng chốt nhanh (vd: "1A, 2B, 3 mặc định").

## Gotchas

- Chống **Over-engineering (Thiết kế quá đà)**: Ưu tiên giải pháp đơn giản nhất chạy ổn định trên môi trường mục tiêu.
- Chống **Hỏi ghép nhiều ý (Compound questions)**: Không lồng 2–3 vế kỹ thuật vào chung một số thứ tự.
- **Không hỏi lại dữ kiện đã có** trong prompt gốc, `SPEC.md`, `TASKS.md` hoặc code hiện tại.
- **Không hỏi chung chung / không gặng hỏi** khi người dùng nói "tùy bạn" (tự áp dụng `(Mặc định)` và ghi minh bạch vào mục Giả định).
