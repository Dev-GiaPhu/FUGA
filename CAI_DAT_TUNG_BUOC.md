# FG&UA V17 — HƯỚNG DẪN THAO TÁC TỪNG BƯỚC

**Đúng dự án:** Worker `free-games-messenger`, website `https://free-games-messenger.robloxphu113.workers.dev/`. Đây là Worker đa file; **không dán từng file vào Cloudflare Quick Edit**. Dùng Terminal + Wrangler để triển khai cả thư mục.

## 1. Sao lưu và kiểm tra tài khoản

1. Mở `https://dash.cloudflare.com/` và đăng nhập tài khoản đang sở hữu Worker.
2. Mở **Workers & Pages → free-games-messenger → Deployments**. Đảm bảo deployment cũ còn để dùng tính năng **Rollback** nếu cần.
3. Mở **Settings → Variables and Secrets**; ghi lại **tên** các biến hiện có, không sao chép nội dung token ra nơi công khai.
4. Mở **Settings → Bindings**: kiểm tra có `FG_CATALOG` và `FG_POSTS` và chúng trỏ tới namespace hiện có; **không xóa KV**.
5. Mở **Storage & databases → KV**: lần lượt chọn hai namespace hiện có, ghi lại ID của mỗi namespace. Nếu không thấy ID trong thông tin namespace, dùng `npx wrangler kv namespace list` sau bước đăng nhập Terminal.

## 2. Giải nén và vào thư mục dự án

- macOS: Mở Downloads → nhấp đôi ZIP → mở Terminal. Nhập `cd ` (có dấu cách) rồi kéo thư mục `FGUA-V17` từ Finder vào Terminal; Enter.
- Windows: Nhấp phải ZIP → Extract All/Giải nén tất cả → mở thư mục `FGUA-V17`, nhấp thanh địa chỉ File Explorer, gõ `powershell`, Enter.

Gõ `ls` (macOS hoặc PowerShell), phải thấy `package.json`, `wrangler.jsonc`, `src`, `public`.

## 3. Cài Node.js và phụ thuộc

1. Mở `https://nodejs.org/` → chọn Node.js **LTS** → cài theo hướng dẫn (Windows chọn `.msi`, macOS chọn `.pkg`).
2. Đóng và mở lại Terminal/PowerShell sau cài.
3. Trong thư mục dự án chạy:

```
node -v
npm -v
npm install
npm run check
```

Nếu thấy `npm`/`node` không tồn tại: cài lại Node LTS, đóng mở Terminal. Nếu thấy lỗi `package.json` not found: chưa đứng đúng thư mục, quay lại bước 2.

## 4. Đăng nhập Wrangler

```
npx wrangler login
npx wrangler whoami
```

Khi browser mở trang đăng nhập, chọn **Allow/Authorize**. `whoami` phải hiển thị tài khoản Cloudflare đang sở hữu Worker.

## 5. Gắn KV ID vào `wrangler.jsonc`

1. Mở `wrangler.jsonc` bằng VS Code hoặc trình soạn thảo text. **Giữ nguyên** `name: free-games-messenger`, `main`, `assets` và các `triggers`.
2. Tại `kv_namespaces` thay CHỈ 2 chuỗi:

```
"kv_namespaces": [
  {"binding":"FG_CATALOG","id":"ID_THẬT_CỦA_FG_CATALOG"},
  {"binding":"FG_POSTS","id":"ID_THẬT_CỦA_FG_POSTS"}
]
```

3. ID là chuỗi do Cloudflare cấp, **không phải** tên `FG_CATALOG`. Không tạo namespace mới nếu hai namespace cũ vẫn còn.
4. Lưu `Ctrl+S` (Windows) hoặc `Cmd+S` (Mac).

Nếu cần lấy danh sách namespace bằng CLI, chạy `npx wrangler kv namespace list`, đối chiếu **title** và **id** trước khi dán.

## 6. Kiểm tra các biến và Secrets cũ

Mở Dashboard → **Workers & Pages → free-games-messenger → Settings → Variables and Secrets**. Kiểm tra *tên* các biến đã có:

- `VERIFY_TOKEN`: Messenger webhook.
- `APP_SECRET`: xác thực yêu cầu Meta.
- `PAGE_ACCESS_TOKEN`: Facebook Page/Messenger.
- `GAS_URL`: Google Apps Script Web App.
- `BRIDGE_SECRET`: xác thực lệnh nội bộ.
- `ADMIN_PSID`: tài khoản Messenger quản trị.
- `ENABLE_PAGE_POSTS`: chính xác `true` để đăng Facebook tự động.
- `ADMIN_REFRESH_KEY`: tạo MỚI để bấm Cập nhật nguồn.

Nếu chưa có `ADMIN_REFRESH_KEY`, vào **Variables and Secrets → Add → Type Secret**; Variable name `ADMIN_REFRESH_KEY`; Value là chuỗi dài bí mật tự chọn; nhấn **Deploy** để lưu. Hoặc trong thư mục dự án chạy `npx wrangler secret put ADMIN_REFRESH_KEY` rồi nhập chuỗi khi được hỏi. Không dùng token Facebook làm mã này.

Các Secrets đang có không cần tạo lại. File `wrangler.jsonc` có `keep_vars:true` để bảo toàn biến thường đã cấu hình trên Dashboard.

## 7. Kiểm tra trước khi triển khai

Chạy `npm run check`. Tùy chọn: `npx wrangler deploy --dry-run --outdir .wrangler-build-check` để kiểm tra quá trình đóng gói mà không triển khai. Trước khi triển khai hãy kiểm tra thư mục `src` và `public/banner` chứa 3 file PNG.

