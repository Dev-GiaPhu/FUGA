# Ảnh con trỏ theo mùa — FreeGames

Website **giữ nguyên toàn bộ màu giao diện** (không đổi sang xanh lá, vàng, cam hay xanh lam).
Chỉ **hình con trỏ chuột** tự đổi dựa vào **ngày/giờ Việt Nam**.
Bạn tự tải ảnh PNG lên thư mục này trong repository GitHub; không cần chỉnh JavaScript hoặc CSS.

## Bốn ảnh bắt buộc

| Mùa | Tháng (giờ Việt Nam) | Tên file PNG tải lên |
|---|---|---|
| Xuân | 2, 3, 4 | `spring.png` |
| Hè | 5, 6, 7 | `summer.png` |
| Thu | 8, 9, 10 | `autumn.png` |
| Đông | 11, 12, 1 | `winter.png` |

**Đường dẫn trong GitHub:** `public/cursors/`.

Bạn cũng có thể tải **bốn ảnh tùy chọn** cho trạng thái rê lên nút/liên kết:
`spring-pointer.png`, `summer-pointer.png`, `autumn-pointer.png`,
`winter-pointer.png`. Nếu chưa có ảnh `-pointer.png`,
website sẽ dùng luôn ảnh mùa tương ứng ở trạng thái nhấp.

## Chuẩn ảnh

- **PNG có nền trong suốt**, nên làm kích thước **48×48 px** (hoặc 32×32 px) để hiển thị đẹp.
- Đặt **đầu nhọn/điểm bấm tại góc trên bên trái (tọa độ 0,0)**. Nếu muốn dùng hotspot khác, có thể sửa 2 số `0 0` trong `public/css/seasons.css`.
- Tên file phân biệt chữ hoa/thường; dùng đúng tên **viết thường** như ở bảng.
- Upload lên nhánh `main`, commit để GitHub Actions tự triển khai.
- Nếu chưa tải ảnh, con trỏ **mặc định của trình duyệt** vẫn hoạt động bình thường.
- Trên điện thoại và thiết bị cảm ứng website giữ nguyên cách hiển thị chuột mặc định; trong ô nhập văn bản vẫn là con trỏ nhập chữ.

Dữ liệu ngày mùa nằm trong `public/js/seasons.js`, tính theo `Asia/Ho_Chi_Minh`.
Đổi mùa tự động sau khi qua tháng, kể cả khi trang còn đang mở; không liên quan
đến lịch quét ưu đãi, đăng bài Facebook hay đổi giao diện sáng/tối.

**Lưu ý:** Không upload ảnh chứa dữ liệu cá nhân, thông tin thanh toán hoặc mã đăng nhập.
