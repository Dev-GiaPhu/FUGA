# ẢNH CARD TRANG CHỦ FG ASSETS — 4:3

Thư mục này dành riêng cho ảnh của hai thẻ website trên trang chủ https://fgassets.id.vn/.

## Hai vị trí tải ảnh

| Card trên trang chủ | Tên tệp PHẢI đúng | Địa chỉ ảnh sau khi triển khai |
| --- | --- | --- |
| Free Games — săn sale, game/asset miễn phí | `free-games.png` | `https://fgassets.id.vn/ecosystem/covers/free-games.png` |
| IdeaForge — random idea, GDD | `idea-forge.png` | `https://fgassets.id.vn/ecosystem/covers/idea-forge.png` |

**Kích thước:** tỷ lệ **4:3**, gợi ý **1200 × 900 px** hoặc **1600 × 1200 px**. Chọn file PNG tối ưu dung lượng (nên dưới 1 MB nếu có thể).

**Cách tải trực tiếp trong GitHub:**
1. Mở repo **Dev-GiaPhu/FUGA** → thư mục **apps/idea-forge/public/ecosystem/covers/**.
2. Chọn **Add file → Upload files**.
3. Đổi tên đúng **free-games.png** và **idea-forge.png** (không viết hoa và không thêm đuôi khác).
4. Chọn **Commit changes** trên nhánh **main**.
5. GitHub Actions `Ecosystem - Verify and Deploy IdeaForge and FG Assets` tự kiểm tra và cập nhật trang chủ khi tài nguyên được thêm vào.

Ảnh sẽ tự hiện đúng thẻ tương ứng, không phải sửa `sites.js`, `hub.js` hay CSS. Khi tệp chưa tồn tại hoặc lỗi tải, trang chủ giữ hình minh họa cũ, không hiện biểu tượng ảnh hỏng. Khi muốn thay ảnh, upload ghi đè file cùng tên.

**Lưu ý:** Đây là các ô ảnh dành cho card ở *trang chủ*, không phải banner lớn ở website Free Games hoặc IdeaForge. Đừng đặt ảnh trong thư mục gốc `public/` của Free Games.
