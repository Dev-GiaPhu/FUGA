# Tài khoản FG Assets và gói thành viên

## Phạm vi

`accounts.fgassets.id.vn` là trang tài khoản dùng chung cho FG Assets, FreeGames, IdeaForge và thư viện tài nguyên. Worker hiện tại phục vụ FreeGames và thư viện; các website còn lại dẫn về cùng cổng tài khoản. Đăng nhập Google, lịch sử gói và giao dịch dùng chung một hồ sơ trong D1.

Không có ví hoặc đơn vị tiền ảo trong luồng mới. Các bảng ví từ migration thử nghiệm `0002` được giữ nguyên để không xóa dữ liệu có thể đã tồn tại, nhưng không được các API mới sử dụng. Giao dịch gói nằm trong các bảng `platform_subscription_*`.

## Gói mặc định

Giá dưới đây là cấu hình khởi điểm do dự án đề xuất; tất cả gói mặc định tắt cho tới khi người vận hành hoàn tất cấu hình và xác nhận quyền phân phối tài nguyên.

| Thời hạn | Giá khởi điểm | Hạn mức | Tốc độ tối đa | Hạng tài nguyên | Tải đồng thời |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 ngày | 9.000 ₫ | 2 GiB | 3 MiB/s | 1 | 1 |
| 3 ngày | 19.000 ₫ | 5 GiB | 8 MiB/s | 2 | 2 |
| 7 ngày | 39.000 ₫ | 8 GiB | 20 MiB/s | 3 | 3 |
| 1 tháng (30 ngày) | 99.000 ₫ | 16 GiB | 40 MiB/s | 4 | 5 |

Mỗi lượt tải trừ theo số byte Worker gửi về, kể cả tải lại cùng asset. Khi bắt đầu tải, hệ thống tạm giữ dung lượng tối đa đã xác minh của tệp; khi luồng kết thúc bình thường hoặc bị hủy, số byte đã gửi được ghi vào hạn mức. Tệp vượt số đo đã xác minh sẽ bị dừng. Nếu máy chủ bị ngắt đột ngột, hệ thống đối soát theo mốc tiến độ gần nhất đã lưu. Gói mua khi còn gói khác sẽ bắt đầu sau gói hiện tại; không tự gia hạn. Tốc độ giới hạn riêng mỗi luồng tải và số luồng đồng thời theo gói.

Danh mục hiện có 51 mục, tổng dung lượng catalog khoảng 7,36 GiB. Mốc 8 GiB của gói 7 ngày được chọn gần mức tải một lượt thư viện; gói tháng 16 GiB cho hai lượt thư viện theo dung lượng hiện tại. Đây là thông số khởi điểm để chủ website điều chỉnh theo giá vốn, giấy phép và dung lượng thực trước khi mở bán.

## Phân loại asset và quyền phân phối

Danh mục đọc dung lượng từ `public/game-assets/catalog.json`. API không xuất mã tệp Drive. Nhóm mặc định: 2D, giao diện, âm thanh và loại khác ở hạng 1; 3D và hoạt ảnh ở hạng 2; hiệu ứng và công cụ ở hạng 3; mẫu game ở hạng 4. Quản trị viên có thể sửa loại và hạng trong `/quanli`; dung lượng tự cập nhật theo catalog hoặc có thể bật ghi đè thủ công từng mục.

Mỗi asset mới mặc định `unverified`, nên không thể tải bằng gói. Quản trị viên cần ghi căn cứ quyền phân phối của từng asset trước khi chuyển sang `allowed`. Việc gói thành viên mở quyền tải trên FG Assets không thay thế giấy phép của nhà phát hành.

## Ghi nhận thanh toán và quản trị

