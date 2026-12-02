# FG Platform — 1.0.0-rc.1

Ứng dụng bổ sung trong `apps/platform/` của FUGA, không sửa các ứng dụng Free Games, IdeaForge và Hub. Node.js 22.13+ (kiểm tra bằng 22.16), SQLite tích hợp. Không cần npm dependencies. **Ứng viên phát hành; chưa nghiệm thu production.** Xem [RELEASE_CHECK.md](RELEASE_CHECK.md) để biết điều kiện nghiệm thu và các phần còn mở. Node/SQLite vẫn là runtime local; Worker có adapter Durable Objects và R2 riêng. Xem `WORKER_SETUP.md` cho cấu hình tập trung và cổng phát hành.

## Chạy thử local

```sh
cd apps/platform
npm test
npm start
```

Mở `http://127.0.0.1:8788/`. Tạo tài khoản qua giao diện. Dữ liệu nằm trong `platform.sqlite`, build ở `private-builds/`; cả hai không đưa vào Git. Dừng server bằng Ctrl+C. Để tạo Admin khi server đã dừng:

```sh
export FG_ADMIN_EMAIL='your-admin@example.com'
read -rs FG_ADMIN_PASSWORD; export FG_ADMIN_PASSWORD
node --experimental-sqlite server.mjs create-admin
unset FG_ADMIN_PASSWORD FG_ADMIN_EMAIL
npm start
```

Không gửi mật khẩu, mã OTP hoặc API key qua chat. Không sử dụng dữ liệu người dùng thật trong bản thử nghiệm.

## Những luồng có mã nguồn (mô tả nền V0.1–V0.4; xem V0.5 ở cuối để biết phần đã thay thế)

- Tài khoản, session, RBAC admin, chống request khác origin, rate limit local; xác minh email và reset mật khẩu bằng token một lần, hết hạn 30 phút, reset thu hồi session. Email thật cần `RESEND_API_KEY`, `FG_MAIL_FROM` của miền gửi đã xác minh. Test adapter cục bộ không gửi thư thật.
- Điểm danh +10 theo ngày Việt Nam, nhiệm vụ +5, sổ cái, đổi điểm, quyền sở hữu, review. Điểm miễn phí tách tiền thật và tín dụng Arcade.
- Game Store, Asset Store, tìm kiếm, Creator Studio, video YouTube/caption văn bản, quyền phân phối, duyệt sản phẩm. Không bán lại file của bên thứ ba nếu không có quyền. Link ngoài không phải DRM.
- Upload ZIP vào thư mục cách ly ngoài public; SHA-256, giới hạn 100 MiB, tối đa 5.000 mục, 500 MiB dung lượng khai báo giải nén, tỷ lệ nén tối đa 200, không ZIP64/mã hóa, không đường dẫn tương đối nguy hiểm hoặc symlink. Không giải nén/chạy game. Các kiểm tra metadata không thay cho máy quét độc lập. Quét bằng `clamscan` (cần cài và cập nhật cơ sở nhận diện trên máy chủ). Khi thiếu máy quét, file ở quarantine; sau scan sạch còn cần admin duyệt. File chỉ được tải qua API có session và quyền sở hữu; không có public URL. Ở V0.1–V0.3 chưa có upload nối tiếp, streaming video, R2 hoặc chơi WebGL bản upload. Xem nâng cấp V0.4–V0.5 bên dưới.
- Cửa hàng có giá VNĐ riêng, order, kiểm tra giá server, đối soát payOS GET, HMAC webhook, giao dịch nguyên tử cấp quyền, đơn trùng quyền đưa vào `refund_required`. Không có API giả lập thanh toán trong ứng dụng. Test chỉ tiêm adapter trong tiến trình test. Tín dụng Arcade mua vật phẩm trang trí cố định, không đổi tiền hoặc tài sản; không đặt cược. Giá gói 100 tín dụng/10.000 VNĐ, phí và giữ doanh thu 14 ngày chỉ là thông số dự kiến.
- Creator revenue ledger, thời gian giữ, kiểm tra số dư, yêu cầu chi trả và duyệt/từ chối trong test. Tại V0.3 chi trả thực tế luôn khóa; V0.5 thêm adapter và quy trình nhưng chưa nghiệm thu giao dịch thật/KYC/thuế. Không kích hoạt khi chưa có quy trình tài chính được phê duyệt.
- Diễn đàn, chuyên mục, bài viết, bình luận, báo cáo, admin ẩn bài, Portfolio công khai tùy chọn, Premium 30 điểm/7 ngày. Code Challenge, Memory Cards (phiên server và leaderboard), Game Jam (tạo sự kiện và gửi game đã phát hành).
- Appearance Studio: cấu hình sáng/tối, preview, kiểm tương phản, revision, publish và rollback trong ứng dụng; đồng bộ tùy chọn sáng/tối không nhạy cảm với cookie hệ sinh thái trên HTTPS; chưa đồng bộ bảng màu admin vào các site cũ. Footer đọc package version từ nguồn duy nhất.
- Đồng bộ Sheet: nhập chỉ tên, loại, liên kết nguồn Unity/Fab/Unreal chính thức; bỏ link tải và người đóng góp, dedupe theo URL; thêm mục pending. `FG_SHEET_ID` + `FG_SHEETS_SERVICE_EMAIL` + `FG_SHEETS_PRIVATE_KEY` (service account read-only, chia sẻ Viewer đúng Sheet); hoặc token ngắn hạn `FG_SHEETS_ACCESS_TOKEN`. `FG_SYNC_MINUTES=15` bật định kỳ (tối thiểu 5, 0 tắt). Không chỉnh/xóa dữ liệu gốc hoặc tự công khai hàng mới. OAuth/Sheets thật chưa kiểm tra. Không commit khóa dịch vụ.

