# Nền tảng tài khoản, ví và quyền tải FG Assets

## Trạng thái

Đây là phần nền dùng chung cho bốn website. Các trang hiện tại vẫn hoạt động theo cách cũ; đăng nhập, nạp PayOS, mua asset bằng đơn vị ảo và minigame chưa được bật. Không có giá, tỷ lệ quy đổi hay gói nạp mặc định trong cơ sở dữ liệu.

Migration `0002_platform_core.sql` đã được thêm vào mã nguồn nhưng chưa áp dụng lên D1. Lần chạy thử cho thấy Cloudflare API token trong GitHub Actions không có quyền truy cập API D1 (mã 7403), nên mình đã bỏ bước migration khỏi deploy tự động để không chặn các website đang hoạt động. Cần cấp quyền D1 cho token rồi mới chạy migration.

## Các website

| Website | Vai trò |
| --- | --- |
| `fgassets.id.vn` | Trang chủ FG Assets |
| `freegames.fgassets.id.vn` | Game, ưu đãi và bài đăng |
| `ideaforge.fgassets.id.vn` | Ý tưởng game và GDD |
| `assets.fgassets.id.vn` | Thư viện game asset |

Dự kiến bổ sung một Worker dùng chung tại `accounts.fgassets.id.vn`. Mỗi website gọi cùng API và dùng cùng một thư viện giao tiếp tài khoản; thông tin đăng nhập, số dư, lịch sử giao dịch và quyền sở hữu không được lưu riêng trong trình duyệt của từng trang.

## Đăng nhập và phiên dùng chung

- Dùng Google OAuth trên Worker tài khoản. Máy chủ xác thực mã trả về và email; chỉ lưu mã định danh Google, email đã xác minh và tên hiển thị cần thiết.
- Tạo cookie phiên ngẫu nhiên, gắn cờ `HttpOnly; Secure; SameSite=Lax` và phạm vi `.fgassets.id.vn`. Chỉ lưu SHA-256 của token trong D1; không đặt session token trong localStorage.
- Chỉ nhận yêu cầu từ bốn origin trong bảng trên. CORS là danh sách cho phép cố định; thao tác ghi kiểm tra Origin và CSRF.
- Mọi trang đọc số dư và quyền sở hữu từ API. Giao diện không được tự cộng xu hoặc tự xác nhận đã mua.

Khi triển khai thực tế, Worker tài khoản sẽ dùng D1 `fg-assets-data` hiện có. Bảng mới đều có tiền tố `platform_` và tách biệt với dữ liệu thư viện hiện tại.

## Nạp PayOS và sổ giao dịch

1. Máy chủ tạo đơn PayOS từ gói nạp đang bật trong bảng cấu hình; số tiền VND và số đơn vị được lưu bằng số nguyên.
2. Trang quay về chỉ hiển thị trạng thái. Nó không cộng số dư.
3. Webhook PayOS phải xác thực chữ ký theo tài liệu hiện hành, đối chiếu mã đơn, số tiền, số đơn vị và trạng thái.
4. Mỗi webhook và khóa idempotency chỉ được xử lý một lần. Chỉ webhook hợp lệ mới được ghi một dòng sổ giao dịch và cộng ví.
5. Khi hoàn tiền hoặc quản trị điều chỉnh, ghi dòng đối ứng mới; không sửa/xóa lịch sử sổ.

Chưa nhập gói nạp hay tỷ lệ VND/xu vì chủ website chưa chốt. API nạp sẽ không mở cho đến khi cấu hình giá được duyệt và thông tin PayOS được cài dưới dạng Cloudflare Worker secrets.

## Mua asset một lần và tải

- Mỗi asset cần một mã sản phẩm ổn định, dùng chung giữa danh mục và API; không dùng tên hiển thị làm khóa.
- Mua dùng một giao dịch D1: kiểm tra giá/số dư/quyền sở hữu, trừ ví, tạo giao dịch mua và cấp quyền. Ràng buộc duy nhất theo người dùng + sản phẩm ngăn bị tính tiền lần hai.
- Người đã mua tải lại không bị trừ thêm. Quyền do quản trị duyệt có thể có hạn; quyền mua bằng xu không hết hạn.
- Worker tải kiểm tra phiên và quyền rồi mới lấy tệp từ kho riêng. Không đưa URL Drive gốc ra phía trình duyệt. Tệp đã gửi đến người dùng vẫn có thể được họ sao chép; kiểm soát truy cập bảo vệ đường dẫn và quyền tải, không thể làm một bản tải xuống trở thành không thể chia sẻ.
- Luồng xin duyệt hiện tại tiếp tục tồn tại cho tới khi luồng tài khoản thay thế đã được triển khai và kiểm tra.

## Minigame và chống gian lận

Máy chủ cấp phiên minigame có hạn, xác minh kết quả và tự tính phần thưởng. Mỗi lần trả thưởng có mã sự kiện/idempotency duy nhất và dòng sổ ví tương ứng. Không tin số xu, điểm hoặc kết quả do JavaScript trong trình duyệt gửi lên. Quy tắc thưởng, giới hạn lượt và thời gian hồi phải nằm ở phía máy chủ.

## Bảo vệ dữ liệu và quản trị

- Phân quyền quản trị ở phía API; ẩn đường dẫn `/quanli` không được xem là biện pháp xác thực.
- Mọi lần duyệt, thu hồi quyền, sửa giá, điều chỉnh ví và xử lý hoàn tiền cần lý do và được ghi vào nhật ký quản trị.
- Thu thập tối thiểu dữ liệu cần cho đăng nhập, giao dịch, hỗ trợ và nghĩa vụ lưu chứng từ. Chính sách lưu/xóa phải thống nhất với điều khoản và quy định áp dụng trước khi đưa thanh toán thật vào hoạt động.
- Không ghi access token, bí mật PayOS, token phiên hoặc nội dung webhook chứa dữ liệu nhạy cảm vào log công khai.

## Các bước triển khai tiếp

1. Tạo Worker tài khoản, thiết lập Google OAuth và cookie phiên dùng chung.
2. Làm giao diện tài khoản dùng chung cho bốn trang; cấp vai trò quản trị qua cấu hình bảo mật.
3. Cấu hình gói xu và giá asset sau khi chốt số tiền; tích hợp PayOS sandbox, webhook idempotent, rồi mới bật giao dịch thật.
4. Kết nối trang asset vào quyền sở hữu và tải qua Worker; giữ luồng duyệt đang dùng cho đến khi thay thế đầy đủ.
5. Sau đó mới mở API minigame và phần thưởng có kiểm tra máy chủ.

Migration `0002_platform_core.sql` chỉ thêm bảng nền. Nó không bật nút thanh toán, không thay giá, không đổi luồng duyệt và không chuyển tệp Drive.
