# FG&UA V17.0 — Hướng dẫn cài đặt và nâng cấp

> Dựa trên Worker V16.2 do người dùng cung cấp. Đây là bản **đa file dùng Wrangler**. Không dán từng file vào ô chỉnh sửa một file của Cloudflare Dashboard: phải triển khai cả thư mục qua Wrangler.
>
> **Trước khi triển khai:** mã đã qua `node --check` và bài kiểm thử mô phỏng; **chưa xác minh trực tiếp** việc quét từng cửa hàng, Facebook Page hoặc Messenger trên tài khoản của bạn. Không thay đổi KV hiện có, không xóa lịch sử bài Facebook.

> **Tài khoản dùng chung và gói tải:** thiết kế, migration, cấu hình Google OAuth/PayOS, hạn mức, phân hạng asset và bước bật bán nằm trong [hướng dẫn tài khoản](docs/PLATFORM_ACCOUNT_SUBSCRIPTIONS_VI.md). Các gói mới mặc định tắt và cần áp dụng migration/cấu hình secret trước khi hoạt động.

## 1. Có gì trong bản này

- Thư viện tài nguyên là website riêng tại `https://assets.fgassets.id.vn/` và xuất hiện trong danh sách website ở `https://fgassets.id.vn/`.
- Trang quản lý nằm ở `https://assets.fgassets.id.vn/quanli`; trang công khai không hiển thị lối vào này. Chủ thư viện có thể thêm hoặc sửa tài nguyên, lấy tên và ảnh từ trang nguồn, đồng bộ gói Drive, duyệt đơn, cấp mã tải 24 giờ và thu hồi mã.
- Ảnh trong trang chi tiết được làm mới từ trang nguồn khi người xem mở mục đó; kết quả được lưu tạm tối đa 6 giờ. Tên, nhãn và trang nguồn có thể chỉnh trực tiếp trong khu vực quản lý, không cần mở bảng tính cũ.
- Các lỗi biểu mẫu và ô đồng ý hiển thị bằng tiếng Việt, cập nhật ngay khi người dùng sửa nội dung.
- Đơn xin sử dụng được lưu trong `FG_CATALOG` với tiền tố riêng `game-assets:v1:`; email và lý do không được trả về API công khai. Dữ liệu đơn tự hết hạn sau 180 ngày và quản trị viên có thể xóa sớm. Tệp được truyền trực tiếp qua website sau khi mã và email khớp; người xin không được cấp liên kết Drive.
- Mã quản lý nằm trong secret `GAME_ASSETS_ADMIN_KEY`. Nếu chưa đặt secret riêng, hệ thống dùng `ADMIN_REFRESH_KEY` làm mã dự phòng.
- Sau khi duyệt, nút Gmail mở thư nháp đã điền sẵn email, nội dung và mã tải. Quản trị viên cần đăng nhập Gmail và bấm Gửi; website không tự gửi thư.
- Trước khi duyệt, tài nguyên cần khớp với một gói trong AssetMap. Worker giữ mã tệp phía máy chủ và chỉ truyền tệp sau khi mã tải còn hạn và Gmail nhập vào khớp với đơn.
- Có thể gắn từng tệp hoặc nhập danh sách riêng một lần. Không đưa danh sách riêng tư lên GitHub hoặc trang công khai.
- Mỗi nguồn Steam, Epic, GOG, itch.io, Unity Asset Store, Fab có file quét riêng; giữ nguyên các chức năng được tách từ V16.2, bao gồm Publisher Giveaway và coupon Unity.
- Danh mục được lưu bằng namespace KV `FG_CATALOG` **giữ tiền tố `catalog:v16:`** để đọc được các bản lưu đã có.
- Trang `/api/catalog-page` tìm kiếm/lọc/sắp xếp trên **toàn bộ danh mục lưu**, chỉ trả **20 nhóm sản phẩm**/trang. Trang 2/3 không quét nguồn.
- Nút cập nhật chuyển lên thanh trạng thái đầu trang. Quét thủ công cần secret mới `ADMIN_REFRESH_KEY`; khi quét mới hiển thị màn hình loading. Chuyển trang chỉ hiển thị trạng thái tải ngay trong danh mục.
- Không có bộ lọc Loại ưu đãi lặp lại ở sidebar; các mục Free, Sale 100%, Sale 1–99%, Demos, Assets và Coupon nằm trong thanh ngang. Sidebar giữ Nền tảng, Loại sản phẩm, Điều kiện bổ sung.
- Ba banner Base64 từ file đã tải lên đã được giải mã thành ảnh PNG riêng trong `public/banner/` và sử dụng như ảnh tĩnh, nên không cần dán lại Base64.
- Cron Facebook mỗi giờ chạy **riêng** với Cron cập nhật mỗi cửa hàng một lần sau 6 giờ. Hai bài tuần vào Chủ nhật lúc 18:05 (Assets) và 19:05 (Games), múi giờ Việt Nam.
- Giữ Messenger và các endpoint cũ; thêm tương thích `/internal/page-weekly` cho Google Apps Script cũ.
- Các file gốc được lưu trong `backup/` để đối chiếu. Để tải tệp qua website, cần thay mã trong dự án Apps Script đang nối AssetMap theo hướng dẫn ở mục 7.

