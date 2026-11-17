# Cấu hình nút Donate Coffee trên FreeGames

Nút **Mời cà phê** đã có trên website, mở hộp thoại QR và thông tin chuyển khoản. Cấu hình được đọc trực tiếp từ tệp này trên GitHub; **không cần sửa JavaScript**.

1. Tải hình QR thực tế lên đúng đường dẫn **`public/donate/qr.png`** (PNG; hoặc JPG/WebP nếu cập nhật tên ảnh trong JSON).
2. Mở **`public/donate/config.json`** trên nhánh `main`, điền `displayName` (tên hiển thị), `bankName` (ngân hàng), `accountHolder` (chủ tài khoản), `accountNumber` (số tài khoản), `message` (lời giới thiệu) và `qrImage` (mặc định `/donate/qr.png`).
3. Đổi `"enabled": false` thành `"enabled": true` rồi commit. Đợi lần triển khai GitHub Actions thành công và mở lại panel.

Chỉ nhập **thông tin bạn thực sự đồng ý công khai cho mọi khách truy cập**: JSON cùng QR được phân phối công khai trên website. Tuyệt đối **không** nhập mật khẩu ngân hàng, mã OTP, mã PIN, API key hay thông tin cá nhân nhạy cảm vào repo này.

Website không tự động xử lý tiền, không xác nhận giao dịch và không gửi thông tin ngân hàng đến dịch vụ bên thứ ba. Khi chưa có cấu hình hoặc QR, hộp thoại hiển thị thông báo đang cập nhật.
