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