## 2. Cấu trúc file

```text
FGUA-V17/
├─ src/
│  ├─ index.js              ← Router, các endpoint và 4 Cron
│  ├─ config.js             ← Cấu hình, tên nguồn, danh mục
│  ├─ utils.js              ← Chuẩn hóa sản phẩm, giá, nguồn
│  ├─ images.js             ← Ảnh/metadata/chi tiết
│  ├─ catalog.js            ← FG_CATALOG, cập nhật 6 giờ, phân trang
│  ├─ gas.js                ← Kết nối Apps Script và đăng ký Messenger
│  ├─ facebook.js           ← Đăng mỗi giờ, bài tổng hợp tuần, chống trùng
│  ├─ messenger.js          ← Menu, webhook, tin nhắn sản phẩm
│  ├─ security.js           ← Chữ ký Messenger và bảo vệ nội bộ
│  ├─ sources/
│  │  ├─ steam.js
│  │  ├─ epic.js
│  │  ├─ gog.js
│  │  ├─ itch.js
│  │  ├─ unity.js
│  │  └─ fab.js
│  └─ website/
│     ├─ render.js          ← Kết hợp HTML với cấu hình
│     └─ template.js        ← HTML website, chỉnh bố cục tại đây
├─ public/
│  ├─ app.css               ← Giao diện sáng/tối, loading, phân trang
│  ├─ app.js                ← Bộ lọc, tìm kiếm, pagination, nút cập nhật
│  └─ banner/
│     ├─ 1.png
│     ├─ 2.png
│     └─ 3.png
├─ tests/
│  └─ catalog.test.mjs      ← Test 20 card, lọc, cache, Facebook giả lập
├─ backup/
│  ├─ worker_v16_2_original.js
│  └─ Google_Apps_Script_unchanged.gs
├─ wrangler.jsonc           ← Cấu hình Worker, KV, assets và Cron
├─ package.json
├─ dev.vars.example
├─ .gitignore
└─ README_VI.md
```

## 3. Sao lưu trước khi triển khai

1. Trong **Cloudflare Dashboard → Workers & Pages → free-games-messenger**, lưu lại bản Worker đang hoạt động và lịch sử deployments.
2. Trong **Storage & databases → KV**, ghi lại ID của **hai namespace đang sử dụng**: `FG_CATALOG`, `FG_POSTS`. **KHÔNG tạo `FG_POSTS` mới** nếu đã có dữ liệu đăng Facebook, nếu không chương trình sẽ không còn nhìn thấy lịch sử cũ.
3. Ghi lại tên các Secrets hiện có. **Không gửi mã bí mật của bạn vào tin nhắn công khai.**
4. Giữ bản sao của Google Sheet và Google Apps Script. Lượt nâng cấp tải trực tiếp yêu cầu cập nhật mã Apps Script như mục 7.

## 4. Chuẩn bị máy tính

1. Cài **Node.js (bản LTS)** từ https://nodejs.org/. Trên macOS có thể dùng Terminal; Windows dùng PowerShell.
2. Giải nén file ZIP thành thư mục `FGUA-V17`.
3. Mở terminal ngay tại thư mục chứa `package.json`. Ví dụ:

```bash
cd /duong/dan/toi/FGUA-V17
node --version
npm --version
npm install
```

4. Chạy kiểm tra mã:

```bash
npm run check
```

## 5. Liên kết KV **đã có** vào Wrangler

Trong Cloudflare Dashboard, vào **Storage & databases → KV**. Mở namespace FG_CATALOG, sao chép **Namespace ID**; làm tương tự với FG_POSTS. Sau đó mở `wrangler.jsonc` và sửa đúng hai giá trị `id`:

```jsonc
"kv_namespaces": [
  {"binding":"FG_CATALOG","id":"ID_THAT_CUA_NAMESPACE_CATALOG"},
  {"binding":"FG_POSTS","id":"ID_THAT_CUA_NAMESPACE_POSTS"}
]
```

- `binding` là tên biến code sử dụng; phải viết **đúng hoa/thường**.
- `id` là ID namespace do Cloudflare cấp; **không dùng chữ `FG_CATALOG` làm ID**.
- Giữ nguyên tên Worker: `free-games-messenger`. Nếu đổi tên, bạn có thể tạo một Worker khác và Messenger sẽ vẫn trỏ về tên cũ.
- Mã giữ tiền tố dữ liệu `catalog:v16:` và `posted:v16:` để **không đổi tên bản ghi cũ**.

## 6. Đăng nhập Cloudflare và triển khai thử

```bash
npx wrangler login
npx wrangler whoami
npx wrangler dev
```

Địa chỉ thử trên máy thường là `http://127.0.0.1:8787/`. Lưu ý KV ở chế độ dev thường là dữ liệu **cục bộ**, chưa phải danh mục KV thật. Muốn kiểm tra bản lưu hiện tại, dùng bản Worker sau triển khai và endpoint `/health`.

## 7. Thiết lập thư viện, Gmail và mã quản lý

### Mã quản lý

