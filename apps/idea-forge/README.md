# IdeaForge — V1.4.0

Website tạo ý tưởng game thuộc hệ sinh thái FG Assets. Ba ô quay Genre / Mechanic / Design Twist (từ khóa EN-VI), Gemini phân tích gameplay, Thư viện ý tưởng và GDD Studio.

## Tính năng

- Ba ô quay, khóa ô, quay riêng, hiệu ứng cuộn, dịch tiếng Việt.
- Gemini Game Concept Studio: phân tích, core loop, mechanics, MVP, rủi ro.
- GDD Studio: tạo GDD 11 chương, sửa theo chương, autosave, thêm chương, lưu phiên bản, khôi phục và AI review.
- Xuất Word (.docx) thật, Markdown, JSON, In/Lưu PDF.
- Tìm kiếm dự án, sao lưu và nhập dữ liệu JSON.
- Cloudflare Worker giữ API key ở Secret. Rate limiting xấp xỉ 8 điểm/phút/IP (GDD 3 điểm).

## BẠN CẦN THỰC HIỆN

### 1. Tạo Gemini API key

Vào https://aistudio.google.com/apikey , đăng nhập và tạo API key cho model `gemini-3.8-flash`. Không gửi key qua chat, không đưa key lên GitHub.

### 2. Triển khai Cloudflare (không cần Node trên máy)

Vào https://dash.cloudflare.com/ → Workers & Pages → Create application → GitHub (Workers Builds). Cho phép Cloudflare truy cập repository **Dev-GiaPhu/CREATOR_IDEA**, chọn branch `main`, Worker name **fg-idea-forge** (đúng tên trong `wrangler.jsonc`), root `/`, deploy command `npx wrangler deploy` (nếu được hỏi). Chọn Save and Deploy. Cloudflare sẽ tạo URL workers.dev.

### 3. Cài Secret cho Gemini

Trong Worker **fg-idea-forge** → Settings → Variables and Secrets → Add Secret, Name: **GEMINI_API_KEY**, Value: key riêng của bạn. Lưu và deploy phiên bản có Secret nếu được yêu cầu. Truy cập `/api/status` trên domain Worker, xem `aiConfigured: true`. Nếu API lỗi, kiểm tra quyền model, quota/billing và `GEMINI_MODEL`.

### 4. Gắn subdomain

Worker → Settings → Domains & Routes → Add → Custom Domain, nhập **ideaforge.fgassets.id.vn**. Yêu cầu DNS zone **fgassets.id.vn** hiện quản lý qua Cloudflare. Đừng xóa DNS hiện có của Free Games. Sau khi xác nhận, vào https://ideaforge.fgassets.id.vn để kiểm tra.

### 5. Kiểm tra chi phí AI

Xem quota/billing ở Google AI Studio. Worker đã có giới hạn tốc độ xấp xỉ theo Cloudflare location; khi public nên thêm WAF/Turnstile/bảo vệ bot phù hợp.

## Chạy cục bộ (không bắt buộc)

```
git clone https://github.com/Dev-GiaPhu/CREATOR_IDEA.git
cd CREATOR_IDEA
npm install
npm run check
npm run dev
```

Mở http://localhost:8787. Để dùng Gemini tại máy, tạo `.dev.vars` với dòng `GEMINI_API_KEY=...` (đã được .gitignore). Triển khai CLI thay thế: `npx wrangler login`, `npm run deploy`, `npx wrangler secret put GEMINI_API_KEY`.

## Giới hạn minh bạch

**Ý tưởng, GDD và lịch sử hiện lưu trong localStorage của trình duyệt.** Chưa có tài khoản/đồng bộ đa thiết bị. Phải dùng XUẤT SAO LƯU để tránh mất dữ liệu khi xóa cache. Các tính năng AI cần Secret Gemini; phần quay, dịch, thư viện và GDD thủ công vẫn hoạt động khi chưa có key. Xuất PDF dùng hộp thoại in của trình duyệt (Save as PDF).

