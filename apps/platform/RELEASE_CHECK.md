# FG Platform 1.0.0-preview.4 — nghiệm thu trước phát hành

**Cập nhật Free:** Không dùng Cloudflare Cron Trigger (giới hạn 5/account). Sau khi deploy, mở trang hoặc GET /api/health để khởi động Durable Object alarm. Alarm tự đặt lại mỗi 15 phút, đồng bộ Sheets khi có Admin và cấu hình bật, backup mỗi 24 giờ từ lần thành công gần nhất, thử lại lỗi backup sau ít nhất 1 giờ. Kiểm tra kết quả thực tế trong Admin; không xóa Cron Trigger của website khác, không nâng gói. Các hướng dẫn cron cũ bên dưới được thay thế bởi alarm.

**Cấu hình Free mới:** xem mục đầu `OWNER_SETUP.md`. Preview sử dụng Supabase Storage private, không R2, không Stream/tiền thật. Thay mọi mục nghiệm thu R2 bên dưới bằng kiểm thử upload đơn tối đa 16 MiB, kiểm checksum, giới hạn từng bucket 300 MiB, quyền download, backup/restore Supabase thật. Multipart chỉ còn được kiểm thử bằng adapter cũ/local. Không coi kiểm thử mô phỏng là nghiệm thu Supabase hoặc Workers Free thật.

Bản tích hợp chức năng để nghiệm thu bằng tài khoản dịch vụ thực tế, chưa phải website production đã nghiệm thu. Xem [OWNER_SETUP.md](OWNER_SETUP.md) cho các thao tác thuộc chủ tài khoản. Không merge main, không mở tiền thật khi chưa qua các cổng dưới đây.

## A. Mã nguồn và kiểm thử

- Tài khoản, email/reset, Google OAuth, MFA và khôi phục Admin, RBAC, khóa/mở thành viên và thu hồi phiên.
- Điểm danh, nhiệm vụ, chuỗi ngày, cấu hình thưởng, ledger; game/asset store, thư viện, ZIP cách ly, R2 multipart, kiểm duyệt; review, diễn đàn, đội nhóm, game jam, portfolio.
- Arcade (Code Challenge, Memory, Fishing, Mining, Farming), tín dụng vật phẩm tách khỏi điểm thưởng/VNĐ; premium theo điểm hoặc tiền, snapshot quyền.
- Creator Studio, video và phụ đề, doanh thu, yêu cầu chi, hoàn tiền theo trường hợp được hỗ trợ, đối soát.
- Appearance Studio, revision/rollback, tích hợp màu và widget tài khoản ba website cũ, phiên bản footer tự đọc package.
- Worker Durable Object SQLite, cron Sheets và backup AES-GCM/R2, kiểm tra backup và khôi phục ngoại tuyến.
- GitHub Actions: backend, browser, workerd, hồi quy ba app cũ. Xem kết quả của đúng HEAD trên Actions; chỉ đánh dấu đạt khi cả bốn job xanh. Test nhà cung cấp mô phỏng không phải giao dịch thật.

## B. Cấu hình một lần tại tài khoản của chủ dự án

1. Checkout nhánh feature/fg-platform; Node 22.16+. Trong apps/platform chạy npm install, npm test, npm run cf:check.
2. Chạy npm run cf:prepare; mở .cloudflare-config.json tại máy riêng. Domain preview mặc định, ba khóa nội bộ sinh tự động. Không gửi secret qua chat hoặc commit.
3. Resend: API key và miền gửi xác minh. Google Sheets: Sheet ID hiện có, service account Viewer và private key, bật API Sheets; đặt syncAssets=true. Google Login: OAuth web client và redirect URI https://platform-preview.fgassets.id.vn/api/auth/google/callback; bật enableGoogle. Preview luôn tắt tiền thật.
4. Khi muốn nghiệm thu video và file: Stream account/token/customer code, enableStream; scanner HTTPS với token riêng và ClamAV cập nhật. Scanner không có thì không duyệt build. Cần kiểm tra gói và chi phí của nhà cung cấp.
5. Chạy lại npm run cf:prepare. Kiểm tra file sinh ra không được Git theo dõi. Export CLOUDFLARE_ACCOUNT_ID và CLOUDFLARE_API_TOKEN có quyền giới hạn trong terminal; npm run cf:resources chỉ đọc. Tạo bucket còn thiếu bằng FG_RESOURCE_APPROVED=yes npm run cf:resources -- --apply **chỉ khi chủ dự án chấp nhận chi phí**. Chưa deploy.
6. Sau khi chủ dự án chấp thuận môi trường preview: FG_RELEASE_APPROVED=yes npm run cf:release. Không dùng domain production. npm run cf:admin sau deploy theo WORKER_SETUP.md; lưu TOTP/recovery, xác minh login rồi xóa bootstrap secret và cập nhật cấu hình.