1. Trong Cloudflare, mở **Workers & Pages → free-games-messenger → Settings → Variables and Secrets**.
2. Thêm một biến dạng **Secret** tên `GAME_ASSETS_ADMIN_KEY`; đặt một chuỗi riêng dài và khó đoán. Không đăng mã này trong GitHub hoặc gửi cho người xin tài nguyên.
3. Mở `https://assets.fgassets.id.vn/quanli` và đăng nhập bằng chính mã vừa đặt. Nếu đã dùng `ADMIN_REFRESH_KEY` và chưa đặt mã riêng, mã cũ có thể dùng làm dự phòng.

### Kết nối AssetMap và tải tệp ngay trên website

1. Trong Google Cloud Console, bật **Google Drive API** cho dự án Google Cloud.
2. Tạo một **Service Account** riêng chỉ dùng để đọc gói tài nguyên. Tạo khóa JSON cho tài khoản này và giữ riêng tư; không đưa khóa lên GitHub hoặc gửi trong tin nhắn.
3. Trong Cloudflare, mở **Workers & Pages → free-games-messenger → Settings → Variables and Secrets**. Thêm biến `GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL` với email của Service Account. Thêm secret `GOOGLE_DRIVE_SERVICE_ACCOUNT_PRIVATE_KEY` và dán nguyên phần `private_key` trong file JSON, gồm cả hai dòng `BEGIN PRIVATE KEY` và `END PRIVATE KEY`.
4. Chỉ chia sẻ thư mục riêng chứa các gói cho email Service Account ở quyền **Người xem (Viewer)**. Không bật “Anyone with the link”. Không chia sẻ cả Drive hoặc thư mục rộng hơn cần thiết.
5. Mở dự án Apps Script của AssetMap. Trong **Project Settings → Script properties**, giữ ba thuộc tính hiện có và thêm `FGAS_ASSET_DRIVE_READER_EMAIL` với đúng email Service Account. Dán phiên bản `Code.gs` mới trong `apps/game-assets-drive-bridge/Code.gs` vào trình soạn thảo, lưu rồi triển khai Web app thành phiên bản mới (**Execute as: Me**, **Who has access: Anyone**). Worker chỉ được gọi Apps Script để đồng bộ danh sách; mã duyệt không còn cấp quyền Drive cho người xin.
6. Chạy `installAssetWebsiteSync()` một lần. Hàm tạo trigger **khi sửa dòng** trong tab AssetMap và chạy đồng bộ đầu tiên; không tạo lịch 5 phút. Sau đó mở `/quanli` và bấm **Đồng bộ ngay** để kiểm tra các gói. Lượt đồng bộ sẽ giữ quyền Viewer cho Service Account và xóa các quyền chia sẻ trực tiếp khác trên từng tệp.
7. Khi duyệt, website tạo mã ngẫu nhiên có hạn 24 giờ. Khi thu hồi hoặc từ chối, website hủy mã ngay. Tệp tải xuống qua địa chỉ website sau khi kiểm tra email và mã; trang tải không chuyển người dùng sang Drive.
8. Nếu mã đã được cấp theo luồng cũ, chạy đồng bộ một lần sau khi cập nhật Apps Script để xóa các quyền Drive trực tiếp cũ. Việc thu hồi mã trên website sẽ chặn mọi lượt tải mới; bản tệp đã tải về máy người nhận không thể thu hồi.

### Cập nhật tài nguyên và ảnh

Apps Script hiện có của bạn tiếp tục tự tìm thông tin và cập nhật AssetMap. Website đọc kết quả từ tab này, không hiển thị bảng tính hoặc mã file Drive cho khách truy cập. Khi thêm gói mới, AssetMap cần có tên gói, mã tệp Drive, trang nguồn chính thức và ảnh bìa; website tự nối gói với thư viện hoặc tạo thẻ tài nguyên mới từ các trường đó.

Bạn vẫn có thể chọn một tài nguyên ở mục **Thông tin tài nguyên**, dán trang nguồn chính thức, bấm **Tìm tên và ảnh**, chọn ảnh rồi lưu. Khi mở chi tiết, website tiếp tục làm mới các ảnh có thể đọc từ trang nguồn.

### Gửi email và cấp mã

1. Mở đơn trong trang quản lý và bấm **Duyệt và tạo mã**. Mã ngẫu nhiên hiện một lần và có hiệu lực 24 giờ.
2. Bấm **Mở Gmail để gửi**. Gmail mở thư nháp có sẵn địa chỉ Gmail và mã; kiểm tra nội dung rồi bấm **Gửi**.
3. Người nhận mở tài nguyên, nhập đúng Gmail trong đơn và mã. Website đối chiếu hai giá trị này trước khi truyền tệp; đường dẫn trang tải riêng lẻ không đủ để tải. Hãy không chuyển tiếp mã và Gmail vì người có cả hai có thể dùng lượt tải. Dùng **Thu hồi mã** để chặn lượt tải tiếp theo; **Cấp mã mới** thay mã cũ.

Tệp tải về sau khi đã lưu trên máy có thể được người nhận tự gửi tiếp như mọi tệp thông thường. Website chỉ cho tải trong thời hạn mã còn hiệu lực và sau khi đối chiếu email đã duyệt. Link trang tải không chứa quyền truy cập độc lập; người nhận vẫn có thể chuyển tiếp mã/email hoặc bản tệp đã tải, nên thu hồi mã chỉ chặn những lượt tải tiếp theo.

