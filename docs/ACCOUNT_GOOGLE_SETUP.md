# Thiết lập đăng nhập và mở bán gói FG Assets

Hướng dẫn này dùng cho Worker `free-games-messenger` đang chạy mã trong repository `Dev-GiaPhu/FUGA`. Không đưa Client Secret, API key hoặc giá trị secret vào GitHub hay tin nhắn.

## 1. Tạo OAuth client Google

1. Mở [Google Cloud Console – Credentials](https://console.cloud.google.com/apis/credentials) bằng tài khoản sở hữu cấu hình FG Assets.
2. Chọn dự án Google Cloud dùng cho FG Assets. Nếu chưa có, tạo dự án mới trước.
3. Mở **Google Auth Platform**. Hoàn tất mục **Branding** với tên ứng dụng và email hỗ trợ; thêm miền được ủy quyền `fgassets.id.vn`.
4. Trong **Audience**, để **Testing** khi chỉ thử với tài khoản quản trị và thêm Gmail quản trị vào danh sách **Test users**. Khi sẵn sàng cho người dùng thật, chuyển trạng thái xuất bản sang **Production**; làm theo yêu cầu xác minh mà Google hiển thị.
5. Mở **Clients** → **Create client** → chọn **Web application**.
6. Đặt tên dễ nhận biết, ví dụ `FG Assets Accounts`.
7. Thêm **Authorized JavaScript origin**:
   `https://accounts.fgassets.id.vn`
8. Thêm **Authorized redirect URI** chính xác:
   `https://accounts.fgassets.id.vn/api/platform/oauth/callback`
9. Tạo client. Sao chép **Client ID** và **Client Secret**; giữ chúng riêng tư.

## 2. Lưu OAuth client trong Cloudflare

1. Mở [Cloudflare Workers & Pages](https://dash.cloudflare.com/) và chọn đúng tài khoản.
2. Chọn **Workers & Pages** → **free-games-messenger** → **Settings**.
3. Trong **Runtime variables and secrets**, chọn môi trường **Production**.
4. Chọn **Add variable** và thêm:
   - Name: `GOOGLE_OAUTH_CLIENT_ID`
   - Type: **Text**
   - Value: Client ID vừa tạo
5. Chọn **Add variable** lần nữa và thêm:
   - Name: `GOOGLE_OAUTH_CLIENT_SECRET`
   - Type: **Secret**
   - Value: Client Secret vừa tạo
6. Lưu thay đổi. Nếu Cloudflare hiện nút **Deploy**, bấm nút đó và chờ trạng thái **Ready**.

Không tạo thêm Worker mới. Các biến `FG_PLATFORM_ADMIN_EMAILS`, `FG_PLATFORM_SECRET`, database `FG_ASSET_DB` và thông tin PayOS hiện đã được cấu hình trong Worker này; không xóa chúng.

## 3. Xác nhận đăng nhập quản trị

1. Mở [https://accounts.fgassets.id.vn/quanli](https://accounts.fgassets.id.vn/quanli).
2. Bấm **Tiếp tục với Google** và đăng nhập bằng Gmail đã có trong danh sách quản trị.
3. Nếu ứng dụng Google đang ở trạng thái **Testing**, tài khoản đăng nhập phải có trong **Test users**. Người dùng khác sẽ không đăng nhập được cho tới khi ứng dụng chuyển sang **Production**.
4. Nếu vẫn hiện lỗi cấu hình, kiểm tra hai tên biến ở mục 2 có đúng từng ký tự và nằm trong môi trường **Production**.

## 4. Cấu hình gói và tài nguyên

1. Trong trang quản trị, mở phần **Gói thành viên**.
2. Với từng gói 1, 3, 7 và 30 ngày, chỉnh giá, dung lượng tải, tốc độ, bậc tài nguyên và số lượt tải đồng thời; bấm **Lưu**.
3. Đánh dấu **Mở bán** chỉ sau khi các giá trị đã được kiểm tra. Mã hiện giới hạn giá từ 1.000 đến 100.000.000 VND; dung lượng từ 1 byte đến 1 TiB; tốc độ từ 128 KiB/s đến 512 MiB/s; bậc từ 1 đến 4; số tải đồng thời từ 1 đến 8.
4. Mở **Phân loại tài nguyên** và chỉ đổi trạng thái phân phối sang **Được phép** khi giấy phép của chủ sở hữu hoặc văn bản cho phép xác nhận được việc cung cấp tệp qua FG Assets. Tài nguyên chưa xác nhận quyền sẽ không được bán kèm gói.
5. Gói chỉ mở bán được khi có ít nhất một tài nguyên **Được phép** nằm trong bậc của gói.

Tải lại tệp cũng trừ dung lượng gói; mỗi lần tải mới đều được tính. Thông tin giao dịch, tải và thay đổi quản trị được lưu trong phần quản trị.