## Source

- `public/index.html`: UI.
- `public/styles.css`: thiết kế tối đồng bộ màu cam #e45727.
- `public/js/keywords.js`: thuật ngữ EN-VI.
- `public/js/app.js`: roulette, library, GDD.
- `public/js/docx.js`: OOXML export.
- `src/index.js`: Worker API /api/status, /api/idea, /api/gdd, /api/refine, /api/review.
- `tests/core.test.mjs`: kiểm thử.

© FG&UA.

## Sửa lỗi Gemini 404 (21/11/2026)

Model mặc định trong `wrangler.jsonc` và trong Worker đã đổi sang **`gemini-3.8-flash`**. Khi đã kết nối GitHub Builds, hãy chắc chắn deployment của commit mới nhất đã thành công. Kiểm tra `https://<your-domain>/api/status`: `model` phải là `gemini-3.8-flash`. Nếu không, cập nhật Worker thủ công hoặc kiểm tra có đang dùng deployment cũ/biến `GEMINI_MODEL` bị ghi đè không. API key `GEMINI_API_KEY` không cần thay nếu vẫn hợp lệ và được cấp quyền cho model mới. Hạn mức miễn phí/tính phí tùy tài khoản; xem https://aistudio.google.com/docs/pricing trước khi công khai.

## Cập nhật giao diện V1.1.0

Lấy hệ thiết kế từ website cùng hệ sinh thái trong repository `Dev-GiaPhu/FUGA` (base.css, chrome.css, premium.css, motion.css): **nền sáng #f5f2ef, bề mặt #fffdfa, cam #ee6331, header trắng có utility bar đen, hero tối, thẻ bo góc nhẹ, Inter, shadow nhẹ, tương tác hover**. Chuyển chế độ sáng/tối bằng nút **Giao diện** và lưu cục bộ. Vùng ba ô quay cố ý giữ nền tối để tập trung tương tác. Toàn bộ AI, khóa từ, thư viện và GDD giữ nguyên. Hệ CSS tách riêng `public/ecosystem.css` để tránh đụng mã logic. Theme ở `public/js/theme.js`.

Nếu `FGUA` là repository khác với `FUGA`, cần cấp quyền GitHub cho repository đó để kiểm tra và đồng bộ chính xác từng chi tiết còn khác biệt.

## V1.2 — Xử lý AI chậm và mở rộng từ khóa

- 647 từ khóa song ngữ (199 Genre, 234 Mechanic, 214 Design Twist), bộ dữ liệu gốc 50 mục mỗi nhóm giữ nguyên thứ tự cho các dự án cũ.
- Bộ quay tránh lặp lại 18 từ khóa gần nhất trong cùng ô.
- Phân tích AI sử dụng `GEMINI_IDEA_MODEL=gemini-3.5-flash-lite` (tối ưu tốc độ); `GEMINI_MODEL=gemini-3.8-flash` vẫn dành cho GDD. Tất cả chạy qua Worker, Secret không xuất hiện ở frontend.
- `thinkingLevel=low` cho concept, thời gian chờ Worker 30 giây / frontend 37 giây. Khi AI lỗi hoặc quá tải, bản phác thảo **rule-based** xuất hiện ngay và **không bị xóa**, có nhãn phân biệt với kết quả AI. Có nút thử lại và trạng thái thời gian chờ.
- `/api/status` sẽ hiển thị thêm `ideaModel`.
- Nếu Cloudflare đã kết nối repository, cần deploy commit mới và kiểm tra `/api/status`. Nếu dashboard có biến cấu hình `GEMINI_IDEA_MODEL` bị ghi đè, đặt đúng `gemini-3.5-flash-lite` hoặc model bạn thực sự có quyền truy cập. Không cần tạo API key mới khi key hiện tại vẫn dùng được.
- Bản phác thảo theo quy tắc là khung tham khảo (không thay thế khả năng suy luận của AI), có thể lưu/chỉnh sửa khi Gemini không sẵn sàng.