## 8. Cấu hình Secrets

Nếu triển khai **cùng Worker hiện tại**, Secrets có thể vẫn còn. Kiểm tra chúng trong Dashboard trước khi nhập lại. Khi thiếu hoặc cần thay, dùng:

```bash
npx wrangler secret put VERIFY_TOKEN
npx wrangler secret put APP_SECRET
npx wrangler secret put PAGE_ACCESS_TOKEN
npx wrangler secret put GAS_URL
npx wrangler secret put BRIDGE_SECRET
npx wrangler secret put ADMIN_PSID
npx wrangler secret put ENABLE_PAGE_POSTS
npx wrangler secret put ADMIN_REFRESH_KEY
npx wrangler secret put GAME_ASSETS_ADMIN_KEY
npx wrangler secret put GAME_ASSETS_DRIVE_BRIDGE_URL
npx wrangler secret put GAME_ASSETS_DRIVE_BRIDGE_KEY
npx wrangler secret put GOOGLE_DRIVE_SERVICE_ACCOUNT_PRIVATE_KEY
```

Lệnh sẽ yêu cầu nhập giá trị. Đặt `ENABLE_PAGE_POSTS` bằng chữ thường `true`. `ADMIN_REFRESH_KEY` là **mật khẩu mới, riêng biệt** để sử dụng nút Cập nhật nguồn (không dùng `BRIDGE_SECRET` hoặc token Facebook làm mã cập nhật).

Nếu dùng Dashboard: **Worker → Settings → Variables and Secrets → Add**, nhập đúng tên biến; giữ bí mật như **Secret**. Bạn không phải công khai các giá trị trong code.

## 9. Triển khai vào Worker hiện tại

Từ thư mục dự án:

```bash
npm run deploy
```

Wrangler sẽ đóng gói các module JS, tải `app.js`, `app.css`, **ba banner PNG**, liên kết KV, giữ Worker `free-games-messenger` và tạo tên miền `assets.fgassets.id.vn` theo `wrangler.jsonc`. Bạn không cần tự tạo thêm Worker.

**Cảnh báo:** Triển khai cùng tên có thể cập nhật toàn bộ cấu hình Cron của Worker. Vì thế hãy kiểm tra các Cron sau khi triển khai; lịch cũ `*/10 * * * *` được thay bằng năm lịch mới.

## 10. Lịch chạy tự động

Cloudflare dùng **UTC**, hệ thống nội dung hiển thị giờ Việt Nam UTC+7.

| Cron | Công dụng |
|---|---|
| `0 5,11,17,23 * * *` | Cập nhật danh mục theo lịch, 6 giờ một lần |
| `0 * * * *` | Đăng Facebook mỗi giờ, chọn tối đa 1 sản phẩm đã lưu chưa từng đăng |
| `7,22,37,52 * * * *` | Sửa dần các bài Facebook tiếng Việt cũ |
| `5 11 * * 1` | Chủ nhật **18:05 VN**: bài tổng hợp Asset Sale |
| `5 12 * * 1` | Chủ nhật **19:05 VN**: bài tổng hợp Game Sale |

Cách này tách chức năng: quét cửa hàng **không chạy trước** bài đăng Facebook. Khi một nguồn lỗi/403, dữ liệu cũ đã xác minh vẫn được giữ trong KV.

## 11. Các bước kiểm tra sau triển khai

1. Mở `https://fgassets.id.vn/` và kiểm tra danh sách có **Thư viện tài nguyên**. Bấm vào để tới website riêng.
2. Mở `https://assets.fgassets.id.vn/`. Danh sách cần tải được; chọn một tài nguyên để mở chi tiết, ảnh và hai nút hành động.
3. Thử gửi biểu mẫu khi để trống. Cảnh báo cần hiện bằng tiếng Việt. Sửa lý do lên ít nhất 20 ký tự, chọn mục đích và đánh dấu ô đồng ý; cảnh báo từng ô sẽ tự cập nhật.
4. Mở `https://assets.fgassets.id.vn/quanli`, nhập `GAME_ASSETS_ADMIN_KEY` và kiểm tra danh sách đơn, thông tin tài nguyên cùng trạng thái tệp.
5. Trong khu vực quản lý, nhập danh sách `fgua-asset-download-map.json` một lần. Cột trạng thái cần cho biết các tệp đã được gắn. Không gửi JSON này qua GitHub hoặc đặt trong thư mục website.
6. Để kiểm tra cập nhật ảnh, mở một tài nguyên, xem ảnh qua lại; sau đó đổi trang nguồn trong khu vực quản lý, tìm ảnh và lưu. Tên và ảnh đã chọn được cập nhật ngay; ảnh lấy thêm từ trang nguồn được lưu tạm tối đa 6 giờ.
7. Với một đơn đã gửi, duyệt để tạo mã rồi bấm **Mở Gmail để gửi**. Gmail mở thư nháp; bạn cần tự bấm **Gửi**. Không có bước cấp quyền Gmail API.
8. Kiểm tra `https://freegames.fgassets.id.vn/health` trả về trạng thái Worker. Nếu có trục trặc riêng của Free Games, xem Cloudflare → Worker → Logs; các bước này không cần để vận hành thư viện tài nguyên.

