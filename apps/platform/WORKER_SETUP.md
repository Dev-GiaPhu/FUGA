# FG Platform — chuẩn bị cấu hình Cloudflare (1.0.0-preview.4)

**Trạng thái:** bản tích hợp chức năng, chưa nghiệm thu production. [Hướng dẫn chủ tài khoản](OWNER_SETUP.md). Xem [RELEASE_CHECK.md](RELEASE_CHECK.md). Không chạy deploy hiện tại. FUGA main và 3 website đang hoạt động chưa bị thay đổi. Bản Worker dùng Durable Object SQLite và R2, không cần VPS để chạy nghiệp vụ chính. Riêng ClamAV cần dịch vụ máy quét độc lập có HTTPS. Không giao dịch thật trước nghiệm thu, xác minh nhà cung cấp, quyền phân phối và điều kiện pháp lý.

## 1. Kiểm thử không triển khai

Thư mục `apps/platform` chứa tất cả mã mới. Không phải ghép lại V0.1/V0.2/V0.3. Cần Node 22.16+ và npm.

```sh
cd apps/platform
npm install
npm test
npm run cf:check
```

`npm run cf:check` chỉ bundle dry-run. Không tạo domain, bucket hoặc Worker. Toolchain Platform pin Wrangler 4.170.0 riêng; bản 4.68.0 không hỗ trợ --secrets-file, nên CI kiểm tra flag và runtime trước phát hành. Không thay phiên bản Wrangler của ba website cũ. Không chạy `npm audit fix --force` tùy tiện. Chưa có lockfile xác minh cho Wrangler vì môi trường không phân giải được registry npm.

## 2. Một chỗ điền cấu hình

```sh
npm run cf:prepare
```

Lần đầu lệnh tạo `.cloudflare-config.json` với khóa bootstrap và khóa mã hóa tài chính ngẫu nhiên. Mở file **trên máy của bạn**, điền giá trị. Không gửi qua chat, không commit. File được ignore. Lần chạy thứ hai kiểm tra cấu hình và tách ra `.wrangler-release.json` (cấu hình Worker) và `.cloudflare-secrets.json` (bí mật). Lệnh không deploy. Giữ file bootstrap an toàn; sau khi tạo Admin và thử đăng nhập, đặt `bootstrapPending=false`, xóa giá trị `FG_BOOTSTRAP_KEY` trong file local và xóa secret trên Cloudflare; chạy lại cf:prepare cho lần nâng cấp. Không khởi tạo Admin lần hai. Giữ `FG_FINANCE_KEY` cố định trong kho bí mật an toàn; không tự đổi hoặc làm mất khóa.

| Khóa | Nguồn / cách sử dụng |
|---|---|
| domain | `platform.fgassets.id.vn` đề xuất; thử riêng `platform-preview.fgassets.id.vn` trước khi production. Không dùng domain của Hub/Free Games/IdeaForge. |
| RESEND_API_KEY, FG_MAIL_FROM | Resend → API Keys, xác minh domain gửi, địa chỉ gửi hợp lệ. |
| FG_SHEET_ID | ID của Sheet hiện tại, đoạn nằm giữa `/d/` và `/edit`. |
| FG_SHEETS_SERVICE_EMAIL, FG_SHEETS_PRIVATE_KEY | Google Cloud IAM service account, Google Sheets API bật; chia sẻ Sheet với email service account quyền Viewer. Dán private_key vào file local (JSON string có escape `\n`). |
| syncAssets | Bật sau khi test quyền Google Sheets. Cron Worker 15 phút, đọc dữ liệu chính thức, mục mới chờ kiểm duyệt. |
| FG_SCANNER_URL, FG_SCANNER_TOKEN | URL HTTPS `/scan` và token 64 hex của máy quét độc lập. Thiếu scanner thì build không được duyệt. |
| PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY | payOS dashboard merchant/kênh thanh toán. Chỉ điền khi có tài khoản hợp lệ. |
| feeBps | Phí nền tảng theo basis points (100 = 1%); chưa có tỷ lệ được duyệt. |
| enableRealPayments, commerceApproved | Giữ false cho đến khi đối soát, chính sách hoàn tiền, chi trả, pháp lý, bảo mật và nghiệm thu được xác nhận. |
| enableStream, FG_STREAM_ACCOUNT, FG_STREAM_TOKEN, FG_STREAM_CUSTOMER | Tùy chọn; Cloudflare Stream cần gói dịch vụ và token giới hạn quyền Stream; account ID và customer code lấy từ dashboard. Mặc định tắt; quota mỗi người 5, tổng 100 video, tối đa 10 phút/video. |
| enablePayout, payoutApproved, PAYOS_PAYOUT_CLIENT_ID, PAYOS_PAYOUT_API_KEY, PAYOS_PAYOUT_CHECKSUM_KEY | Tùy chọn; kênh chi payOS riêng đã được xác minh, không dùng chung credential kênh thu. Giữ false trước nghiệm thu tài chính và KYC. |
| FG_FINANCE_KEY | Khóa AES-256-GCM 64 ký tự HEX tự tạo khi cf:prepare lần đầu; nếu nâng từ bản cũ, tạo riêng một lần trước khi lưu dữ liệu tài chính. Backup khóa độc lập an toàn. |

