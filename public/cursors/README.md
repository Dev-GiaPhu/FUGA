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

- **PNG nền trong suốt**, có thể tải lên ảnh gốc lớn như **1024×1024 hoặc 1254×1254 px**. **Không cần tự thu nhỏ**.
- Khi deploy, GitHub Actions tự tạo bản **48×48 px** đã xử lý trong `public/cursors/optimized/`. Website chỉ dùng bản nhỏ này vì trình duyệt thường bỏ qua ảnh cursor lớn hơn 128×128 px.
- Ảnh gốc vẫn giữ nguyên trên GitHub. Bản tối ưu được sinh khi build, **không cần upload** thư mục `optimized/`.
- Đầu nhọn con trỏ thường dùng điểm bấm khoảng `(2,2)`. Con trỏ bàn tay dùng `(10,2)` gần đỉnh ngón trỏ; nếu ảnh bạn thiết kế khác, sửa tọa độ trong `public/css/seasons.css`.
- Tên file phân biệt chữ hoa/thường; dùng đúng tên **viết thường** như ở bảng.
- Upload lên nhánh `main`, commit để GitHub Actions **tự tối ưu và triển khai**. Chỉ cần tải lên 8 ảnh gốc đúng tên, không sửa code.
- Nếu chưa tải ảnh, con trỏ **mặc định của trình duyệt** vẫn hoạt động bình thường.
- Trên điện thoại và thiết bị cảm ứng website giữ nguyên cách hiển thị chuột mặc định; trong ô nhập văn bản vẫn là con trỏ nhập chữ.

Dữ liệu ngày mùa nằm trong `public/js/seasons.js`, tính theo `Asia/Ho_Chi_Minh`.
Đổi mùa tự động sau khi qua tháng, kể cả khi trang còn đang mở; không liên quan
đến lịch quét ưu đãi, đăng bài Facebook hay đổi giao diện sáng/tối.

**Lưu ý:** Không upload ảnh chứa dữ liệu cá nhân, thông tin thanh toán hoặc mã đăng nhập.

## Hiển thị con trỏ trên trình duyệt

Vì một số tổ hợp hệ điều hành và trình duyệt không hiển thị con trỏ chỉ bằng
CSS dù PNG đã tải thành công, FreeGames còn có một lớp con trỏ 48×48 trong
`public/js/cursor-overlay.js`. Lớp này hiển thị đúng ảnh bạn đã upload,
di chuyển theo chuột và tự đổi ảnh `-pointer.png` khi rê vào nút/link.
Đây không phải ảnh mới hay ảnh tự vẽ. Lớp con trỏ không chặn cú nhấp,
không chạy trên màn hình cảm ứng và trả lại con trỏ hệ thống khi nhập văn bản,
mở hộp thoại hoặc rời cửa sổ. Màu trang vẫn giữ nguyên.