### Kiểm tra riêng lịch Facebook (quản trị)

Endpoint `/api/facebook-status` **không công khai**. Dùng `BRIDGE_SECRET` ở terminal:

```bash
curl -H "Authorization: Bearer GIA_TRI_BRIDGE_SECRET_CUA_BAN" \
  "https://free-games-messenger.robloxphu113.workers.dev/api/facebook-status"
```

Không đăng hoặc chụp hình lệnh có chứa secret của bạn.

## 11. Tìm file để chỉnh sửa

- **Giao diện HTML:** `src/website/template.js`.
- **CSS:** `public/css/base.css`, `chrome.css`, `catalog.css`, `content.css`, `responsive.css`, `enhancements.css`; `public/app.css` nạp stylesheet theo thứ tự.
- **JavaScript website:** `public/js/state.js`, `helpers.js`, `products.js`, `filters.js`, `posters.js`, `cards.js`, `render.js`, `catalog.js`, `events.js`; `public/app.js` là entrypoint.
- **Sản phẩm:** `src/utils/offers.js`; giá `src/utils/pricing.js`; URL `src/utils/urls.js`; HTML `src/utils/html.js`; tiện ích `src/utils/base.js`; HTTP/cache `src/utils/http.js`.
- **Ảnh:** `src/images/hero.js`, `covers.js`, `proxy.js`, `details.js`.
- **Facebook:** `src/facebook/publisher.js`, `hourly.js`, `weekly.js`, `status.js`.
- **Messenger:** `src/messenger/api.js`, `menu.js`, `commands.js`, `cards.js`, `handlers.js`, `webhook.js`.
- **Nguồn:** `src/sources/[tên nền tảng].js`; **danh mục/KV:** `src/catalog.js`; **Worker router:** `src/index.js`; **Cron/binding:** `wrangler.jsonc`.

Mỗi lần sửa code, chạy `npm run check`, sau đó `npm run deploy`. Không phải copy tất cả các file thủ công vào một editor Worker.

## 12. Lỗi thường gặp

**KV trả `MISSING`:** kiểm tra Namespace ID và tên binding trong `wrangler.jsonc`, xác nhận triển khai đúng tài khoản/Worker.

**Cập nhật nguồn báo `403` kèm `Cần mã quản trị`:** tạo/đặt secret `ADMIN_REFRESH_KEY` và nhập đúng khi bấm nút.

**Steam/Epic HTTP 403:** cửa hàng từ chối yêu cầu tại thời điểm quét. Mã không thể cam kết vượt qua hạn chế của nhà cung cấp; sẽ giữ danh sách đã lưu, hiển thị lỗi nguồn. Không tự bịa giá hay ưu đãi.

**Cửa hàng có ít Sale:** mã quét cũ còn giới hạn nguồn/endpoint và quy tắc chỉ giữ khuyến mãi có giá được xác minh. Bản refactor giữ các hàm đó; **chưa có kiểm chứng mọi sản phẩm đang sale từ cả sáu cửa hàng**.

**Facebook không đăng đúng một bài mỗi giờ:** kiểm tra Secret `ENABLE_PAGE_POSTS=true`, `PAGE_ACCESS_TOKEN`, binding `FG_POSTS`, Cron, quyền Page và `/api/facebook-status`. Không có bài nếu không có ứng viên Sale/Free hợp lệ, tất cả đã đăng hoặc Facebook từ chối.

**Chống trùng:** lịch sử KV và kiểm tra bài cũ giúp hạn chế trùng. KV không có giao dịch khóa nguyên tử, nên **không bảo đảm tuyệt đối** không trùng trong trường hợp hai tiến trình chạy cạnh tranh. Để bảo đảm chính xác một lần ở mọi trường hợp cần cơ chế giao dịch/khóa đồng thời (ví dụ Durable Objects hoặc D1), phải thiết lập thêm.

**Danh mục trắng:** mở `/api/catalog-status` xem `readyStores` và từng nguồn. KV có nhưng chưa từng quét dữ liệu không có nghĩa KV chứa sản phẩm.

## 13. Khôi phục bản trước nếu có vấn đề

Sử dụng bản code V16.2 ở thư mục `backup/`, hoặc chọn deployment đã lưu trước trong Cloudflare Dashboard. Không xóa namespace `FG_CATALOG`/`FG_POSTS` khi quay lại bản cũ; như vậy lịch sử bài đăng vẫn được giữ.

---

**Giới hạn kiểm thử đã thực hiện:** kiểm tra cú pháp Node.js, kiểm thử tự động 20 card, tìm kiếm theo loại, KV dùng lại, giữ chu kỳ 6h trên bản lưu, đăng ưu tiên Sale 100% và không tạo bài thứ hai trong cùng một giờ qua dữ liệu giả lập. Chưa thử trực tiếp các API cửa hàng, giao diện trên nhiều trình duyệt, Messenger Page hoặc Facebook Page thật trên tài khoản của bạn.