Không cần chia sẻ API token Cloudflare cho ChatGPT. Dùng `npx wrangler login` tại máy cá nhân, hoặc API token giới hạn quyền đúng account/zone. Worker sử dụng Durable Objects và R2: kiểm tra gói, chi phí lưu trữ, giới hạn CPU, request body và chính sách của account trước khi tạo tài nguyên. Scrypt có thể vượt giới hạn CPU của gói Free; cần kiểm thử thực tế và chọn gói phù hợp. Các bí mật TOTP được lưu trong DB phía máy chủ; phải bảo vệ quyền đọc dữ liệu, backup và admin recovery.

## 3. Scanner (chỉ cần khi cho phép phát hành ZIP)

Dịch vụ có mã sẵn ở `scanner/`. Chạy `node scanner/server.mjs` trên máy có ClamAV đã cài, cơ sở nhận diện mới và HTTPS reverse proxy; hoặc build Docker từ `apps/platform`:

```sh
docker build -f scanner/Dockerfile -t fg-scanner .
```

Cấu hình `FG_SCANNER_TOKEN` ngẫu nhiên (64 hex, trùng token trong Worker), reverse proxy HTTPS, chặn truy cập port trực tiếp, cập nhật nhận diện ClamAV tự động định kỳ và kiểm thử file EICAR trước mở upload. Dockerfile hiện chỉ thử cập nhật khi khởi động, không tự đặt lịch freshclam. Dữ liệu được kiểm tra SHA-256 và file tạm xóa sau scan. Chưa build image hoặc quét virus thật trong phiên này. Worker nhận file nhỏ tối đa 16 MiB mỗi request; file lớn qua R2 multipart từng phần 8 MiB, tối đa 100 MiB, phiên 24 giờ. Scanner lưu tạm trên đĩa, kiểm cấu trúc ZIP và SHA-256 trước khi quét; chỉ admin duyệt bản đã quét sạch. Cần thử trên R2 và ClamAV thật. Phiên upload bị gián đoạn có thể mở lại cùng phiên, hoặc hủy; cần cấu hình lifecycle R2 tự hủy multipart bỏ dở và quy trình rà soát object mồ côi. Không giả lập `clean` trong production.

## 4. Các thao tác phát hành sau khi nghiệm thu (chưa được thực hiện)

- Nhánh `feature/fg-platform` đã tồn tại và chứa mã sản phẩm; không đưa file context/memory vào. Không merge `main` trước nghiệm thu vì workflow hiện tại có deploy tự động. Repository Public: không ghi hội thoại vào đó.
- Đăng nhập Wrangler; tạo bucket R2 **private** đúng tên trong `.wrangler-release.json` (môi trường production: `fg-platform-builds-private`; preview: `fg-platform-builds-private-preview`). Chỉ tài khoản đã xác thực tạo tài nguyên có thể phát sinh chi phí. Không bật R2 public access.
- Cấu hình tên miền chưa được sử dụng. Custom Domains do Wrangler cấu hình khi deploy; trước đó kiểm tra DNS và không ghi đè website/worker đang hoạt động. `npm run cf:release` bắt buộc biến `FG_RELEASE_APPROVED=yes`, chạy test, dry-run và mới gọi `wrangler deploy --secrets-file`. Không chạy trong CI tự động. Gói Wrangler phải hỗ trợ `--secrets-file`; nếu không, không bỏ kiểm tra, cập nhật toolchain rồi chạy lại. Dùng preview riêng để nghiệm thu trước.
- Tạo Admin một lần qua HTTPS. Trên Bash/Zsh, nhập email/mật khẩu ở terminal riêng, không để mật khẩu vào lịch sử lệnh:

```sh
read -rp 'Email Admin: ' FG_ADMIN_EMAIL; export FG_ADMIN_EMAIL
read -rsp 'Mật khẩu Admin: ' FG_ADMIN_PASSWORD; echo; export FG_ADMIN_PASSWORD
npm run cf:admin
unset FG_ADMIN_PASSWORD FG_ADMIN_EMAIL
```

Trong Zsh có thể dùng `read 'FG_ADMIN_EMAIL?Email Admin: '` và `read -s 'FG_ADMIN_PASSWORD?Mật khẩu Admin: '`. Script đọc domain và bootstrap key từ file local. Lưu khóa TOTP vào Authenticator (6 chữ số, 30 giây) và 8 mã khôi phục một lần vào kho ngoại tuyến, đăng nhập kiểm thử, bỏ bootstrap secret khỏi Cloudflare và đặt bootstrapPending=false. Không lưu secret/mật khẩu vào GitHub. Nếu mất TOTP, dùng màn hình Khôi phục xác thực Admin với mật khẩu + một mã khôi phục; tạo khóa và mã mới, thu hồi mọi phiên/mã cũ; phải đăng nhập lại bằng TOTP. Đã test local, chưa nghiệm thu trên Worker thật.
- Khi platform đã hoạt động đúng, mới dry-run `npm run ecosystem:link` trên checkout đầy đủ FUGA. `FG_RELEASE_APPROVED=yes npm run ecosystem:link -- --apply` kiểm tra endpoint health trước khi sửa các file Hub/IdeaForge/Free Games ở local. Không commit/deploy tự động; cần kiểm tra giao diện, CSP, footer, cache, trạng thái đăng nhập, links và toàn bộ regression của repo cũ trước merge. Phiên bản platform xuất từ `package.json` trong bootstrap/footer; chưa chuẩn hóa release number của 3 site cũ.

## 5. Các điều kiện nghiệm thu còn mở

- Cloudflare thật: `npm install`, `npm test`, `npm run cf:check`, Worker preview và R2 multipart; test cùng một file lớn bị gián đoạn, đối soát hash, quét ZIP/ClamAV thật, quyền tải và chi phí. Runtime Node adapter test không thay cho workerd. CI đã chạy dry-run và workerd local ở V0.7; vẫn cần preview thật.
- Xác minh email thật, Stream direct upload và SRT/VTT; kiểm chữ ký, signed playback, xóa video và hạn mức chi phí. Widget ba website chỉ hiển thị trạng thái tài khoản FG và dẫn về platform, chưa phải SSO cấp quyền dữ liệu cho các app cũ.
- Đơn hàng và kênh chi: đối soát trên merchant test account, các trạng thái timeout, hoàn tiền một phần/khác ngân hàng, hủy lệnh, khiếu nại, KYC và nghĩa vụ thuế. Hoàn tiền code hiện tại chỉ cho đơn game đủ điều kiện và các đơn `refund_required` hỗ trợ; không hoàn tiền tự động cho mọi tình huống. Chuyển tiền thật chỉ khi operator xác minh người nhận và phê duyệt từng lệnh. Dữ liệu tài chính do server lưu mã hóa; không nhập thông tin ngân hàng thật vào dữ liệu test.
- Backup/restore production: chọn chính sách retention Durable Object SQLite và cơ chế point-in-time recovery, sao lưu R2 độc lập (không dùng bản sao public), giữ khóa mã hóa tài chính riêng; nghiệm thu phục hồi trong namespace/bucket thử nghiệm, đối soát toàn bộ order/ledger/transfer với payOS trước khi mở lại write. Không phục hồi dữ liệu production qua một endpoint web công khai. Chưa thực hiện phục hồi thực tế.
- CI V0.7 đã kiểm tra một số luồng Chromium và mobile; cần mở rộng accessibility, tải/concurrency, bảo mật, review mã và kiểm tra điều khoản sử dụng, quyền phân phối, privacy, pháp lý. Chưa xác minh ba website cũ sau khi link. OAuth Google đã có nhưng chưa nghiệm thu nhà cung cấp thật; SSO cấp quyền API cho từng app, phân chia doanh thu đội, referral và minigame nâng cao không được đánh dấu hoàn thành.
- GitHub: đã commit mã sản phẩm và chạy CI trên `feature/fg-platform`. Không đưa nội dung AI-context/hội thoại lên repo Public và không merge `main`.

Tài liệu tham chiếu: https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ ; https://developers.cloudflare.com/r2/api/workers/workers-api-reference/ ; https://developers.cloudflare.com/stream/ ; https://developers.cloudflare.com/workers/configuration/secrets/ ; https://developers.cloudflare.com/workers/configuration/routing/custom-domains/ ; https://payos.vn/docs/api/ .