## V1.4.0 — Cinematic Roulette & AI Workspace

- Header và footer gọi sản phẩm chính xác IdeaForge, không dùng chữ FGUA hay FG&UA để đặt tên website.
- Hero khôi phục tiêu đề Ideas are everywhere. và loại bỏ khối trang trí ba hàng phía phải.
- Logo thực: public/logo.png (copy tệp trong Dev-GiaPhu/FUGA/public/logo.png). Repo Dev-GiaPhu/FGUA hiện trả lỗi 404 qua kết nối GitHub; nếu tệp logo ở FGUA khác bản này, cần cấp quyền đọc repo.
- Bộ quay giả lập trục 3D: từ khóa trước/sau, vạch sáng, scan, dừng lệch nhịp và hãm tốc, chốt kết quả.
- Trạng thái AI có bảng tiến trình sinh động (icon, quỹ đạo, sóng, các bước, đồng hồ): phân tích inline; tác vụ GDD có panel nổi.
- Popups trong website thay các hộp thoại nhập/xác nhận gốc cho thao tác thêm, đổi tên, xóa chương, tạo lại GDD và viết lại GDD. Biên tập nội dung bằng textarea và gợi ý.
- Worker thử lại lỗi 503/429 thêm tối đa hai lần theo backoff ngắn, trong tổng thời gian chờ. Nếu vẫn lỗi, hiển thị lỗi rõ ràng và giữ bản phác thảo offline.
- GDD có nội dung được tạo snapshot trước khi AI viết lại toàn bộ; giữ lại bản cũ nếu API không thành công.
- Gemini có thể quá tải hay giới hạn quota; fallback theo quy tắc vẫn dùng được mà không có Gemini.
- Xuất PDF sử dụng hộp thoại in của hệ điều hành, khác với popup nhập/chấp nhận đã thay.

## V1.4.0 — Trục quay 3D, thu gọn AI, trang chủ hệ sinh thái

- 3 ô quay hiện dùng trục 3D 12 mặt tại `public/js/reel-engine.js`, chuyển động thực bằng Web Animations API, nhiều vòng rồi hãm tốc. Không thay chữ ngẫu nhiên liên tục ở vị trí trung tâm nữa. Hỗ trợ Reduced Motion.
- Góc header IdeaForge có liên kết **Free Games** và **Hệ sinh thái**.
- Bảng tiến trình AI có nút thu gọn. Khi thu gọn, ô nhỏ góc dưới phải tiếp tục hiện tiến độ/thời gian và bấm để mở lại. Sau khi hoàn thành hoặc lỗi, ô này vẫn cho phép xem lại kết quả.
- Nếu tạo GDD gặp lỗi Gemini 503 và chưa có chương đã viết, website tạo **11 chương GDD nháp theo quy tắc, không-AI**, có thể chỉnh sửa; không thay thế GDD đang có nội dung.
- Retry Gemini 503 dùng thời gian giãn cách có chút ngẫu nhiên. Có thể khai báo thêm **GEMINI_BACKUP_MODEL** (tùy chọn) để dùng một model dự phòng ở lượt thử cuối sau hai lần 503. **Không cài model dự phòng mặc định** để tránh chi phí ngoài ý muốn; chọn model phù hợp quota/Free Tier nếu muốn bật.
- Trang chủ **fgassets.id.vn** nằm trong `public/ecosystem/`, liệt kê đúng hai website: **Free Games** và **IdeaForge**. Sau này thêm website trong `public/ecosystem/sites.js`, cần xác minh domain trước khi thêm.
- **Trang chủ triển khai bằng Worker tách biệt** `fg-assets-hub` theo `wrangler.ecosystem.jsonc`; không dùng Gemini Secret, không thay Worker Free Games.