> **Bổ sung sau khi đối chiếu tài liệu Cloudflare 2026:** Cron Cloudflare dùng Chủ nhật = `1`, không dùng `0`. Bản hướng dẫn này đã sửa đồng bộ `wrangler.jsonc` và `src/index.js`; `keep_vars: true` giữ biến thường do Dashboard thiết lập khi triển khai. Xem thêm `CAI_DAT_TUNG_BUOC.md`.


## 14. Kiểm tra và triển khai từ GitHub

Repository có hai workflow:
- **FGUA CI:** tự chạy kiểm thử và kiểm tra cú pháp khi push hoặc tạo Pull Request.
- **Deploy Cloudflare Worker:** chạy thủ công trong tab Actions sau khi thêm hai GitHub Actions Secrets:
  - `CLOUDFLARE_API_TOKEN`: API Token Cloudflare có quyền triển khai Workers và đọc binding KV.
  - `CLOUDFLARE_ACCOUNT_ID`: Account ID chứa Worker `free-games-messenger`.

Sau khi thêm Secrets: mở **GitHub → Actions → Deploy Cloudflare Worker → Run workflow**. Workflow chạy `npm run check` trước và chỉ triển khai khi kiểm thử thành công. Không đưa API Token vào source code hoặc commit.

Các entrypoint cũ `src/index.js`, `src/utils.js`, `src/images.js`, `src/facebook.js`, `src/messenger.js` vẫn được giữ làm file điều phối/export để các import hiện tại không phải đổi hàng loạt.


### Bảo vệ nhịp đăng Facebook

- Worker deploy và truy cập website không gọi Facebook publish.
- Cron hourly ở đầu mỗi giờ UTC; riêng Chủ nhật 18:00 và 19:00 giờ Việt Nam nhường chỗ cho bản tin lúc 18:05 và 19:05.
- Tất cả thao tác tạo bài mới dùng KV `facebook:last-create-attempt:v1`, chặn lần tạo bài tiếp theo dưới 60 phút kể cả lệnh quản trị và tác vụ nội bộ.
- Nếu Graph API lỗi sau khi đã bắt đầu gửi, không tự gửi lại trong 60 phút nhằm tránh bài trùng. Theo dõi `/api/facebook-status` bằng khóa quản trị.
- KV không có compare-and-swap, nên không thể bảo đảm chống trùng tuyệt đối khi nhiều tiến trình cùng thực hiện trong đúng một mili-giây. Không thêm lệnh đăng bài tự động khi deploy.

## 15. FreeGames và bản sửa mô tả Facebook tiếng Việt

- **FreeGames** là tên trang web tại `https://freegames.fgassets.id.vn/`. **FGAssets** là tên miền/hệ sinh thái chung, không phải tên website này. `FG&UA Vxx.xx` chỉ hiển thị như mã phiên bản kỹ thuật ở cuối trang.
- Đăng bài Facebook mới yêu cầu **mô tả cụ thể về sản phẩm**, lấy từ thông tin mô tả của cửa hàng. Nếu mô tả chưa phải tiếng Việt, Worker dùng binding AI của Cloudflare Workers AI (`@cf/meta/m2m100-1.2b`) để dịch và lưu cache trong `FG_CATALOG` trong tối đa 60 ngày. Không tự tạo câu giới thiệu chung từ tên game.
- Thêm binding trong Wrangler: `"ai":{"binding":"AI"}`. Kiểm tra `/health` trả `descriptionTranslationConfigured:true`; tài khoản Cloudflare phải hỗ trợ Workers AI. Dịch AI có hạn mức miễn phí và có thể phát sinh chi phí nếu vượt định mức ở tài khoản trả phí. Xem Dashboard Workers AI để giám sát.
- Khi cửa hàng không cung cấp mô tả đáng tin cậy hoặc AI không dịch được, hệ thống **bỏ qua sản phẩm** trong lượt đăng thay vì tạo mô tả giả. Điều này có thể làm giảm số bài đăng tự động.
- Tác vụ `7,22,37,52 * * * *` kiểm tra tối đa 8 bài Facebook cũ mỗi 15 phút và cố gắng đưa mô tả tiếng Việt lên ngay sau tên sản phẩm. Không tạo bài mới, không xóa bài, không thay ảnh.
- Meta có thể không cho phép chỉnh sửa một số bài có ảnh; chúng được đánh dấu `REVIEW`, không ghi giả là thành công. Bài thiếu thông tin xác thực được đánh dấu `PENDING` và thử lại ở chu kỳ sau.
- Quản trị viên có thể xem `/api/facebook-status` bằng `BRIDGE_SECRET` hoặc dùng Messenger quản trị `SYNC_OLD_POSTS`; có thể yêu cầu lượt sửa riêng bằng `POST /internal/facebook-repair` (xác thực `BRIDGE_SECRET`, body `{"maxEdits":8}`).

## 16. Thay logo FreeGames bằng ảnh tải lên GitHub

