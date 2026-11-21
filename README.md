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