### Việc chủ sở hữu cần làm để xuất bản trang chủ tên miền gốc

1. Xem trước trong IdeaForge sau khi deploy: `https://ideaforge.fgassets.id.vn/ecosystem/` (hoặc mở `/ecosystem/` tại hostname Worker hiện tại).
2. Mở Cloudflare → Workers & Pages → Create → chọn Git repository **Dev-GiaPhu/CREATOR_IDEA**.
3. Tạo Worker **fg-assets-hub** ở deployment riêng, branch `main`, cùng thư mục gốc repo. **Deploy command:** `npx wrangler deploy --config wrangler.ecosystem.jsonc`. Không dùng `npm run deploy` mặc định, vì lệnh mặc định là Worker IdeaForge.
4. Trước khi gắn domain, kiểm tra URL `workers.dev` của **fg-assets-hub** có hiển thị trang tổng hợp. 
5. Worker **fg-assets-hub** → Domains & Routes → Add → Custom Domain → nhập **fgassets.id.vn**. Nếu domain gốc đang có website / Worker / DNS record đang phục vụ, cần xem và chuyển tuyến có kiểm soát; **không xóa bản ghi đang hoạt động khi chưa xác định**. Cấu hình trên Cloudflare zone của domain.
6. Free Games ở `freegames.fgassets.id.vn` và IdeaForge ở `ideaforge.fgassets.id.vn` là hai ứng dụng độc lập. Đừng thay đổi domain hoặc code của hai Worker đó.

Cloudflare Worker Hub **không tự triển khai qua commit này**; phải cấu hình Worker thứ hai và custom domain như các bước trên.

### Kiểm tra

```bash
npm run check
npm run dev:hub
npm run deploy:hub
```

Cần Node.js >=20 để chạy CLI cục bộ. Với MacBook chạy macOS cũ, ưu tiên cấu hình Git Integration trực tiếp trên Cloudflare, không cần cài Node.


## V1.4.1 — Fix trang chủ trả Not found

Cloudflare Static Assets mặc định dùng auto-trailing-slash; có thể chuyển /ecosystem/index.html thành /ecosystem/. Worker trước đây không chấp nhận /ecosystem/ nên trả lỗi 404. Bản mới xử lý /, /index.html, /ecosystem, /ecosystem/ và /ecosystem/index.html. File wrangler.ecosystem.jsonc đặt assets.html_handling = none.

**Chú ý:** GitHub commit không tự xuất bản website nếu Cloudflare chưa kết nối Worker fg-assets-hub và domain fgassets.id.vn. Cần mở Cloudflare Workers & Pages và dùng deploy command chính xác: npx wrangler deploy --config wrangler.ecosystem.jsonc. Thử URL workers.dev của fg-assets-hub trước khi gắn domain. Không sửa hoặc thay route của Free Games và IdeaForge.


## FG Assets Hub — Thiết kế danh mục tối giản (21/11/2026)

- Trang chủ `https://fgassets.id.vn/` không còn hero/banner, các khối Giới thiệu/Mở rộng, menu điều hướng, tìm kiếm hay bộ lọc.
- Chỉ hiển thị logo/tên FG Assets, nút chuyển sáng/tối và **danh sách website** dạng thẻ ngang (mỗi thẻ có icon, tên, mô tả ngắn, tên miền và nút truy cập).
- Giữ hệ màu gốc: `#f5f2ef` (sáng), `#101114` (tối), nhấn cam `#ee6331` và chuyển trạng thái nhẹ. Thiết kế responsive và hỗ trợ giảm chuyển động.
- Hai website được lấy từ `public/ecosystem/sites.js`: Free Games và IdeaForge. Khi thêm website sau này, chỉ thêm một mục vào danh sách; giao diện tự tạo thẻ mới.
- Trang chủ vẫn thuộc Worker riêng `fg-assets-hub` (`wrangler.ecosystem.jsonc`), không ảnh hưởng UI/AI/GDD của IdeaForge và không ảnh hưởng Free Games.
- Cần kiểm tra Cloudflare đã deploy commit mới nhất vào Worker **fg-assets-hub**. Nếu được kết nối GitHub đúng nhưng chưa tự cập nhật, deploy lại bằng `npx wrangler deploy --config wrangler.ecosystem.jsonc`. Địa chỉ người dùng nhập chỉ là `fgassets.id.vn`, không cần `/ecosystem/`.