## 8. Triển khai

Trong đúng thư mục dự án chạy:

```
npm run deploy
```

Lệnh này cập nhật Worker **đúng tên** `free-games-messenger`, tải lên toàn bộ modules/website/banner và thay lịch Cron bằng 4 lịch trong `wrangler.jsonc`. Màn hình cần hiển thị thông báo triển khai thành công và tên Worker. **Không** nhấp Deploy trong Cloudflare Quick Edit để sửa từng file.

## 9. Xác nhận

1. Mở `https://free-games-messenger.robloxphu113.workers.dev/health`. Kiểm tra `version` = `17.0`, `catalogStorage` = `KV`, `facebookStorage` = `KV`; nếu muốn tự đăng Facebook kiểm tra `facebookPostsEnabled:true` và `facebookTokenConfigured:true`; nút Cập nhật cần `refreshKeyConfigured:true`.
2. Mở `https://free-games-messenger.robloxphu113.workers.dev/api/catalog-status`. Kiểm tra số cửa hàng sẵn sàng.
3. Mở `https://free-games-messenger.robloxphu113.workers.dev/api/catalog-page?page=1` và `...?page=2`. Mỗi trang tối đa 20 **nhóm sản phẩm**.
4. Vào website → ở thanh trên nhấn **CẬP NHẬT NGUỒN** → nhập `ADMIN_REFRESH_KEY` → trình duyệt lần lượt cập nhật 6 nguồn. Sản phẩm trong các nguồn HTTP 403 có thể vẫn thiếu; không có cách bảo đảm vượt được giới hạn nhà cung cấp.
5. Chuyển tab, lọc và đi trang 2: việc này không được gọi lại nguồn trực tiếp.
6. Kiểm tra `https://free-games-messenger.robloxphu113.workers.dev/app.css` và `/banner/1.png` hiện nội dung.
7. Kiểm tra **Workers & Pages → free-games-messenger → Settings → Triggers → Cron Triggers** đã có 4 lịch bên dưới.

## 10. Lịch Cloudflare UTC

- `15 * * * *`: phút 15 mỗi giờ, làm mới lần lượt một cửa hàng; mỗi cửa hàng 6 giờ/lượt.
- `0 * * * *`: đăng tối đa một sản phẩm vào phút 00 mỗi giờ.
- `5 11 * * 1`: Chủ nhật 11:05 UTC = Chủ nhật 18:05 Việt Nam, tổng hợp Asset Sale.
- `5 12 * * 1`: Chủ nhật 12:05 UTC = Chủ nhật 19:05 Việt Nam, tổng hợp Game Sale.

**Quan trọng:** Cloudflare Cron dùng Chủ nhật = `1` (hoặc `SUN`), không dùng `0`. Đã đồng bộ hai lịch tuần trong `wrangler.jsonc` và `src/index.js`; triển khai qua GitHub Actions phải báo thành công cả `Deployed ... triggers`.

## 11. Facebook và Messenger

- Kiểm tra Facebook: Dashboard Worker → **Observability → Logs** (hoặc Logs) → xem bản ghi `Hourly Facebook:` sau lịch hàng giờ và `Weekly Facebook:` sau Chủ nhật. Xem **Settings → Trigger Events** để biết Cron có chạy không. Log chạy thành công chưa đồng nghĩa Facebook đã đăng, xem trường `posted` hoặc `error`.
- Messenger: nhắn `MENU` tới Page, thử `FREE`, `SALE100`, `COUPON`, `ASSET`. Người quản trị có thể dùng `CÀI MENU` để đồng bộ menu thường trực. Nếu webhook lỗi, kiểm tra `APP_SECRET`, `VERIFY_TOKEN`, `PAGE_ACCESS_TOKEN`.
- Google Apps Script: **không thay** nếu đang hoạt động; V17 dùng `GAS_URL` cũ.

## 12. Khi lỗi

- `npm` not found: chưa cài Node LTS hoặc chưa mở lại Terminal.
- `No such file package.json`: mở Terminal sai thư mục.
- `not authenticated`: chạy lại `npx wrangler login`.
- `KV MISSING` hoặc `catalogStorage:TEMPORARY_CACHE`: nhập sai KV Namespace ID hoặc sai tài khoản.
- `403` khi CẬP NHẬT: thiếu hoặc nhập sai `ADMIN_REFRESH_KEY`.
- 0 sản phẩm: kiểm tra `/api/catalog-status`, bấm Cập nhật nguồn, xem log lỗi nguồn; `KV` đúng chỉ chứng minh có bộ nhớ, không chứng minh nguồn có sản phẩm.
- HTTP 403 của cửa hàng: nguồn từ chối truy cập, dùng dữ liệu đã xác minh được lưu; không tạo giá giả.
- Facebook không đăng: xem `ENABLE_PAGE_POSTS`, `PAGE_ACCESS_TOKEN`, Cron và danh sách ứng viên hợp lệ còn chưa đăng. Nếu đang thiếu ứng viên hoặc quyền Facebook thì không thể bắt buộc có một bài mới mỗi giờ.
- Muốn khôi phục: Worker → Deployments → chọn phiên bản trước → Rollback; **đừng xóa** `FG_POSTS` và `FG_CATALOG`.

**Mức độ kiểm thử:** cú pháp và bài test dữ liệu mô phỏng, chưa kiểm thử thực tế trên Cloudflare/Meta/từng cửa hàng. Nếu gặp lỗi, mở Logs và cung cấp dòng lỗi **không chứa Secrets**, để kiểm tra chính xác.
