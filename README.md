# FUGA — Free Games & Unity Assets

FUGA là hệ thống tổng hợp ưu đãi Game & Asset, gồm website, Facebook Page, Messenger và các nguồn dữ liệu từ Steam, Epic Games, GOG, itch.io, Unity Asset Store và Fab.

## Cấu trúc

- `src/`: Cloudflare Worker (API, danh mục, nguồn cửa hàng, Facebook, Messenger).
- `public/`: Website và banner.
- `tests/`: Kiểm thử cục bộ không cần cài package.
- `wrangler.jsonc`: Cấu hình triển khai Cloudflare.
- `backup/`: Bản Worker V16.2 và Google Apps Script trước khi tách module (để đối chiếu, không deploy).
- `CAI_DAT_TUNG_BUOC.md`: Hướng dẫn triển khai đầy đủ.

## Kiểm thử trên macOS cũ

```sh
node --test tests/catalog.test.mjs
```

## Triển khai

1. Kết nối repository này với Cloudflare Workers Builds trên Worker **`free-games-messenger`** đang tồn tại.
2. Thay hai ID mẫu trong `wrangler.jsonc` bằng **ID KV namespace hiện tại** của `FG_CATALOG` và `FG_POSTS`.
3. Giữ nguyên các Secrets trên Worker, không commit token/secret vào GitHub.
4. Build command: `npm run check`; Deploy command: `npm run deploy`.
5. Kiểm tra `/health`, `/api/catalog-status` và log Cron sau triển khai.

**Chú ý:** Các bài kiểm thử chạy với dữ liệu mô phỏng, không chứng nhận tính đầy đủ hoặc hoạt động thực tế của từng nguồn, Facebook hay Messenger. Các nguồn cửa hàng có thể giới hạn truy cập (403).

## V18.03 — Mời cà phê gọn và đồng bộ giao diện
- Nút Mời cà phê là ô vuông 48×48 px (44×44 px trên mobile), đặt cố định sát mép phải ở dưới header, không chiếm vị trí các nút cuối trang. Hover (hoặc bàn phím focus) mở rộng mới hiện chữ; màn cảm ứng bấm icon để mở popup.
- Style riêng tại public/css/coffee-widget.css, import cuối public/app.css để ghi đè các rule cũ mà không thay logic /js/donate.js, hình QR, tài khoản, catalog hay Messenger.
- Biến màu popup được định nghĩa tách biệt cho sáng/tối và chọn bằng html[data-theme]. QR luôn nền trắng để máy quét đọc rõ.
- Theme init và sự kiện theme toggle cập nhật thẻ meta theme-color cho phù hợp chế độ hiện hành, ngoài việc lưu tùy chọn trong localStorage.
- Bổ sung tests/coffee-theme-widget.test.mjs.


## V18.04 — Đồng bộ kiểu chữ, logo và nút cà phê kéo thả
- Bộ font Be Vietnam Pro hỗ trợ tiếng Việt và biến thể italic đậm. Các heading hơi nghiêng, phần nội dung được giữ nguyên.
- Nút Mời cà phê kéo-thả bằng pointer (chuột, cảm ứng, bút), tự hút vào cạnh gần nhất trong bốn cạnh và lưu vị trí bằng localStorage. Alt + phím mũi tên để đổi cạnh bằng bàn phím; kéo thả không vô tình mở popup.
- Cùng mã nguồn UI dock ở CREATOR_IDEA (byte-identical), cùng token thiết kế ở public/css/fg-design-system.css. Các thẻ card giữ góc 12px, nút 9px, logo hiển thị vuông 46px, header 80px.
- Không thay giá, nguồn ưu đãi, ảnh gốc, QR, thông tin chuyển khoản, Messenger hoặc nội dung chữ.


## V18.05 — Cross-site audit
- Dùng chung CSS quy chuẩn với IdeaForge và FG Assets Hub; không ép nghiêng mọi tiêu đề hoặc tên sản phẩm. Footer, header và khoảng lề đồng bộ màu, kích thước và nhịp khoảng cách.
- Nút cà phê v4 tính vị trí kéo từ ô vuông nhỏ, không bị dịch khi đang hover mở rộng; tự bám cạnh và nhớ vị trí.
- Nút giao diện hiển thị Giao diện sáng/tối theo trạng thái thực tế.
- Không thay nội dung giới thiệu game, lọc, crawler hay dữ liệu ưu đãi.

- Chế độ sáng/tối giờ dùng thêm cookie fg_ecosystem_theme (chỉ lưu light/dark), đồng bộ khi chuyển giữa fgassets.id.vn, freegames.fgassets.id.vn, creator.fgassets.id.vn. Tôn trọng lựa chọn trước đó ở localStorage khi cookie chưa tồn tại.


## V18.06 — Hero headline matches IdeaForge
- Tiêu đề KHÁM PHÁ GAME. / NHẬN ƯU ĐÃI. dùng font và thông số tiêu đề Be Vietnam Pro thống nhất với Ideas are everywhere. trên IdeaForge, chỉ điều chỉnh font-size trên điện thoại. Không sửa nội dung chữ.


## V18.07 — English Free Games hero and actual IdeaForge font
- Hero title: `Discover games.` / `Unlock deals.` (emphasized italic), matching IdeaForge's sentence-case headline. No other displayed text was modified.
- The shared Be Vietnam Pro CSS and font weight/spacing remain the same on both pages. The Free Games Content Security Policy now allows only Google Fonts styles (`fonts.googleapis.com`) and font files (`fonts.gstatic.com`), fixing previous blocked font loading while retaining `script-src 'self'` and other security restrictions.
- Added tests for the English heading and font-related CSP allowances.