1. Mở repository `Dev-GiaPhu/FUGA`, chọn thư mục **public** → **Add file** → **Upload files**.
2. Tải lên ảnh đúng tên **`logo.png`** (chữ thường) để GitHub lưu tại `public/logo.png`, rồi commit lên nhánh `main`. Nên dùng PNG nền trong suốt.
3. Khi commit vào `main`, GitHub Actions triển khai Cloudflare Worker như các lần trước. Không cần chỉnh mã HTML/CSS.
4. Ảnh `public/logo.png` sẽ thay khối chữ `FG.` trong header; phần tên **FreeGames** vẫn hiện ở bên cạnh. Ảnh cũng làm favicon của website.
5. Trước khi ảnh tồn tại hoặc nếu ảnh tải lỗi, website giữ khối chữ `FG.`. Ảnh tự co theo tỷ lệ, tối đa 52px cao trên desktop và 44px trên mobile, không cắt ảnh.
6. Đổi logo trong tương lai: thay lại đúng file `public/logo.png`, commit lên `main`. URL có mã phiên bản khi deploy mới nên tránh cache ảnh cũ.
7. Kiểm tra file: `https://freegames.fgassets.id.vn/logo.png`. Không dùng URL `raw.githubusercontent.com`, cũng không đặt ảnh vào `src/`.

## 17. Lịch cập nhật nguồn cố định và dữ liệu Sale của Epic (2026-11)

- **Bốn khung giờ cố định mỗi ngày theo Việt Nam:** `00:00`, `06:00`, `12:00`, `15:00`. Cron Cloudflare sử dụng UTC: `0,2,4,6,8,10 5,8,17,23 * * *`. Cloudflare nhận một cron duy nhất và xử lý lần lượt sáu nguồn theo phút `00/02/04/06/08/10` trong từng khung giờ, để tránh giới hạn subrequest của Workers Free.
- Trong mỗi khung: Epic vào phút 00; Steam 02; GOG 04; itch.io 06; Unity 08; Fab 10. Mọi nguồn đều được cập nhật **bốn lần/ngày** với thời điểm cố định. Cron truyền `force:true, scheduled:true`: một lần người dùng tự bấm cập nhật KHÔNG làm lùi, bỏ qua hay thay đổi lịch này.
- Lịch đăng Facebook (mỗi giờ), lịch đồng bộ bài Facebook cũ (15 phút/lần) và hai khung đăng tổng hợp hằng tuần **giữ nguyên**. Việc triển khai Worker không tự đăng Facebook.
- Epic có hai nguồn dữ liệu: **Epic public freeGamesPromotions** dùng cho game miễn phí/giảm 100% và một phần ưu đãi; **EGData public search v2** dùng để khám phá Sale trả phí theo vùng `country=VN`. Nguồn EGData là nhà tổng hợp độc lập, **không phải API do Epic vận hành**. Không cần đăng nhập Epic hay lưu API key trên frontend.
- Chỉ nhận Sale khi `offerType=BASE_GAME`, có đường dẫn sản phẩm hợp lệ, cặp giá gốc/giá giảm nhất quán, vùng VN, bản ghi giá không quá 4 ngày và thời gian khuyến mãi còn hiệu lực. Bỏ qua dữ liệu lỗi, hết hạn, giá thiếu hoặc không chứng minh được còn Sale. Hiển thị **EGData · tham khảo, kiểm tra tại Epic** trên thẻ sản phẩm lấy giá từ EGData.
- Có thể kiểm tra từng nguồn đọc-only qua GitHub Actions `Read-only storefront Sale probes`; nguồn Epic có mục `sale-market-VN` riêng. Nếu dữ liệu từ EGData không truy cập được, Worker giữ bản đã lưu khi còn hợp lệ thay vì tự tạo giá.
- Cron Triggers của Cloudflare có thể cần tối đa 15 phút để đồng bộ sau khi triển khai. Bản cập nhật đầu tiên có thể thực hiện thủ công bằng quản trị viên; thao tác này không tác động đến bốn khung giờ đã thiết lập.

## 18. Danh mục cuộn tải tiếp và độ bao phủ nguồn