## Google OAuth và sao lưu

Google Cloud Console → APIs & Services → Credentials → OAuth client ID loại Web application, Authorized redirect URI chính xác `https://platform.fgassets.id.vn/api/auth/google/callback` (hoặc domain preview tương ứng). Trong file cấu hình local bật enableGoogle, điền FG_GOOGLE_CLIENT_ID và FG_GOOGLE_CLIENT_SECRET. Admin luôn dùng mật khẩu + MFA; tài khoản có sẵn phải xác minh email và nhập mật khẩu để liên kết trong Portfolio. Không tự hợp nhất email trùng. Widget dẫn người dùng về trang cũ sau đăng nhập; không chia sẻ token qua subdomain. Google thật cần nghiệm thu.

Bật enableBackup, giữ FG_BACKUP_KEY sinh ngẫu nhiên (độc lập khóa tài chính), tạo bucket private fg-platform-backups-private (hoặc suffix preview). Cron 17:00 UTC hằng ngày tạo snapshot SQL nhất quán, AES-256-GCM, copy build theo key bất biến và checksum sang kho backup riêng; chỉ công bố snapshot khi mọi build có bản sao. Snapshot giới hạn 16 MiB, tối đa 100 build mới/lượt; không bỏ qua lỗi. Snapshot không chứa session đăng nhập/reset/OAuth, rate limit hoặc upload dang dở. Trạng thái backup hiển thị trong Admin. Bảo vệ quyền R2, đặt lifecycle snapshots phù hợp retention và lưu bản sao độc lập, không xóa object build còn được snapshot tham chiếu. Không dùng bucket public. Key mất thì không đọc được backup; lưu ngoại tuyến.

Phục hồi **ngoại tuyến**: tải file .fgbak và các object từ prefix objects/ bằng quyền R2, đặt tên file object đúng storage_key, dùng đúng commit tạo backup. `npm run backup -- verify file.fgbak`, sau đó `npm run backup -- restore file.fgbak recovery/test-01 ./downloaded-objects` (thư mục đích chưa tồn tại). Kiểm tra hash, khóa ngoại, phục hồi dữ liệu vào DB mới, không ghi đè. Khóa đọc từ FG_BACKUP_KEY hoặc file cấu hình local. Không có web endpoint restore. Khi phục hồi production cần thực hiện trong maintenance có kiểm soát, dùng PITR của Durable Object trong cửa sổ hỗ trợ hoặc quy trình migration có kiểm chứng, thu hồi session, đổi mã MFA/recovery nếu cần, đối soát đơn hàng/chi trả với payOS trước mở ghi. Chưa thực hiện phục hồi DO production. Tài liệu: https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/ và https://developers.cloudflare.com/r2/api/workers/workers-api-reference/.

## Quy trình chuẩn bị tài nguyên một lần

Mặc định file cấu hình mới sử dụng `platform-preview.fgassets.id.vn`, không bật thu/chi tiền thật. Dùng đúng Cloudflare account quản lý fgassets.id.vn. Tạo token giới hạn Workers Scripts (Edit), Workers R2 Storage (Edit), quyền đọc Worker Domains và Zone cần thiết cho Custom Domain; không dùng Global API Key. Đặt token và account ID trong terminal cá nhân, không chép vào Git. Lệnh `npm run cf:resources` đọc thông tin bucket và domain; `FG_RESOURCE_APPROVED=yes npm run cf:resources -- --apply` mới tạo bucket còn thiếu. Lệnh không sửa DNS, không public bucket, không deploy. Nếu bucket đã public hoặc domain thuộc Worker khác, dừng và báo lỗi. Đọc kỹ chi phí R2 trước xác nhận. `cf:r2` hiện là alias kiểm tra tài nguyên, không còn tạo cứng bucket production; `cf:secrets` không được dùng độc lập. Sau khi kiểm thử preview đạt, mới chọn miền production, chuẩn bị lại config và xác nhận FG_PRODUCTION_APPROVED=yes cùng FG_RELEASE_APPROVED=yes khi thực sự phát hành. Tách cấu hình/khóa của preview và production trong hai checkout riêng, không dùng chung DB/bucket. Không đưa token vào .cloudflare-secrets.json (file đó chỉ chứa secrets ứng dụng). Tài liệu Cloudflare: https://developers.cloudflare.com/api/resources/r2/subresources/buckets/ và https://developers.cloudflare.com/api/resources/workers/subresources/domains/.