## Trang chủ hệ sinh thái & liên kết thống nhất (21/11/2026)

- Trang chủ `fgassets.id.vn` giữ nguyên bố cục tối giản (logo, tiêu đề, hai website và chuyển sáng/tối), nhưng thẻ website được nâng cấp với preview riêng cho Free Games và IdeaForge, hiệu ứng ánh sáng tinh tế, hover và responsive.
- Các website con chỉ cần **một lối về Hệ sinh thái**. Header IdeaForge chỉ chứa liên kết `https://fgassets.id.vn/`; loại bỏ đường dẫn riêng đến Free Games ở header và footer.
- Free Games (repository `Dev-GiaPhu/FUGA`) cũng có một mục **Hệ sinh thái** ở header, không chèn liên kết IdeaForge riêng. Tên miền gốc tiếp tục dùng Worker `fg-assets-hub` và lệnh deploy `npx wrangler deploy --config wrangler.ecosystem.jsonc`.


## V1.5.0 — Kinetic Prism / Mời cà phê liên thông

- Bộ quay IdeaForge sử dụng trục 3D 14 mặt, tăng tốc, giảm tốc, dừng có nhịp, ánh sáng quét, hiển thị trạng thái KEYWORD LOCKED và thanh tiến độ 3 ô. Từ khóa được chọn trước khi quay, không ảnh hưởng lưu dự án / khóa ô / quay riêng / dịch tiếng Việt. Giảm chuyển động nếu người dùng chọn Reduced Motion.
- Mục Mời cà phê được chuyển từ Free Games sang IdeaForge và FG Assets Hub. Bản gốc: `Dev-GiaPhu/FUGA`, `public/donate/config.json` và `public/donate/qr.png`. Hai bản copy giữ **nguyên byte** cấu hình và QR. Kiểm thử hash Git blob đảm bảo QR và nội dung là bản gốc ở lần đồng bộ này.
- JavaScript từ `public/js/donate.js` của Free Games được dùng lại (cùng đọc config, kiểm tra đường dẫn QR, hiện các trường thông tin, sao chép số tài khoản, nút đóng, click vùng ngoài), chỉ điều chỉnh alt ảnh cho phù hợp toàn hệ sinh thái. CSS được chuyển qua `public/donate/coffee.css` và hỗ trợ sáng/tối của cả hai website.
- Ở IdeaForge, nút cà phê nằm góc dưới bên trái để không che bảng tiến trình AI góc dưới phải. Trang chủ FG Assets dùng góc dưới bên phải.
- Worker Hub cho phép truy cập chính xác bốn tệp donation: `/donate/config.json`, `/donate/qr.png`, `/donate/coffee.css`, `/js/donate.js`, vẫn chặn mọi đường dẫn API/không hợp lệ.
- **Quan trọng**: đây là bản sao dữ liệu nguồn tại commit hiện tại. Nếu ảnh QR hoặc thông tin trên Free Games thay đổi sau này, cần cập nhật hai bản trong `CREATOR_IDEA` để đồng bộ. Không lưu thông tin mật khẩu, mã PIN, OTP vào cấu hình public.


## V1.6.0 — Vertical Flow: sửa lỗi card xoay tại chỗ