## Cổng phát hành bắt buộc

Không bật tiền thật chỉ để thử: `FG_ENABLE_REAL_PAYMENTS` và `FG_COMMERCE_APPROVED` mặc định tắt. Adapter payOS cần `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `FG_ORIGIN` HTTPS, `FG_FEE_BPS` số nguyên 0–10000 đã duyệt; tài khoản người mua phải xác minh email. Endpoint `/api/payment/webhook` chỉ xử lý khi xác thực chữ ký và đối soát bằng API nhà cung cấp. Không công nhận redirect là giao dịch thành công. Trước khi bật phải hoàn thành điều kiện pháp lý, tài khoản merchant, kiểm thử đối tác, hoàn tiền/reconciliation, quản trị gian lận, xác minh admin MFA, bảo vệ nhánh và môi trường production. Tài liệu API: https://payos.vn/docs/api/ và https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/.

## Danh sách thiếu tại V0.3 (để truy vết, đã cập nhật một phần ở V0.4 bên dưới)

SSO/OAuth, MFA, vai trò chi tiết, email production; adapter database/worker production và backup/restore; object storage và máy quét cách ly có bằng chứng; quản lý đội nhóm nâng cao (vai trò, quyền dự án và phân chia doanh thu), phiên bản sản phẩm nâng cao, ảnh/video hosting, SRT/VTT; EXP/referral; đồ họa và trải nghiệm minigame nâng cao; gói Premium trả tiền; tự động hoàn tiền và chi trả; đồng bộ màu toàn hệ sinh thái; CI/CD phát hành riêng, kiểm thử E2E/UI, tải và bảo mật; triển khai Cloudflare. Không tạo DNS, secrets hoặc deploy tự động. Chỉ sử dụng bản phát triển để kiểm thử chức năng.

## Kiểm thử

`npm test`: V0.3 có 28 test case; bản V0.4 có 37 test case đạt tại thời điểm đóng gói; V0.5 có 47 test case đạt, kiểm tra cú pháp tất cả JS. Các adapter email/thanh toán/máy quét trong test là dữ liệu thử nghiệm. Chromium không thể truy cập localhost vì `ERR_BLOCKED_BY_ADMINISTRATOR`, do đó UI chưa nghiệm thu. Xem báo cáo riêng ở root gói bàn giao.

## Bổ sung V0.3

- Chuỗi điểm danh hiện tại, kỷ lục và tổng ngày tính từ ledger theo ngày Việt Nam. Không thay đổi số điểm thưởng V0.2.
- Wishlist và bookmark riêng tư, chỉ lưu sản phẩm/bài viết công khai. Thao tác lưu/bỏ lưu idempotent.
- Đội nhóm: tạo đội, yêu cầu tham gia, chủ đội duyệt/từ chối, thành viên rời đội. Danh sách yêu cầu chỉ chủ đội đọc được, danh sách thành viên chỉ người trong đội đọc được. Giới hạn thử nghiệm 10 đội sở hữu và 100 người/yêu cầu trên mỗi đội. Chưa có chuyển quyền chủ đội hay phân chia doanh thu.
- Fishing, Mining, Farming dạng thao tác theo thời gian server; không phát điểm mua hàng, tiền hoặc quyền lợi có giá trị. Bản chơi cơ bản, chưa có đồ họa trò chơi nâng cao.
- Workflow `.github/workflows/platform-check.yml` chạy syntax check và npm test riêng, không dùng secret và không deploy. Chưa chạy trên GitHub.
- Chưa có kiểm thử giao diện trình duyệt hoặc kiểm thử dịch vụ production. Chỉ chạy ở local với dữ liệu thử nghiệm. Không đưa các nhánh AI hoặc hội thoại vào nhánh sản phẩm.

## Bổ sung V0.4

- Tách nghiệp vụ ra `core.mjs`. Node và Workers dùng cùng validation, sổ cái, tài khoản, Store, Community và Arcade.
- `worker.mjs`, `worker-adapters.mjs`: adapter Web Request, SQLite-backed Durable Object, bucket R2 private, cron Sheets, giới hạn upload 16 MiB riêng cho Worker, download theo quyền sở hữu. Bản Node vẫn 100 MiB.
- TOTP Admin, mã chỉ dùng một lần và thu hồi session khi đổi khóa. Worker yêu cầu TOTP; khởi tạo Admin một lần bằng khóa bootstrap ngẫu nhiên. Giới hạn truy cập lưu trong SQL đối với Worker.
- `ecosystem-theme.mjs`: xuất CSS từ màu HEX đã xác thực; `scripts/link-ecosystem.mjs` đề xuất tích hợp 3 site cũ, kiểm tra health/CSP trước ghi. Chưa áp dụng script lên FUGA hoặc kiểm thử browser thực tế.
- `scripts/configure-cloudflare.mjs`: một file `.cloudflare-config.json` không commit; tách secret khỏi cấu hình public, tạo domain riêng và tùy chọn môi trường preview. `scripts/release-cloudflare.mjs` chạy test và dry-run trước deploy, yêu cầu phê duyệt riêng. Chưa chạy Wrangler vì môi trường không phân giải registry npm.
- Scanner HTTP Bearer + SHA-256, temp file và ClamAV, Dockerfile riêng. Chưa chạy ClamAV/Docker thật; không quét thành công nếu thiếu scanner hoặc dữ liệu nhận diện.
- `npm test`: 37/37, gồm 28 test cũ và 9 test mới. Adapter Worker dùng SQLite Node thật và R2 giả lập; đây không phải kiểm thử runtime Cloudflare.
- Tại V0.4 vẫn chưa có các tích hợp này. V0.5 bổ sung một số luồng dưới đây. Chưa hoàn thành kiểm thử UI, tải, backup/restore, giao dịch thật, luật và quy trình production. Không bật tiền thật chỉ vì đủ API key.


## Bổ sung V0.5

- Video review/Trailer: Cloudflare Stream direct upload, mặc định signed URL, xác minh email, quota, yêu cầu quyền phân phối, trạng thái upload/ready/approved/rejected, preview chủ sở hữu và Admin, phát công khai chỉ sau khi duyệt. Hỗ trợ SRT/VTT, ngôn ngữ phụ đề, token phát ngắn hạn. Không thay thế YouTube cũ. Token đã cấp còn hiệu lực đến khi hết hạn; chưa có streaming service thật hoặc kiểm thử chi phí.
- Kênh chi trả: payOS payout adapter riêng, tài khoản nhận tiền AES-256-GCM, thông tin hiển thị che bớt, xác minh danh tính/chủ tài khoản bởi người có thẩm quyền qua kênh ngoài hệ thống và giữ 7 ngày, duyệt lệnh, khóa yêu cầu trùng, đối soát mất kết nối theo ID gốc, không retry mù. Refund game đủ điều kiện trong thời gian giữ doanh thu và đơn trùng `refund_required` được hỗ trợ; trả về tài khoản gốc xác minh từ giao dịch payOS nếu provider có đủ dữ liệu. Chưa hỗ trợ toàn bộ tranh chấp, refund một phần, mọi loại đơn hoặc KYC tự động. Kênh thu/chi mặc định tắt. Không chuyển tiền thật trong test.
- Nếu tạo order bị timeout, giữ mã đơn cũ và đối soát bằng GET; cấp quyền/credit một lần, không tạo thêm đơn cùng loại đang chờ. Trường hợp provider không trả dữ liệu cần operator xử lý; không tự coi lỗi là chưa thanh toán.
- Premium: Admin tạo plan ngày/điểm/VNĐ, quyền phân tích sản phẩm và theme portfolio; snapshot quyền lợi khi mua, kiểm tra quyền server, hết hạn, giao dịch điểm/VNĐ. Plan mặc định 30 điểm/7 ngày giữ tương thích. Giá mới do Admin duyệt; chưa có tự động gia hạn hoặc chuyển plan khi còn hạn.
- Khôi phục Admin bằng mật khẩu + một trong 8 mã 128-bit dùng một lần; chỉ lưu hash mã, quay vòng TOTP/mã và thu hồi toàn bộ phiên. Tạo mã mới bằng mật khẩu + OTP chưa sử dụng khi đang đăng nhập. Bootstrap hoặc CLI chỉ hiển thị mã một lần; lưu ngoại tuyến. Không dùng email reset để vượt MFA.
- R2 multipart 8 MiB/part, tối đa 100 MiB, session 24 giờ, xác minh email, 2 phiên/người, retry cùng nội dung, kiểm tra hash, hoàn tất mất phản hồi có thể đối soát; không cấp quyền tải trực tiếp. Scanner ghi file tạm, kiểm tra ZIP và hash rồi mới ClamAV. Bản Node giữ upload đơn 100 MiB, Worker upload đơn 16 MiB. Chưa test R2 và ClamAV thật, cần lifecycle cleanup.
- Tài khoản trung tâm: widget chung trên 3 site cũ, API chỉ cho phép đúng ba origin và trả name/signedIn/accountUrl, session cookie host-only; không cấp cookie auth cho app khác. Chưa phải OAuth/SSO cấp quyền đa ứng dụng; chưa áp dụng lên website đang chạy.
- `npm test`: 47/47, Node v22.16.0. `node --check`: đạt cho mọi JS/MJS. Browser localhost: ERR_BLOCKED_BY_ADMINISTRATOR; Wrangler dry-run: thiếu Wrangler (registry npm không phân giải trong môi trường). Không có xác nhận production; xem WORKER_SETUP.md để biết cấu hình, cổng phát hành và việc còn thiếu.

## Bổ sung V0.6

Appearance Studio có bảng màu mẫu, mã HEX và color picker đồng bộ, preview độc lập sáng/tối theo Desktop/Tablet/Mobile, thông báo tương phản và khóa nút công bố khi dữ liệu không hợp lệ. Bản nháp không thay màu giao diện chính hoặc DB; công bố và khôi phục vẫn dùng revision có kiểm tra quyền phía server. Footer đọc version từ package.json. CI kiểm tra backend, Chromium và Wrangler/workerd local, không triển khai hoặc dùng secrets production.

## Bổ sung V0.7

Admin có thể cấu hình số điểm danh, nhiệm vụ và thưởng mỗi mốc chuỗi ngày liên tục. Mặc định giữ 10/5 điểm, thưởng chuỗi tắt. Mọi thay đổi tạo revision và audit log, không sửa lịch sử ledger. Request từ giao diện mang revision để không nhận theo chính sách đã cũ; số điểm chỉ tính phía server. Thưởng chuỗi dùng cùng transaction với điểm danh, không quy đổi ra VNĐ. Các giới hạn số nguyên 1–100.000 điểm và chu kỳ 2–365 ngày là giới hạn an toàn của bản phát triển, có thể rà soát lại khi cân bằng kinh tế.

## Bổ sung V0.8

Kiểm thử tích hợp tạo bản HTML/CSP/registry/widget từ đúng mã nguồn Free Games, IdeaForge và Hub; chạy trong Chromium với toàn bộ request mạng được chặn hoặc mô phỏng. Test màu sáng/tối và trạng thái tài khoản, fallback khi Platform lỗi, mobile và cache registry. Bổ sung CI hồi quy ứng dụng cũ. Chưa công bố URL Platform hoặc sửa các file sản phẩm cũ: script ghi thực tế vẫn đòi health endpoint trên domain thật và phê duyệt phát hành. Đây là tài khoản trung tâm hiển thị trạng thái, chưa cấp quyền đọc dữ liệu app cũ. V0.7 đã đạt 49 test backend, Chromium và workerd local trên GitHub.

## Bổ sung V0.9

Google OAuth PKCE, token RS256/JWKS, nonce/state một lần, cookie host-only và liên kết account có xác minh/mật khẩu; Admin không dùng OAuth để vượt MFA. Backup DB nhất quán mã hóa, kho R2 riêng và khôi phục SQLite ngoại tuyến vào thư mục mới. Các API nhà cung cấp và production vẫn cần nghiệm thu.

Quản trị tài khoản: tìm kiếm phân trang, khóa/mở khóa thành viên, thu hồi session, lý do và nhật ký kiểm duyệt. Không sửa số dư, quyền sở hữu hoặc trạng thái đơn hàng; không cho khóa tài khoản Admin qua giao diện.

Marketplace smoke test kiểm tra thao tác trên Chromium từ Creator, upload, quét adapter, duyệt, mua bằng điểm/VNĐ giả lập, tải ZIP, review, doanh thu và khóa/mở tài khoản. Không kết nối cổng tiền thật trong test. Đơn creation_unknown có nút đối soát lại; nút mua tiền thật hiển thị trạng thái chưa kích hoạt khi dịch vụ tắt.

## 1.0.0-rc.1

Tập hợp các chức năng V0.1–V0.9 thành ứng viên phát hành; xem RELEASE_CHECK.md. Kiểm thử trên GitHub Actions theo đúng HEAD, không deploy và không dùng secrets thật. Các kết quả mô tả ở mốc cũ ở trên là lịch sử, không phải trạng thái hiện tại.

## 1.0.0-preview.2

Bản RC trước chưa được nghiệm thu về UI/UX. Dùng logo, CSS hệ thống và theme-sync từ hệ sinh thái; phân nhóm điều hướng, trang chủ dữ liệu thật, bộ lọc danh mục, trạng thái trống, thông báo trong dialog, lỗi API phụ được cách ly, minigame cập nhật thời gian tự động. Bản này vẫn là preview, không tuyên bố production. Các chức năng nâng cao, dữ liệu và tích hợp thật cần nghiệm thu riêng.

Preview.2 bổ sung luồng Creator sửa hồ sơ bị từ chối có lý do và revision; checkbox tùy chọn không bắt buộc tích; đơn chưa thanh toán giữ dialog mở. Community lọc theo chuyên mục/tác giả, khu quản trị và Creator có lối tắt tới các khu vực thật. Ảnh chụp UI tự sinh từ dữ liệu thử nghiệm trong GitHub Actions; không phải ảnh của production.

## Điều chỉnh kiến trúc Marketplace

Trang chính duy nhất vẫn là https://fgassets.id.vn/. Platform mặc định vào kho game, bỏ landing page trùng lặp. Route #home cũ tương thích chuyển vào kho game. Catalog dùng phân trang server 24 mục, bộ lọc và thống kê thật. Trang sản phẩm có route #product-ID, thông tin phát hành, đánh giá, quyền sở hữu và sản phẩm cùng thể loại; không công khai URL tải ZIP. Chưa thay Hub hoặc triển khai.

Creator có 5 slot ảnh thật, upload JPEG sau khi canvas resize từ PNG/WebP/JPEG, kiểm tra cấu trúc/kích thước phía server. Kho local và R2 private lưu ảnh riêng, quyền đọc ảnh chờ duyệt giới hạn owner/Admin, mỗi thay đổi tăng revision. Sao lưu snapshot kèm object ảnh, phục hồi cùng thư mục private. Chưa có quy trình thay ảnh của sản phẩm đã công bố; không tự công bố ảnh mới.

Creator Studio chuyển sang dashboard sản phẩm thật, tạo bản nháp qua dialog, bộ lọc trạng thái và doanh thu. Bản nháp riêng tư, gửi duyệt chỉ khi có ảnh bìa và có build nếu cần, rút hồ sơ chờ duyệt về bản nháp. Không đổi ID/giá/build khi sửa; giá VNĐ tăng revision để không duyệt bằng hồ sơ cũ. API tạo cũ vẫn hỗ trợ pending để giữ tương thích, UI mới dùng draft.

Cộng đồng có truy vấn phân trang phía server, permalink bài viết, phản hồi theo trang, thích/theo dõi, chỉnh sửa hoặc ẩn bài của mình, thông báo riêng khi có phản hồi mới. Không thưởng điểm cho spam tương tác. Thông báo ẩn khi bài/phản hồi bị kiểm duyệt. Các tính năng hiện dùng dữ liệu thật; không có bài mẫu ngoài fixture test.

Điểm thưởng có lịch tháng dựa trên ledger giờ Việt Nam, bảng lịch sử, nhiệm vụ kiến thức/Memory/hồ sơ có điều kiện server, nhận một lần theo ngày hoặc trọn đời. Giá trị khởi đầu đề xuất 3/2/10 điểm, Admin thay đổi hoặc tắt; giữ nguyên điểm danh và nhiệm vụ cũ. Không liên kết với nạp tín dụng, tiền mặt, đặt cược hay chuyển đổi tiền.

Arcade Adventures thay UI ba nút chờ bằng hồ câu nhịp điệu 3 lần, khai thác lưới 4×4 có manh mối, nông trại 6 ô với 3 giống cây và thời gian phát triển bền vững. XP, nguyên liệu và nâng cấp dụng cụ lưu DB; tài nguyên chỉ dùng trong Arcade, không chuyển thành điểm/tiền. Giữ API thành tích cũ để không mất dữ liệu; tiến trình Adventures mới tách riêng. Các hình cảnh chơi dùng CSS/SVG đơn giản có chủ đích, chưa có bộ sprite minh họa chuyên nghiệp.

Đồng bộ Sheet đọc header và chỉ hai cột loại/nguồn, theo từng khối 500 hàng. Định danh Unity theo package ID/Fab listing ID nếu có; cập nhật tên/loại/URL, ghi lịch sử sync, mục vắng 2 lần thành công ẩn khỏi catalog nhưng không xóa data. Sheet rỗng/lỗi không thay đổi dữ liệu. Asset nguồn chính thức không được quảng cáo miễn phí hoặc đổi điểm; chỉ Asset Creator có file được cấp quyền và đã duyệt mới đổi điểm. Chưa lấy ảnh từ công thức IMAGE không truy xuất được URL công khai; không đọc link tải riêng.

Đội nhóm có danh mục phân trang và không gian riêng cho thành viên đã duyệt: tuyển dụng, vị trí, engine, liên kết dự án, bảng Kanban, phân công, hạn, nhật ký và quản lý thành viên. Chủ đội quản lý tất cả; thành viên chỉ sửa việc được phân công. Không công khai dữ liệu nội bộ.

Game Jam mới có chủ đề/thể lệ, lịch nộp bài và bình chọn, trang sự kiện riêng, điểm 1–5 theo 3 tiêu chí, xác minh email, chống tự bình chọn, một phiếu có thể sửa trên mỗi game, khóa kết quả một lần sau khi đóng. Giải danh dự; chưa tự cấp tiền hoặc FG điểm. Sự kiện cũ vẫn đọc được, không tự mở bình chọn khi chưa có lịch.

Portfolio có hồ sơ cấu trúc, trạng thái hợp tác, website/GitHub, kỹ năng, kinh nghiệm, 30 dự án cá nhân, sản phẩm đã công bố và xem trước riêng tư; không hiển thị email. Premium Analytics có số liệu 30 ngày từ quyền sở hữu và đơn thanh toán thật, không tạo lượt xem giả. Gói hiện có giữ nguyên quyền/giá.

Admin Dashboard tách thành 10 khu vực có route riêng và tổng quan hàng đợi; danh sách có tìm kiếm và phân trang 20 mục trong tập dữ liệu API hiện hữu. Giữ nguyên kiểm soát quyền API, luồng tài chính/MFA và Appearance Studio. Chưa thay đổi giới hạn truy vấn các hàng đợi Admin phía server.

Creator có hồ sơ cập nhật sản phẩm đã công bố tách khỏi bản đang bán: nháp, gửi duyệt, rút, từ chối, duyệt đúng revision, kiểm build đúng phiên bản, lịch sử phát hành công khai. Không thay giá, ID, quyền sở hữu hoặc đơn hàng. Ảnh bìa sau công bố vẫn cần quy trình kiểm duyệt riêng.

Asset nhập từ Sheet mặc định là nguồn tham khảo. Admin có thể bật phân phối điểm/miễn phí sau khi xác minh quyền phân phối lại và duyệt ZIP; mã hồ sơ xác minh, giá, revision và nhật ký quản trị. Dừng cấp quyền mới không xóa quyền đã cấp; nếu file phải thu hồi thì quản trị viên cần từ chối build. Build của bản cập nhật mới chỉ hiện và tải được sau khi duyệt hồ sơ phát hành, không chỉ quét sạch. Build cũ đã công bố giữ nguyên.

Thư viện và mục đã lưu dùng truy vấn riêng, phân trang server và quyền sở hữu (không phụ thuộc 200 mục mới). Code Challenge xoay 30 câu hỏi theo 10 ngày, giải thích sau khi nộp, mỗi ngày một lượt và chặn nộp câu hỏi của ngày cũ.

Ảnh Asset từ Sheet: xác minh công thức IMAGE tại F2 tham chiếu J2 trước khi đọc cột J, chỉ nhận URL HTTPS từ CDN Unity hoặc itch.io đã đối chiếu, bỏ query/hash, không đọc link tải. Ảnh nội bộ đã kiểm duyệt luôn ưu tiên. Không proxy/tải ảnh tùy ý từ server.

## Preview — danh mục và Arcade
Worker tự công bố Asset nguồn chính thức từ Sheet (Unity/Fab/itch.io), không tự cấp quyền tải file. Asset bị từ chối giữ nguyên. Arcade UI mới: Tile Shift và Light Grid, phí 5 FG điểm, thưởng theo số nước đi 5/8/12, tối đa 3 lượt/ngày; chỉ điểm kiếm được, không mua bằng tiền hoặc đổi ra tiền. API cũ giữ để tương thích dữ liệu và kiểm thử, không còn trong giao diện Arcade.

Snake Run bổ sung ván thời gian thực dùng replay mô phỏng lại ở server; thưởng cố định theo lượng thức ăn. Không chống bot hoàn toàn; giới hạn 3 lượt/ngày dùng chung. Quản trị Sản phẩm hiển thị tổng Asset công khai và lỗi đồng bộ đã lọc, không ghi khóa.

Danh mục khởi tạo lấy từ các cột B/C và J của Assets Game, chỉ gồm tiêu đề, loại, URL cửa hàng chính thức và ảnh CDN công khai. Không chứa link tải hay người đóng góp. Snapshot 39 mục ngày 2026-12-02 dùng một lần khi chưa có lần sync thành công; không báo là sync trực tuyến, không xóa mục khác. Live sync vẫn dùng Service Account.

Dev Arcade: năm thử thách mới Overclock 21, Compile Reels, Dev Symbols, Logic Wheel, Packet Builder, bên cạnh Tile Shift, Light Grid, Snake Run. Kết quả từ trạng thái giải đố công khai và nước đi được kiểm tra server, không có jackpot/cược theo kết quả ngẫu nhiên. Phí cố định 5 điểm, thưởng 0/5/8/12 theo thành tích, tối đa 3 lượt/ngày.

### Workspace refinement
Bootstrap compact, nhiệm vụ Arcade hiện hành, tách Asset nhập Sheet khỏi sản phẩm Creator, ẩn tác vụ thu phí chưa mở, quản trị sổ điểm phân trang theo thành viên và cộng/trừ, sửa lỗi giao diện responsive và quyền quản trị. Chưa nghiệm thu dịch vụ thật.

### Arcade UI và Admin Test
Thư viện game card nhỏ, bàn chơi mở dialog độc lập, có tiếp tục lượt. Overclock 21 thay bằng blackjack luyện tập với Dealer AI (Hit/Stand, A 1/11, J/Q/K 10, dealer đứng soft 17); không thu phí, không cộng/trừ FG điểm. Admin xác minh quyền phía server, miễn phí, không giới hạn lượt/ngày hoặc thời hạn phiên; phần thưởng mô phỏng không ghi ledger và không tính nhiệm vụ. Giữ giới hạn luật chơi và bảo vệ hệ thống. Chip Builder cũ giữ API để tương thích lượt cũ.

### Preview.8 — Arcade
Firewall Defense (4 wave, 3 lane, 3 trụ, nâng cấp/bán), Bug Hunter (24 mục tiêu có decoy), Compile Reels (18 nhịp kỹ năng), Snake Run (16x16, chướng ngại, combo, data bonus, tăng tốc), Packet Builder (CPU/GPU/RAM/mainboard, socket, ngân sách, 3 đơn hàng). Giữ Overclock 21 miễn phí, Tile Shift và Light Grid. Các trò cũ chỉ hiển thị nếu có ván đang dở; giữ API để tương thích. HUD, âm thanh tùy chọn (tắt mặc định), hiệu ứng thẻ, điểm cá nhân xác minh server. Đồ họa Canvas/CSS gốc, không tải tài nguyên ngoài. Replay thời gian thực được mô phỏng/xác minh server, không chống bot hoàn toàn. Phiên thời gian thực lưu trong panel hiện tại, reload khởi động lại lượt đang mở, không thu phí lần nữa.