- Server tạo đơn PayOS từ giá đang bật trong D1 và đặt hạn link trùng hạn đơn; trang quay về không tự xác nhận giao dịch.
- Mã đơn thanh toán được cấp từ bộ đếm D1 đơn điệu, bắt đầu sau các mã từng có trong bảng thanh toán cũ để tránh trùng mã PayOS.
- Mỗi đơn lưu phiên bản điều khoản và thời điểm người mua đồng ý để phục vụ tra soát.
- Webhook được kiểm tra HMAC-SHA256 bằng Checksum Key; mã đơn và số tiền phải khớp trước khi ghi thanh toán và cấp gói.
- Giao dịch đã xác minh được ghi riêng, có khóa duy nhất theo đơn và loại giao dịch. Webhook gửi lại không cấp thêm gói.
- Thống kê theo ngày dùng ngày Việt Nam (UTC+7), có tổng thu, hoàn tiền, số đơn và lượt tải hoàn tất. Tổng lượt tải ở trang quản trị cũng chỉ đếm lượt hoàn tất; dữ liệu đã gửi vẫn cộng cả lượt bị hủy.
- Hoàn tiền phải xử lý thật trên PayOS trước; biểu mẫu quản trị chỉ ghi sổ hoàn tiền toàn phần, lưu mã đối soát và thu hồi gói tương ứng. Hệ thống không tự chuyển tiền.
- Gói, phân loại asset, đơn hàng, ghi nhận hoàn tiền và nhật ký quản trị đều hiển thị tại `https://accounts.fgassets.id.vn/quanli`.
- Mã tải thủ công đã được duyệt vẫn tiếp tục hoạt động song song. Tải theo gói sử dụng vé ngắn hạn dùng một lần, kiểm tra quyền ở D1 và tải tệp qua Worker; trình duyệt không nhận URL Drive.

## Migration và cấu hình triển khai

### Kiểm tra quyền triển khai Cloudflare

Nếu bước migration báo mã `7403` (“account is not valid or is not authorized”), tài khoản Cloudflare trong `CLOUDFLARE_ACCOUNT_ID` có thể không phải nơi chứa database `fg-assets-data`, hoặc token thiếu quyền D1.