- Thay hẳn cơ chế quay trục 3D rotateX() bằng **cuộn card dọc thực sự** dùng translate3d(0, y, 0) trong public/js/reel-engine.js. Mỗi card nằm trên một dải dọc và cả dải dịch chuyển qua vạch chọn.
- buildScrollSequence() xây dựng dải từ khóa trước khi animation, bảo đảm kết quả được chọn cố định đúng vị trí dừng. Từ khóa không bị lựa chọn lại trong lúc hoạt ảnh.
- Chuyển động tăng tốc, trượt nhanh, giảm tốc, dừng hơi nảy và sáng card đích; ba ô dừng lệch nhịp, bảng tiến trình vẫn hoạt động.
- Card hiển thị từ tiếng Anh, nghĩa tiếng Việt và mã số thứ tự, với chất liệu kính graphite và điểm nhấn cam đồng bộ.
- public/reel-v4.css ghi đè CSS cũ; chiều cao hàng và vạch chọn căn chính xác trên desktop/tablet/mobile, có Reduced Motion.
- Không thay đổi tính năng khóa, quay riêng, 647 từ khóa, lưu ý tưởng, phân tích AI, GDD hay Mời cà phê.
- Khi đổi kích thước cửa sổ, bộ quay đang nghỉ căn lại hàng trung tâm.
- Tests mới xác nhận có dải di chuyển bằng translate3d(), không còn rotateX() trong bộ quay và card đích được căn giữa chính xác.


## IdeaForge / FG Assets Hub — Mời cà phê V2
- Hai website dùng đúng một tệp CSS widget giống Free Games (nội dung byte-identical), được nạp sau coffee.css: public/donate/coffee-widget.css.
- Ô cà phê nhỏ sát mép phải dưới header; hover/focus mới bung nhãn Mời cà phê; trên mobile icon giữ nguyên kích thước gọn.
- Nền, màu chữ, thông tin ngân hàng, khung, nút sao chép và overlay popup đều dùng màu riêng theo html[data-theme=dark]. QR vẫn nền trắng để nhận diện chính xác. Hai trang giữ cơ chế chuyển theme hiện có.
- Dữ liệu và QR lấy từ Free Games không thay đổi; AI và GDD không bị ảnh hưởng.


## V1.7.0 — Đồng bộ toàn bộ ba website
- CSS thiết kế dùng chung `public/fg-design-system.css` trùng với `FUGA/public/css/fg-design-system.css`: font Be Vietnam Pro (tiếng Việt, heading italic đậm), bo card 12px, nút 9px, logo vuông 46px, header 80px.
- Mời cà phê có thể kéo thả rồi tự bám cạnh gần nhất (trái/phải/trên/dưới); vị trí lưu riêng trên mỗi origin bằng localStorage, hỗ trợ chuột, cảm ứng, bàn phím Alt + mũi tên. Tập tin `public/js/coffee-dock.js` và CSS widget giống hệt Free Games.
- Trang chủ FG Assets hiển thị thẻ lưới gọn hai cột, mỗi thẻ có ảnh 16:9, icon vuông, mô tả, tên miền và nút truy cập. Nội dung chữ và đường dẫn hiện tại không thay đổi.
- Ảnh bìa có thể bổ sung trong `public/ecosystem/covers/`. Sau khi upload ảnh, đặt `cover:"/ecosystem/covers/<name>.webp"` tương ứng trong `public/ecosystem/sites.js`; nếu không đặt thì giữ hình minh họa cũ, không có ảnh lỗi.
- Worker `fg-assets-hub` được cho phép trả về stylesheet và script kéo thả tại `/fg-design-system.css`, `/js/coffee-dock.js`.
- Không thay phân tích AI, bộ từ khóa, GDD, nội dung mô tả hay dữ liệu QR.


