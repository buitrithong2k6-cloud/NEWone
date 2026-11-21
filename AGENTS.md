# PROJECT CONSTITUTION & RULES (AGENTS.md)

## 1. Giao tiếp & Quản trị Ngữ cảnh (Tiết kiệm Token)
- Trả lời thẳng vào vấn đề, không dùng câu chào hỏi hay giải thích dài dòng.
- Chỉ hiển thị đoạn code thay đổi hoặc giải thích ngắn gọn lý do sửa lỗi.
- Luôn đọc SPEC.md và TASKS.md trước khi thực hiện bất kỳ thay đổi nào.

## 2. Kỷ luật Lập trình (Spec-Driven Development)
- Tuyệt đối không tự ý thêm tính năng ngoài SPEC.md. Nếu yêu cầu còn mơ hồ, hãy hỏi lại tối đa 3 câu để làm rõ trước khi viết code.
- Chia nhỏ code thành các component/module độc lập. Sửa tính năng A không được làm hỏng giao diện hay logic của tính năng B.
- Sau mỗi bước hoàn thành, tự động đối chiếu lại code với SPEC.md (Converge) và cập nhật trạng thái [x] vào TASKS.md.

## 3. Kiểm thử & Bảo mật (QA & Security Gate)
- Không bao giờ đặt API Key hoặc thông tin nhạy cảm trực tiếp ở mã nguồn phía giao diện (Client-side); luôn đưa vào biến môi trường / Secrets.
- Trước khi báo hoàn thành một tính năng, phải tự rà soát các trường hợp lỗi (dữ liệu rỗng, nhập sai định dạng, hiển thị tốt trên màn hình iPad).