- Website FreeGames **tự động tải thêm sản phẩm** khi đến gần cuối danh mục. API `/api/catalog-page` vẫn trả tối đa 20 **sản phẩm đã nhóm** mỗi lần để tải nhẹ; trang sẽ nối liên tục từng lượt cho đến khi hết số sản phẩm đã lưu. Có nút `Tải thêm sản phẩm` hỗ trợ bàn phím / trình duyệt không có IntersectionObserver. Đổi bộ lọc hoặc tìm kiếm bắt đầu lại từ trang đầu; nếu bản lưu thay đổi giữa lúc cuộn, trang tự tải lại để tránh trùng/thiếu sản phẩm.
- Bốn số thống kê ở đầu trang hiển thị dạng **số lượng đã lập chỉ mục +** (ví dụ `250+`). Dấu `+` biểu thị **tối thiểu đã tìm được**, không phải số lượng toàn bộ của cửa hàng. Không hiển thị số ước lượng như số chính xác.
- Giới hạn nguồn đã được mở rộng: Steam Sale và Demo tối đa 6 trang/50 sản phẩm, Steam game miễn phí thường trực tối đa 4 trang/80 sản phẩm, GOG Sale tối đa 12 trang/48 và Free tối đa 6 trang/48, itch.io game miễn phí, Sale, demo và asset tối đa 5 trang/nguồn; Unity Free và Sale tối đa 5 trang/danh mục. Mỗi nguồn vẫn lọc sản phẩm hợp lệ và chỉ đăng giá giảm khi đối chiếu được.
- **Khác biệt quan trọng:** vô hạn cuộn của website là vô hạn *theo số sản phẩm có trong KV*. Các nền tảng như itch.io có lượng sản phẩm rất lớn; không thể nói rằng hệ thống đã quét **toàn bộ** kho hàng của tất cả cửa hàng. Các API, vùng giá, chống bot và giới hạn Cloudflare vẫn quyết định mức bao phủ thực tế. Không lấy bừa các sản phẩm chưa xác minh để tăng chỉ số.
- Để tránh nguồn không cập nhật được do **giới hạn Workers Free 50 yêu cầu ngoài / lần gọi**, mỗi lượt itch.io ưu tiên thêm trang listing nhưng chỉ xác minh chi tiết tối đa 7 sản phẩm Sale game và 7 asset; Fab giới hạn tối đa 12 lượt xác minh Free, 14 Sale, 9 Free thường trực. Các lượt xác minh bổ sung cho giá gốc được giới hạn 3 trên các nguồn này. Worker trả dữ liệu đã thu được thay vì quét quá giới hạn rồi mất kết quả.
- **Giữ nguyên** lịch quét cố định `00:00, 06:00, 12:00, 15:00` giờ Việt Nam cùng các phút lệch nguồn đã thiết lập. Làm mới thủ công không thay lịch này. Toàn bộ cron và cách đăng bài Facebook không thay đổi.

## 19. Thanh lọc cuộn riêng, Fab API và Donate Coffee

### Cuộn sidebar bộ lọc
- Thanh bộ lọc được giữ cố định tương đối khi xem sản phẩm; nếu cao hơn màn hình, vùng sidebar có thanh cuộn độc lập. Dùng chuột, trackpad hoặc bàn phím trong khu vực này để thấy toàn bộ các nền tảng, loại sản phẩm, điều kiện và nút Xóa bộ lọc. Trên màn hình hẹp bộ lọc vẫn có vùng cuộn riêng thay vì bị cắt.

### Tăng độ bao phủ Fab
- Kết hợp trang danh mục chính thức với **giao diện tìm kiếm công khai chỉ đọc của Fab** tại `https://www.fab.com/i/listings/search`; API có phân trang `cursors.next`. Mỗi phiên quét lưu cursor theo loại feed trong KV để phiên tiếp theo tiếp tục từ vị trí cũ, không tự dời lịch quét.
- Kết quả FREE chỉ được đưa vào khi **trường `isFree` thực sự là `true`**. Vì Fab có thể trả cả sản phẩm trả phí khi query sử dụng `is_free=1`, không được suy diễn toàn bộ kết quả là miễn phí.
- Kết quả Sale chỉ được đưa vào khi có `isDiscounted===true` **và** kiểm chứng được giá gốc, giá giảm và phần trăm trên chính trang sản phẩm Fab; giữ quét HTML Sale hiện tại làm nguồn bổ sung/fallback.
- Để tăng số sản phẩm được tìm thấy qua các khung quét, các phiên định kỳ giữ lại các sản phẩm Fab vừa xác minh: Sale không quá 36 giờ; sản phẩm miễn phí không quá 72 giờ. Các mục đã hết hạn hoặc không còn bằng chứng hợp lệ không được giữ vô thời hạn.
- Không yêu cầu đăng nhập hoặc truy cập thư viện người dùng; không có thao tác thêm vào giỏ hàng hay mua hàng. Dữ liệu hiển thị vẫn phụ thuộc vào API công khai và giới hạn Worker. Không cam kết toàn bộ kho Fab được lập chỉ mục ngay trong một lần.

### Donate Coffee từ GitHub
- Nút **Mời cà phê** nằm ở góc dưới bên phải, mở panel chứa QR và các thông tin thanh toán đã được chủ website chủ động công khai.
- Cấu hình: `public/donate/config.json`. Ảnh QR tải lên `public/donate/qr.png`. Trong cấu hình có `enabled`, `displayName`, `bankName`, `accountHolder`, `accountNumber`, `message`, `qrImage`. Khi chưa cấu hình, panel hiển thị thông báo đang cập nhật.
- Sau khi tải QR và chỉnh JSON, chỉ cần commit vào `main`; GitHub Actions triển khai tệp công khai. Xem hướng dẫn chi tiết trong `public/donate/README.md`.
- **Không đặt thông tin đăng nhập, mật khẩu, mã xác thực, số thẻ hay dữ liệu riêng tư trong JSON này**. QR và các trường được điền sẽ công khai với mọi khách truy cập. Tính năng chỉ trình bày thông tin chuyển khoản, không tự xử lý thanh toán.

### Lịch hệ thống
- Không chỉnh cron cập nhật nguồn cố định theo giờ Việt Nam: **00:00 / 06:00 / 12:00 / 15:00** và các phút xử lý riêng theo nguồn.
- Không chỉnh lịch đăng Facebook hoặc lịch xử lý Messenger.
