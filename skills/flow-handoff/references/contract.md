# Bản bàn giao v1

Đây là định dạng trao đổi một nhiệm vụ giữa các agent. Một bản đứng độc lập, giữ nguyên mã nhiệm vụ khi cập nhật. Ví dụ đi kèm dùng dữ liệu hư cấu. Xóa hết dữ kiện mẫu khi lập bản thật.

- `task` chứa mã, mục tiêu có thể kiểm và trạng thái. Nếu dùng plan, ghép tên plan và mã task để định danh.
- `source` dùng tên agent bất kỳ, tên dự án và nhãn worktree do người dùng nhận biết. Tên dự án và nhãn worktree không chứa dấu hai chấm hay dấu gạch chéo. Không đưa đường dẫn tuyệt đối. Ghi đúng nhánh hoặc `detached`, mã commit đầy đủ và trạng thái tại thời điểm bàn giao. Dùng `unknown` nếu thiếu.
- `decisions` và `constraints` ghi điều đã thống nhất và lý do cần giữ. Quyền thực thi luôn do môi trường nhận quyết định.
- `completed`, `in_progress`, `pending` lần lượt là việc xong, điểm dừng và việc chưa bắt đầu. `files` chỉ ghi tên tệp tương đối trong dự án, dùng dấu gạch xuôi. `attempts` nêu cách đã thử và kết quả.
- `verification` ghi từng phép kiểm và kết quả. Tham chiếu `commit:<hash>` khi đã kiểm đúng phiên bản sạch, `worktree:<nhãn>` khi có sửa cục bộ, `unknown` khi chưa rõ. Tham chiếu worktree dùng cùng quy tắc nhãn, không chứa bản sao mã. Worktree thay đổi hoặc bị xóa thì có thể mất bằng chứng.
- `unknowns` nêu câu hỏi, mâu thuẫn, trở ngại và dữ kiện không kiểm được. `omissions` nêu loại, số lượng nếu biết và lý do lược bỏ. `next` đề xuất một bước có thể kiểm, điều kiện gỡ chặn hoặc xác nhận hoàn tất.
- Mọi trường đều bắt buộc. Dùng mảng rỗng khi không có mục, tối đa 64 mục mỗi mảng, 1024 ký tự mỗi chuỗi. Nếu quá dài, tóm tắt và ghi phần lược bỏ. Không ghép thêm khóa, không lặp khóa.

## Giá trị hợp lệ khi đối chiếu thủ công

| Trường | Giá trị |
|---|---|
| `version` | Số nguyên `1` |
| `task.status` | `in_progress`, `blocked`, `done` |
| `source.state` | `clean`, `dirty`, `unknown` |
| `source.commit` | 40 hoặc 64 chữ số thập lục phân viết thường, hoặc `unknown` |
| `verification[].result` | `passed`, `failed`, `not_run`, `unknown` |

## Kiểm tra

`flow handoff schema` xuất JSON Schema để công cụ khác đọc. `flow handoff example` in mẫu. `flow handoff check` nhận đúng một bản JSON UTF-8 qua stdin, tối đa 65536 byte. Chỉ truyền dữ liệu bằng kênh stdin an toàn, không nội suy vào lệnh shell. Nếu không có CLI hoặc kênh an toàn, đối chiếu mẫu thủ công và báo chưa chạy kiểm tra. Khi sai phiên bản hoặc thiếu trường, yêu cầu sửa trước khi dùng.

CLI kiểm cấu trúc và tìm một số mẫu bí mật. Luôn tự rà thông tin nhạy cảm, tính đúng của bằng chứng và quyền chia sẻ. Chuẩn này không quy định nơi lưu, quyền đọc lịch sử hay cách chạy agent.