## V1.8.0 — Cross-site audit
- Loại bỏ font nghiêng đại trà: Be Vietnam Pro chữ thẳng ở nội dung, thẻ, brand và footer; chỉ dùng italic hạn chế ở chữ nhấn hero.
- Giao diện Light/Dark trên cả 3 web cùng nhãn hiển thị trạng thái thật: Giao diện sáng hoặc Giao diện tối.
- Chuẩn hóa lề khung 1350px / 36px desktop / 21px tablet / 14px mobile; header 80px desktop / 70px mobile; footer nền #111115, viền và typography đồng bộ nhưng giữ nguyên nội dung riêng.
- Nút Mời cà phê kéo thả giữ nguyên vị trí ô vuông khi đang hover mở rộng (không dùng getBoundingClientRect của nút 161px); tự bám cạnh và lưu vị trí với dock key v4.
- Trong lúc đang phân tích AI vẫn có thể quay từ khóa. Thao tác quay hủy concept request cũ và không cho phản hồi cũ ghi đè vào bộ từ khóa mới. AI GDD độc lập không chặn quay.
- Khi model GDD đang dùng trả 503, Worker có thể chuyển sang model Gemini 3.5 Flash-Lite (đang dùng cho concept) để thử lại; lỗi 503 từ Google vẫn có thể xảy ra, và bản phác thảo không-AI tiếp tục hoạt động.

- Cùng script theme-sync.js với Free Games, dùng cookie fg_ecosystem_theme (chỉ lưu light/dark) trên miền fgassets.id.vn để các trang con nhận cùng lựa chọn sáng/tối sau khi chuyển trang; ở workers.dev vẫn dùng localStorage như cũ.
- Dịch vụ Gemini vẫn có thể trả lỗi 503 độc lập với code; GDD được thử model Flash-Lite dự phòng khi model chính quá tải, concept vẫn có bản nháp offline và nếu quay từ khóa sẽ hủy yêu cầu AI cũ an toàn.


## V1.8.1 — Hero typography + versioned ecosystem footer
- Trang chủ bỏ khẩu hiệu ONE ECOSYSTEM. DISTINCT IDEAS. tại góc phải footer, thay bằng FG&UA V1.8.1.
- Tiêu đề hero IdeaForge và Free Games cùng font Be Vietnam Pro; cùng nét đậm 850, line-height 1.025, letter spacing -.078em; các từ nhấn em nghiêng 800. Kích thước Free Games giữ responsive, không thay nội dung chữ.
- Hai repo dùng cùng tệp fg-design-system.css để tránh lệch kiểu chữ giữa các trang.


## V2.0.0 — GDD đa chương, trình xem và xuất bản đúng trang A4

- AI GDD tách tất cả 11 chương (và chương tùy chỉnh) thành các nhóm tối đa 3 chương, mỗi chương có nội dung dài theo tiểu mục, ví dụ, edge case, MVP và test. Mỗi nhóm được lưu vào dự án ngay khi nhận; lỗi một nhóm không xóa các nhóm khác. Sửa tay trong lúc AI chạy được giữ nguyên, không bị AI ghi đè.
- Tác vụ tạo GDD là background async trong giao diện; không bật global `state.working`, nên vẫn chuyển Forge/Thư viện/Studio, quay từ khóa hoặc chỉnh dự án khác trong lúc đang tạo. Bảng tiến trình cho biết số chương đã hoàn thành. Không thực hiện công việc khi đóng tab.
- AI Review khi tất cả các chương trống chuyển sang đánh giá độ sẵn sàng của mẫu và gợi ý checklist thay vì báo lỗi GDD trống. Khi Gemini lỗi, UI phân biệt rõ checklist không-AI với kết quả AI.
- GDD Studio có chế độ XEM TOÀN BỘ theo A4; trang bìa chứa GAME DESIGN DOCUMENT, tên game, logo tay cầm console mặc định có thể tải hình PNG/JPG/WebP thay thế, trường Người thực hiện/Nhóm/Studio/Phiên bản/Ngày/Liên hệ. Trang bìa không có header, footer, số trang.
- Tất cả trang nội dung A4 có header `GAME DESIGN DOCUMENT - {Tên game}`, footer `Idea Forge - ideaforge.fgassets.id.vn`, số trang phía đối diện; trang nội dung được tự chia theo chiều cao thật của khung A4, không bỏ sót đoạn dài. In/Lưu PDF sử dụng **chính DOM trang đã xem**, không còn template độc lập.
- Word DOCX vẫn là Office Open XML/ZIP thật, được mở rộng thêm trang bìa, ảnh logo PNG (gồm ảnh tải lên), header, footer, số trang động và A4. Markdown/JSON vẫn giữ lựa chọn xuất; JSON/backup giữ metadata bìa.
- `public/js/gdd-workflow.js`, `public/js/gdd-document.js`, `public/gdd-pages.css` mới; kiểm thử hồi quy cho 11 chương, fallback từng nhóm, in A4, bìa, Word và đánh giá GDD trống.
- Chữ ký URL ở footer bản in theo yêu cầu: `ideaforge.fgassets.id.vn`. Tên miền website đang chạy có thể vẫn dùng `ideaforge.fgassets.id.vn`; tên miền in ra không tự động thay đổi DNS.


