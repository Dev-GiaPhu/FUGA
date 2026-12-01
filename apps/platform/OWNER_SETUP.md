# FG Platform — các thao tác thuộc chủ tài khoản

**Cập nhật Free:** Không dùng Cloudflare Cron Trigger (giới hạn 5/account). Sau khi deploy, mở trang hoặc GET /api/health để khởi động Durable Object alarm. Alarm tự đặt lại mỗi 15 phút, đồng bộ Sheets khi có Admin và cấu hình bật, backup mỗi 24 giờ từ lần thành công gần nhất, thử lại lỗi backup sau ít nhất 1 giờ. Kiểm tra kết quả thực tế trong Admin; không xóa Cron Trigger của website khác, không nâng gói. Các hướng dẫn cron cũ bên dưới được thay thế bởi alarm.

## Cấu hình Free — thay thế R2 (ưu tiên hơn hướng dẫn cũ bên dưới)

Chỉ dùng Workers Free, Supabase Free, Resend Free và Google APIs miễn phí. Không bật R2, Stream, payOS hoặc nâng gói tự động. Supabase Free có 1 GB storage và giới hạn file tối đa 50 MB; bản này giới hạn build 16 MiB, mỗi bucket 300 MiB, không có multipart production. Tạo project riêng trên Supabase Dashboard, chọn Free và không thêm thẻ. Trong Storage tạo hai bucket private `fg-platform-builds-private-preview` và `fg-platform-backups-private-preview`, mỗi bucket giới hạn chính xác 20 MiB (20971520 bytes), không bật public và không tạo policy public. Project Settings → API Keys → Secret key (sb_secret_...) và Project URL (https://...supabase.co). Trong secrets của `.cloudflare-config.json` thêm `FG_SUPABASE_URL` và `FG_SUPABASE_SECRET_KEY`. Giữ khóa riêng; không ghi vào chat, Git hoặc frontend. Giữ nguyên ba khóa nội bộ cũ. Cấu hình Resend, Sheets và Google Login theo bên dưới. `npm run cf:prepare` xác minh cấu hình; cập nhật `FG_PREVIEW_CONFIG_JSON` trong GitHub Environment. Workflow preview kiểm tra domain và bucket private, không tạo tài nguyên R2. Không chạy `cf:resources -- --apply`. Giữ Workers Free và kiểm tra đăng nhập/MFA/backup thật: giới hạn CPU, dung lượng, request có thể làm dịch vụ tạm dừng; không nâng gói để vượt. Các mô tả R2 cũ ở README/WORKER_SETUP/RELEASE_CHECK và các bước bên dưới chỉ để truy vết, không áp dụng cho bản Free. Scanner vẫn cần máy chủ riêng nếu phát hành ZIP; chưa có scanner thì không duyệt ZIP. Không triển khai trước khi CI HEAD đạt.

Chỉ thực hiện sau khi kiểm tra Actions của HEAD đang dùng. Không yêu cầu gửi token, API key, private key, mật khẩu hay mã khôi phục vào chat/GitHub. Không thay đổi Hub tại fgassets.id.vn hoặc ba website hiện có. Đọc WORKER_SETUP.md và RELEASE_CHECK.md để biết lệnh và điều kiện nghiệm thu đầy đủ.

## 1. Chuẩn bị trên máy riêng

Cài Node.js 22.16 trở lên và Git. Trong terminal:
```sh
git clone --branch feature/fg-platform --single-branch https://github.com/Dev-GiaPhu/FUGA.git
cd FUGA/apps/platform
npm install
npm run cf:prepare
```
Lệnh cuối tạo .cloudflare-config.json đã được gitignore; giữ file riêng. Nếu đã clone, dùng git pull --ff-only trên đúng nhánh, không ghi đè thay đổi chưa lưu. Giữ domain mặc định platform-preview.fgassets.id.vn, không bật thanh toán. Không tự đặt lại ba khóa nội bộ được sinh.

## 2. Cloudflare — xác nhận tài khoản, gói và quyền

Vào https://dash.cloudflare.com/, chọn account quản lý fgassets.id.vn. Kiểm tra quyền sử dụng Workers, Durable Objects và R2, hạn mức CPU và chi phí. Bật R2 nếu chưa có; đọc điều kiện thanh toán trước xác nhận. Lấy Account ID, tạo API token giới hạn đúng account và zone: quyền sửa Workers Scripts, Workers R2 Storage, đọc thông tin account/domain và quyền sửa Workers Routes của zone khi tạo Custom Domain. Không dùng Global API Key. Tên quyền và màn hình có thể thay đổi; đối chiếu https://developers.cloudflare.com/workers/authorization/workers/. Không đưa token vào file secrets ứng dụng.

## 3. Email — Resend

Vào https://resend.com/, đăng nhập account của bạn. Trong Domains, thêm miền gửi riêng (ví dụ mail.fgassets.id.vn); nhập đúng các bản ghi DNS Resend cung cấp vào Cloudflare, không sửa bản ghi web/MX đang dùng. Chờ trạng thái xác minh. Tạo API key gửi email phạm vi miền này. Điền RESEND_API_KEY và FG_MAIL_FROM trong secrets của .cloudflare-config.json; địa chỉ From phải thuộc miền gửi đã xác minh. Kiểm tra hướng dẫn https://resend.com/docs.

## 4. Google Sheets và đăng nhập Google

Tại https://console.cloud.google.com/ tạo/chọn project FG, bật Google Sheets API. IAM & Admin → Service Accounts: tạo service account chỉ dùng đọc Sheet, không cấp Owner/Editor cấp project. Keys → Add key → Create new key → JSON nếu chính sách tổ chức cho phép; lưu file ngoại tuyến. Mở Sheet Asset hiện tại và Share quyền Viewer đúng client_email của tài khoản dịch vụ. Điền FG_SHEET_ID (đoạn giữa /d/ và /edit trong URL của Sheet), FG_SHEETS_SERVICE_EMAIL (client_email), FG_SHEETS_PRIVATE_KEY (private_key, dưới dạng chuỗi JSON; giữ xuống dòng dạng escape \\n); bật syncAssets=true. Không chia sẻ Sheet rộng hơn. Tham chiếu https://developers.google.com/workspace/guides/create-credentials.

Nếu bật đăng nhập Google: cấu hình consent screen, chọn đối tượng người dùng và test users theo chế độ thử nghiệm. Tạo OAuth client loại Web application, thêm redirect URI chính xác https://platform-preview.fgassets.id.vn/api/auth/google/callback. Điền FG_GOOGLE_CLIENT_ID và FG_GOOGLE_CLIENT_SECRET; enableGoogle=true. Không sử dụng khóa service account làm OAuth secret. Khi chuyển production, tạo/đăng ký redirect URI production riêng.

## 5. Các dịch vụ tùy tính năng

- Quét ZIP: cần một máy chủ chạy ClamAV ổn định, HTTPS và token 64 hex riêng. Dùng scanner/Dockerfile theo WORKER_SETUP.md; cập nhật chữ ký định kỳ, chạy thử sạch/EICAR và giữ port máy quét không công khai. Điền FG_SCANNER_URL (HTTPS /scan), FG_SCANNER_TOKEN. Chưa có máy quét thì không mở phát hành ZIP.
- Video tải lên: trong Cloudflare Stream, xác nhận chi phí, tạo token giới hạn quyền Stream, lấy account ID và customer code. Điền FG_STREAM_ACCOUNT, FG_STREAM_TOKEN, FG_STREAM_CUSTOMER; enableStream=true và chọn quota thích hợp. Video YouTube nhúng không cần Stream.
- payOS: https://my.payos.vn/ — xác minh merchant và tài khoản ngân hàng theo yêu cầu nhà cung cấp, tạo kênh thu và lấy Client ID/API Key/Checksum Key. Nếu cần chi trả, xác minh kênh chi riêng, không dùng chung khóa thu. Tham chiếu https://payos.vn/docs/api/. Chỉ sau khi có điều khoản, quyền phân phối, KYC, chính sách hoàn tiền và mức phí đã được duyệt mới cấu hình enableRealPayments/commerceApproved; production mới đăng ký webhook https://platform.fgassets.id.vn/api/payment/webhook và nghiệm thu thu/chi. Preview không bật tiền thật.

## 6. Kiểm tra cấu hình, không triển khai

Sau khi điền, chạy npm run cf:prepare lần nữa. Dùng terminal riêng để đặt CLOUDFLARE_ACCOUNT_ID và CLOUDFLARE_API_TOKEN; tránh lưu vào lịch sử lệnh. Kiểm tra npm run cf:resources (GET-only). Chỉ khi chấp nhận chi phí mới dùng FG_RESOURCE_APPROVED=yes npm run cf:resources -- --apply như WORKER_SETUP.md. Không tạo lại tài nguyên hiện có; không bật public access.

## 7. Nghiệm thu và phát hành

Lệnh cf:release chỉ được chạy với phê duyệt riêng và sau CI. Mặc định chỉ miền preview; main và website hiện có không bị thay đổi. Tạo Admin với cf:admin, lưu TOTP và recovery ngoại tuyến, xác nhận đăng nhập rồi xóa bootstrap key theo WORKER_SETUP.md. Nghiệm thu thật từng mục RELEASE_CHECK.md (bao gồm khôi phục backup, quét file, ký nhận email/OAuth và kiểm thử thiết bị). Không đánh dấu hoàn thành chỉ vì test mô phỏng thành công. Production và tích hợp Hub là bước riêng sau nghiệm thu. Không dùng chung secrets hoặc bucket preview/production.


## Phương án máy macOS cũ: phát hành preview qua GitHub Actions

Máy macOS Big Sur 11 không chạy được Wrangler/esbuild hiện hành. Không hạ phiên bản công cụ; Node.js vẫn dùng được để tạo cấu hình và Admin. Giữ checkout chứa `.cloudflare-config.json` đã tạo; không clone lồng thêm. Có thể bỏ qua npm install và cf:check trên máy cũ, vẫn chạy npm test và npm run cf:prepare. Thực hiện bước Resend, Sheets, OAuth và Cloudflare ở trên như bình thường.

1. Sau khi điền JSON, chạy `npm run cf:prepare` để kiểm tra. Giữ bản cấu hình gốc ở máy riêng. Dùng `pbcopy < .cloudflare-config.json` trên Mac để sao chép cấu hình vào GitHub Secrets, không dán vào chat, file repo, issue, log hoặc commit.
2. GitHub repository Settings → Environments → New environment, tên chính xác `fg-platform-preview`. Chỉ cho phép tag `fg-platform-preview-*` tại Deployment branches and tags (Selected branches and tags → Tag). Bật required reviewer nếu có người có thể phê duyệt. Trong Environment secrets, thêm 3 secret: `FG_PREVIEW_CONFIG_JSON` (JSON vừa copy), `FG_PREVIEW_CLOUDFLARE_ACCOUNT_ID` (Account ID), `FG_PREVIEW_CLOUDFLARE_API_TOKEN` (token riêng với quyền giới hạn ở bước 2). Không thay đổi secrets của các site hiện có.
3. Từ checkout đang chứa config, chạy `git pull --ff-only origin feature/fg-platform` và kiểm tra Actions của HEAD: bốn job browser, legacy, test, worker đều phải xanh.
4. Khi đã xác nhận Workers Free và Supabase Free và muốn triển khai preview, tạo và push tag duy nhất từ HEAD (không merge main):
   ```sh
   tag="fg-platform-preview-$(date -u +%Y%m%d-%H%M%S)"
   git tag "$tag"
   git push origin "$tag"
   ```
   Tag là thao tác phê duyệt phát hành; workflow không tự chạy khi push commit thông thường. Dùng GitHub Actions theo dõi job verify và preview. Workflow xác minh tag trỏ đúng HEAD đã qua bốn job CI, chạy trên Ubuntu, kiểm tra cấu hình, kiểm tra kho Supabase private, chạy cf:release. Chỉ domain platform-preview.fgassets.id.vn; tiền thật bị chặn. Nếu job lỗi, khắc phục nguyên nhân và chỉ tạo tag mới sau kiểm tra, không ép sửa tag cũ. Không mở production.
5. Khi domain preview hoạt động, tạo Admin ở terminal riêng bằng cf:admin như WORKER_SETUP.md. Không chạy Admin trong Actions vì log có thể công khai. Sau khi đăng nhập thành công, xóa FG_BOOTSTRAP_KEY khỏi Worker preview trên Cloudflare, đặt bootstrapPending=false và xóa giá trị khóa trong file cấu hình local, chạy cf:prepare và cập nhật secret FG_PREVIEW_CONFIG_JSON. Giữ nguyên FG_FINANCE_KEY/FG_BACKUP_KEY.
6. Nghiệm thu theo RELEASE_CHECK.md; quy trình này không thay thế kiểm thử dịch vụ thật. Không gửi bí mật qua chat.

## Quyết định thuộc chủ dự án

Chọn gói dịch vụ phù hợp, chấp thuận chi phí, xác minh quyền phân phối từng tài sản, xác định mức phí/điều khoản/thuế và chính sách giải thưởng Game Jam. Không cần tự viết mã. Các công cụ cấu hình hiện có kiểm tra và chặn các thao tác có khả năng ghi đè tài nguyên hoặc bật tiền thật sai môi trường.