1. Mở Cloudflare Dashboard và chọn đúng tài khoản đang chứa Worker `free-games-messenger` cùng database `fg-assets-data`.
2. Vào **Manage account → Settings → Access management → Account API tokens → Create token**. Tạo token giới hạn trong đúng tài khoản và cấp tối thiểu **D1: Edit**, **Workers Scripts: Edit**, **Workers KV Storage: Edit**, và **Queues: Edit**. Nếu cấu hình triển khai phải cập nhật route hoặc custom domain, thêm **Workers Routes: Edit** cho zone `fgassets.id.vn`. Cloudflare chỉ cho token thực hiện các thao tác nằm trong quyền và phạm vi đã chọn ([bảng quyền API token](https://developers.cloudflare.com/fundamentals/api/reference/permissions/), [quyền Workers](https://developers.cloudflare.com/workers/authorization/workers/)).
3. Trong GitHub, mở repository **FUGA → Settings → Secrets and variables → Actions → Repository secrets**. Sửa `CLOUDFLARE_API_TOKEN` thành token mới; kiểm tra `CLOUDFLARE_ACCOUNT_ID` là ID của đúng tài khoản Cloudflare vừa chọn. Không gửi token qua tin nhắn.
4. Sau khi lưu, vào **Actions → Deploy Cloudflare Worker → lần chạy mới nhất bị lỗi → Re-run all jobs**. Khi migration và deploy đều thành công, mở `https://accounts.fgassets.id.vn/` rồi `/quanli` để xác nhận.

### 1. Áp dụng D1 migration

Không cần mở terminal trên máy. Sau khi thay đổi được đưa vào nhánh `main`, GitHub Actions chạy `npx wrangler d1 migrations apply fg-assets-data --remote --force` bằng bí mật Cloudflare đã lưu trong repository, rồi mới triển khai Worker. Mở GitHub → repository FUGA → **Actions** → **Deploy Cloudflare Worker** để xem trạng thái. Nếu migration lỗi, workflow dừng trước bước triển khai. Tùy chọn `--force` tự xác nhận áp dụng migration trong CI.

### 2. Gắn tên miền tài khoản

Trong Cloudflare Dashboard, mở **Workers & Pages → free-games-messenger → Settings → Domains & Routes → Add → Custom Domain**. Thêm `accounts.fgassets.id.vn` vào đúng Worker đang phục vụ FreeGames và thư viện tài nguyên. Cloudflare sẽ kiểm tra zone/DNS rồi gắn tên miền. Sau khi code được triển khai và domain hoạt động, kiểm tra `/` và `/quanli` trả cùng trang tài khoản, đồng thời `/api/platform/plans` trả JSON.

### 3. Thêm bí mật trong Cloudflare

Trong Cloudflare Dashboard, mở **Workers & Pages → free-games-messenger → Settings → Variables and Secrets → Add**. Tạo các secret sau (không điền vào GitHub, `wrangler.jsonc`, HTML hoặc tin nhắn):

| Tên | Lấy ở đâu / dùng cho |
| --- | --- |
| `FG_PLATFORM_SECRET` | Tạo chuỗi ngẫu nhiên dài ít nhất 32 byte; ký trạng thái OAuth và giới hạn thử tải. |
| `FG_PLATFORM_ADMIN_EMAILS` | Gmail quản trị, viết thường; nhiều địa chỉ ngăn bằng dấu phẩy. |
| `GOOGLE_OAUTH_CLIENT_ID` | Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Cùng OAuth client Google ở trên. |
| `PAYOS_CLIENT_ID` | Kênh thanh toán PayOS. |
| `PAYOS_API_KEY` | Kênh thanh toán PayOS. |
| `PAYOS_CHECKSUM_KEY` | Kênh thanh toán PayOS; dùng xác thực webhook. |

Trong Google OAuth client, thêm redirect URI chính xác: `https://accounts.fgassets.id.vn/api/platform/oauth/callback`. Phạm vi đăng nhập chỉ yêu cầu `openid email profile`.

### 4. Đăng ký webhook PayOS

Trong cấu hình kênh PayOS, đặt webhook HTTPS là:

`https://accounts.fgassets.id.vn/api/platform/payment/webhook`

Chạy giao dịch kiểm tra trên kênh thử nghiệm PayOS trước. Chỉ bật gói trong `/quanli` sau khi webhook ghi đúng đơn và đúng số tiền, tài khoản thành viên nhận đúng hạn mức, rồi rà soát quyền của những asset sẽ được bán.

### 5. Bật gói an toàn

1. Đăng nhập bằng Gmail nằm trong `FG_PLATFORM_ADMIN_EMAILS` tại `/quanli`.
2. Mở **Phân loại tài nguyên**, kiểm tra dung lượng, loại và hạng từng mục. Dung lượng tự làm mới từ danh mục khi trang quản trị tải; bỏ chọn **Theo danh mục** để nhập số đo thủ công cho một mục. Phân loại, hạng và trạng thái quyền vẫn giữ theo quyết định quản trị.
3. Chỉ chọn **Được phép** khi đã có căn cứ phân phối; nhập căn cứ và lý do rồi lưu.
4. Mở **Cấu hình gói** để sửa tên, thời hạn theo ngày, mô tả, giá, dung lượng, tốc độ, hạng cao nhất và lượt tải đồng thời. Những giá trị đã ghi trên một đơn không đổi; sửa gói chỉ áp dụng cho đơn tạo sau đó. Bật lần lượt gói cần bán.
5. Kiểm tra thanh toán, lịch sử thành viên, tải xuống, giao dịch và thống kê theo ngày.

API không cho bật gói nếu chưa có ít nhất một asset đã xác minh đúng hạng. Đừng đánh dấu `allowed` chỉ để bỏ qua khóa này.

## Giới hạn cần công bố

Cookie tài khoản chỉ dùng trên `accounts.fgassets.id.vn`; các website khác gọi API tài khoản bằng HTTPS/CORS có danh sách tên miền cho phép. Quyền tải được kiểm tra trước khi gửi tệp. Khi người nhận đã tải một bản về thiết bị, website không thể ngăn họ tự sao chép bản đó.

Sổ giao dịch giữ mã đơn và mã tham chiếu PayOS, không giữ khóa bí mật hay thông tin thẻ. Trước khi mở bán, chủ website cần công bố thông tin liên hệ, chính sách hỗ trợ/hoàn tiền và thời hạn lưu dữ liệu phù hợp với cách vận hành thực tế.