## Ảnh đại diện 4:3 cho hai card trên trang chủ FG Assets

Hai đường dẫn ảnh đã được cấu hình sẵn: `public/ecosystem/covers/free-games.png` và `public/ecosystem/covers/idea-forge.png`. Chỉ cần tải hai file PNG vào thư mục này từ GitHub, không phải sửa mã nguồn. Thiết kế card dùng tỷ lệ 4:3 và có fallback nếu ảnh chưa tồn tại. Chi tiết tại `public/ecosystem/covers/README.md`.


## V2.1.0 — Sửa lại trang bìa, bản in/PDF và ảnh banner

- **GDD Studio**: bản xem A4 luôn hiển thị ngay trong khu vực chỉnh GDD (trang bìa đầu tiên, sau đó các trang nội dung) và dùng cùng DOM khi xuất PDF. Khung sửa chương là bảng riêng ở dưới, có thể ẩn/hiện. Nội dung A4 tự cập nhật khi nhập.
- **Trang bìa**: logo tay cầm console mặc định ở giữa, GAME DESIGN DOCUMENT to và căn giữa, xuống dòng tên game lớn. Tự điền người thực hiện, nhóm/studio, thành viên dự án, phiên bản, ngày (chỉ khi nhập) và liên hệ. Trang bìa không có header/footer/số trang.
- **Trang nội dung**: header GAME DESIGN DOCUMENT - {Tên game}, footer chỉ có đường kẻ và số trang bên phải. Không có tên website, ngày giờ hay liên kết trang trí tự thêm.
- **PDF**: Không gọi window.print() trên about:blank. Dùng html2canvas và jsPDF cài cố định, chuẩn bị qua npm run vendor, chụp trực tiếp từng trang .gdd-sheet giống bản đang xem. Tải .pdf hoặc mở PDF để in; không có phần ngày giờ/about:blank do trình duyệt tự thêm. PDF dạng ảnh theo trang nên không chọn/copy chữ như file Word.
- **Word**: .docx chỉnh sửa được, bìa có logo và tiêu đề căn giữa cùng thành viên; trang nội dung có header/số trang. Word phụ thuộc trình xem, không bảo đảm pixel-perfect như PDF.
- **Banner IdeaForge**: nút QUẢN LÝ BANNER ngay trên trang tạo ý tưởng; 3 file công khai public/banners/idea-01.png, idea-02.png, idea-03.png. Ảnh chọn trên website lưu IndexedDB cục bộ theo trình duyệt. Muốn mọi người thấy thì tải 3 file lên GitHub FUGA, commit nhánh main. Tỷ lệ banner 1916x821, nền mặc định giữ nếu chưa upload. Xem public/banners/README.md.
- Không đổi từ khóa, nội dung GDD, hệ thống Gemini, Free Games hoặc Hub.