## C. Checklist nghiệm thu preview (chưa thực hiện)

- [ ] Health/version HTTPS, Admin MFA/recovery, logout và revoke; xác minh email/reset thật.
- [ ] Google OAuth thật, sai state/nonce, trùng email không bị tự hợp nhất.
- [ ] Sheet Viewer, cron và duyệt asset; không lộ URL tải riêng hoặc dữ liệu gốc.
- [ ] R2 private, upload nhỏ/lớn/retry, SHA-256, scanner ClamAV (file sạch/EICAR), quyền tải, từ chối truy cập trực tiếp; lifecycle hủy multipart.
- [ ] Stream tải video, trạng thái ready/duyệt, phụ đề, signed playback và chi phí.
- [ ] Điểm và quyền sở hữu, mua premium; kiểm thử concurrency, rate limit, accessibility, desktop/mobile.
- [ ] Cron backup, tải snapshot/object vào môi trường cô lập, verify/restore, chính sách retention và khóa ngoại tuyến; diễn tập phục hồi DO thực tế.
- [ ] Kiểm tra miền/zone, DNS, quyền truy cập và giám sát lỗi, chi phí; không dùng dữ liệu thật trong preview.
- [ ] Tài chính: xác minh merchant, kênh thu/chi riêng, KYC và nghĩa vụ pháp lý/thuế, phí nền tảng được duyệt, điều khoản và quyền phân phối. Kiểm thử đối tác và đối soát; không bật cờ tiền thật trước nghiệm thu. Không dùng tiền thật trên preview.

## D. Phát hành sau nghiệm thu

Giữ ba website cũ nguyên trạng cho đến khi Platform production health thành công. Tạo cấu hình/khóa riêng cho production; chỉ chạy cf:release với phê duyệt riêng FG_PRODUCTION_APPROVED=yes và FG_RELEASE_APPROVED=yes. Chỉ bật kênh thu/chi khi điều kiện tài chính đạt. Chạy ecosystem:link dry-run rồi mới --apply với phê duyệt để chuẩn bị diff ứng dụng cũ. Review diff, test và bảo vệ nhánh trước merge. Việc merge main có thể kích hoạt workflow hiện hành. Chưa thực hiện các bước này.

## Giới hạn còn mở

Widget tài khoản trung tâm không cấp quyền truy cập dữ liệu riêng của app cũ; nếu các app cần API riêng phải thiết kế cấp quyền theo audience. Chưa có chia doanh thu theo team, WebGL chạy game upload trên web, KYC tự động, mọi dạng tranh chấp/hoàn tiền một phần hoặc tự động gia hạn Premium. Arcade có tiến trình, kỹ năng và tài nguyên riêng, không đặt cược hoặc đổi tiền. Game Jam xếp hạng danh dự, không tự cấp giải thưởng tài chính; cần chủ dự án duyệt chính sách giải nếu muốn mở rộng. Đây không phải hệ thống tài chính đã được chứng nhận. Chưa đánh giá tải quy mô thật hoặc bảo mật độc lập. Backup logic giới hạn 16 MiB DB và 100 build mới/lượt; cần theo dõi lỗi và mở rộng trước khi chạm ngưỡng. Xem WORKER_SETUP.md cho thao tác chi tiết.

### Preview.5
Cập nhật workspace: kiểm thử route thành viên trên mobile, ledger chỉ Admin, quyền thông báo, nhiệm vụ Arcade mới, bootstrap compact, phân biệt Asset nhập và sản phẩm Creator. Không bật tiền thật, scanner chưa khả dụng, các tích hợp production vẫn phải nghiệm thu riêng. Phiên bản /api/health và footer đọc package.json.
