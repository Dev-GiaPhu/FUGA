# FG Platform — Đặc tả sản phẩm và trạng thái phát triển

Cập nhật 03/12/2026 (UTC+7). Trạng thái: **bản thiết kế đang lấy yêu cầu, chưa duyệt**. Đây là tài liệu sản phẩm công khai, không phải nhật ký hội thoại, Rules nội bộ hoặc kho bí mật. Cập nhật khi có quyết định, tiến độ hoặc bằng chứng mới trong từng lượt làm việc liên quan. Không sao chép prompt, dữ liệu riêng tư, khóa, mã MFA hoặc lịch sử chat vào repository công khai.

## 1. Phạm vi và yêu cầu đã được ghi nhận

- Repository Dev-GiaPhu/FUGA; mã Platform tại apps/platform; nhánh làm việc feature/fg-platform. Không merge main, sửa ứng dụng cũ hoặc tạo tên miền khi chưa có phê duyệt.
- Trang chính duy nhất https://fgassets.id.vn/; IdeaForge https://ideaforge.fgassets.id.vn/. Giữ các tên miền đang vận hành. https://platform-preview.fgassets.id.vn/ chỉ là môi trường thử nghiệm đang tồn tại. Q006 đã chốt bốn tên sản phẩm và hostname mục tiêu trong thiết kế; xem bảng Q006. Chưa xác minh xung đột hoặc cấp phép triển khai DNS/route.
- Nền tảng phục vụ cộng đồng phát triển game; người dùng từng yêu cầu điểm danh, tích/tiêu điểm, minigame, kho Asset từ Sheet, đăng game miễn phí hoặc có giá, video giới thiệu và nội dung Creator; quyền quản trị và quyền lợi Premium. Mục tiêu sản phẩm đã được người dùng xác nhận ở Q001; Q002 đã được làm rõ và điều chỉnh bởi Q003: hệ sinh thái gồm các website chuyên biệt thay vì một Platform nhiều tab, cùng tài khoản/hồ sơ dùng chung theo định hướng. Q004 xác nhận không có website/trang học tập hoặc thư viện tài liệu chuyên biệt; tài liệu do người dùng chia sẻ trong diễn đàn hoặc dưới dạng tài nguyên game. Q005 xác nhận Asset Store là website riêng, độc lập với Game Store sinh viên; dùng chung tài khoản và quyền sở hữu theo định hướng. Q006 xác nhận tên ngắn theo chức năng và bốn hostname mục tiêu. Q007 xác nhận khách được xem/tham khảo nội dung công khai không cần tài khoản, thao tác tương tác/nghiệp vụ phải đăng nhập; yêu cầu tối ưu hiệu năng và bảo mật. Q008 chọn Discord, Google và GitHub làm ba phương thức đăng ký/đăng nhập thành viên. Q009 xác nhận mọi thành viên đều có quyền gửi game phát hành, không giới hạn sinh viên; có gói miễn phí và các bậc trả phí mở rộng tính năng. Q010 xác nhận cấp thành viên dùng chung toàn hệ sinh thái. Q011 chọn ba cấp: một miễn phí, hai trả phí. Q012 chọn ưu tiên quyền lợi nội dung, Free không bị cố tình giới hạn chức năng, Plus ưu đãi và nâng cấp nhẹ, Pro ưu đãi cao hơn và các hệ thống chi tiết/mạnh hơn. Tên Free/Plus/Pro được dùng trong thiết kế; quyền lợi định lượng chưa chốt. Q013 yêu cầu đa nền tảng; Q014 ban đầu chọn liên kết phát hành bên ngoài và không lưu bản build tại FG. Sau khi người dùng yêu cầu tải game trực tiếp từ Thư viện FG (Q016) và chọn mô hình lưu trữ kết hợp theo từng game (Q017), Q014 được điều chỉnh: game đủ điều kiện có thể lưu tại kho riêng do FG quản lý để cấp tải từ FG; game không đủ điều kiện dùng nguồn lưu trữ/phát hành bên ngoài đã xác minh. Liên kết ngoài vẫn là phương án dự phòng; không còn áp dụng lệnh cấm lưu build tuyệt đối cho mọi game. Nhà cung cấp, quota, chi phí và chính sách duy trì file chưa chốt. Q015 chọn hỗ trợ mua game bằng tiền hoặc điểm tại FG nếu có cơ chế giao quyền hợp lệ được xác minh; giao dịch thật chưa được kích hoạt. Sitemap, phạm vi từng bản phát hành và thứ tự ưu tiên cụ thể chưa chốt.
- Tự động đồng bộ dữ liệu Asset mới từ Google Sheets; chỉ công khai liên kết nguồn và nội dung có quyền công khai; không phân phối trái phép.
- Tinh gọn menu, không trùng tab/nút, không hiển thị chức năng chưa khả dụng như đang hoạt động. Chất lượng từng luồng quan trọng hơn số lượng trang.
- Minigame có gameplay thực sự, đồ họa, âm thanh, phản hồi điều khiển, khả năng chơi lại. Card gọn, mở panel khi chọn. Đánh giá người dùng: 2/10; chưa được nghiệm thu. Overclock 21 phải có luật blackjack với dealer; triển khai hiện tại là luyện tập không cược điểm. Không dùng kết quả ngẫu nhiên để phân phối điểm có giá trị đổi hàng.
- Admin có môi trường test không mất điểm/không giới hạn lượt, không gây biến động số dư thật; vẫn giữ bảo mật và giới hạn tài nguyên.
- Chi phí mục tiêu 0 VND/tháng, không tự kích hoạt gói trả phí hoặc overage. Nạp tiền mua các gói mở rộng là yêu cầu mục tiêu được tái xác nhận ở Q001; cơ chế nạp, giá, quyền lợi, chi trả và việc kích hoạt tiền thật chưa chốt hoặc được phép bật ở preview.
- Tăng phiên bản sản phẩm khi phát hành thay đổi chức năng; tài liệu thay đổi không tự tạo release. Không coi test kỹ thuật là nghiệm thu UX.

## 2. Mốc đã kiểm chứng

HEAD mã sản phẩm trước commit tài liệu: 2b7426b4b9405391a931cb015e1dc6cbd337f9b9, 02/12/2026 09:20:24 UTC+7, test(arcade): exercise actual upgraded game panels in browser and capture screenshots. Diff HEAD chỉ thêm kiểm thử trình duyệt trong apps/platform/scripts/browser-smoke.mjs. Phiên bản package 1.0.0-preview.8.
- CI 4/4: https://github.com/Dev-GiaPhu/FUGA/actions/runs/46794283280.
- Release tag fg-platform-preview-20261202-023107: https://github.com/Dev-GiaPhu/FUGA/actions/runs/46795666586. Log 02/12/2026 09:32 UTC+7: 39 Asset, 0 game công khai, API công cộng đạt. Không suy ra số lượng hiện tại từ số liệu lịch sử.
- Mã hiện có: đăng nhập/MFA, điểm/ledger, kho game và asset, Creator, cộng đồng, portfolio, đội nhóm, Game Jam, Premium, Admin, Arcade. Có kiểm thử mô phỏng và browser tự động; chưa có nghiệm thu toàn bộ bằng tài khoản thật.
- Arcade preview.8: Firewall Defense, Snake Run, Compile Reels, Bug Hunter, Packet Builder, Overclock 21, Tile Shift, Light Grid. Cơ chế đã viết; chất lượng bị người dùng đánh giá 2/10. Không phát hành thêm game chỉ để tăng số lượng.
- Hạ tầng preview: Cloudflare Workers Free + SQLite Durable Object; Supabase Free private storage, giới hạn ZIP 16 MiB và mỗi bucket 300 MiB trong app; Google Sheets service account read-only; Resend và Google OAuth đã cấu hình nhưng cần xác minh luồng thật. Alarm 15 phút cho sync và backup mỗi 24h nếu đến hạn. Không bật R2, Stream, thanh toán thật, payout hoặc scanner chưa cấu hình.
- Chưa hỗ trợ chạy WebGL upload trực tiếp; chưa có nghiệm thu scanner, khôi phục backup thực tế, chịu tải, kiểm toán bảo mật, SSO hoàn chỉnh. Chưa xác minh chi phí hóa đơn.
- Tài liệu kỹ thuật liên quan: README.md, OWNER_SETUP.md, WORKER_SETUP.md, RELEASE_CHECK.md. Một số phần lịch sử cũ còn nói R2/cron; không áp dụng lại hướng dẫn cũ thay cho cấu hình Free hiện hành.
- Quy trình phát hành hiện có: CI đúng HEAD đạt bốn job, owner push tag fg-platform-preview-* để kích hoạt workflow. Không phát hành ở lượt thiết kế. Máy Mac Big Sur cũ không chạy Wrangler/esbuild hiện hành; không yêu cầu cài lại hay clone lồng.

## 3. Tham chiếu sản phẩm (nghiên cứu ngày 03/12/2026, không phải quyết định đã duyệt)

| Nguồn | Điều nên học | Điều không sao chép |
|---|---|---|
| [itch.io](https://itch.io/docs/creators/getting-started.amp) và [thiết kế trang dự án](https://itch.io/docs/creators/design) | Trang game tập trung nội dung thật, quyền tùy biến Creator, quản lý dự án và devlog | Không sao chép thương hiệu, không tự bật bán hàng |
| [Steamworks — Tags](https://partner.steamgames.com/doc/store/tags) | Khám phá theo thể loại/tag, thông tin tương thích và ưu tiên nội dung | Không tạo bảng xếp hạng giả, không mô phỏng quy mô Steam |
| [Fab — khám phá và tải asset](https://dev.epicgames.com/documentation/en-us/fab/purchasing-and-downloading-assets-in-fab) | Tìm kiếm, lọc và phân biệt từng listing; metadata, giấy phép rõ ràng | Không sao chép nội dung độc quyền, không tự suy diễn metadata còn thiếu |
| [CrazyGames — tiêu chuẩn chất lượng](https://docs.crazygames.com/requirements/quality/) và [gameplay](https://docs.crazygames.com/requirements/gameplay/) | Vào game nhanh, điều khiển rõ, hình ảnh/âm thanh nhất quán, thích nghi thiết bị, QA trải nghiệm | Không coi game chạy được là game hay; không clone asset hoặc IP |

Các nguồn trên là tài liệu chính thức đã tra cứu, không phải kết quả kiểm thử trực tiếp mọi trang hoặc tài khoản của các dịch vụ.

## 4. Thiết kế cần chốt

Không chốt công nghệ, theme, domain, sitemap hoặc quy mô kinh tế trước khi xác định mục tiêu sản phẩm. Đặc tả sẽ bao gồm: đối tượng, hành trình, phạm vi từng trang, sitemap và route, wireframe desktop/mobile, hệ thống thiết kế, trạng thái loading/empty/error, quyền và mô hình dữ liệu, các game với luật và tiêu chí trải nghiệm, kinh tế, điều kiện phát hành, migration/rollback.

### Q001 — Mục tiêu chính của nền tảng (ĐÃ TRẢ LỜI E — 03/12/2026)

Khi người dùng truy cập Platform, hành động quan trọng nhất nên là gì?
- A. Khám phá, tải và đăng game/asset (marketplace + creator, tham chiếu itch.io/Fab).
- B. Tích điểm, nhận quyền lợi và chơi game (trung tâm thành viên, marketplace là nơi sử dụng điểm).
- C. Kết nối sinh viên/nhà phát triển, xây dựng dự án và hồ sơ (cộng đồng sáng tạo, kho tài nguyên và arcade là bổ trợ).
- D. Kết hợp cả ba nhưng cần chỉ định một mục tiêu ưu tiên rõ ràng.
- E. Khác/chưa quyết định, mô tả tự do.
**Kết quả Q001 (yêu cầu trực tiếp, không phải xác nhận tính năng đã xây):** Xây dựng hệ sinh thái tương tự Steam nhưng tích hợp kho asset và trung tâm kết nối nhà phát triển game, người chơi game, sinh viên. Sinh viên có nơi tham khảo tài nguyên, tài liệu, diễn đàn, tìm asset và tạo portfolio game cá nhân. Có các chương trình nhỏ như ví dụ gift asset hàng tuần, tích điểm đổi asset, nạp tiền mua gói mở rộng và có khả năng mở rộng sau này. Không giản lược thành cửa hàng, website điểm danh hoặc trang minigame độc lập. Gift hàng tuần là ví dụ chương trình được nêu, lịch và quyền nhận chưa chốt.

**Phân tích thiết kế (đề xuất chưa duyệt):** Các nhu cầu có thể được quy về khám phá game/tài nguyên, học tập, kết nối cộng đồng, xây dựng hồ sơ dự án, và quyền lợi thành viên. Đây là các trụ cột chức năng, chưa phải tên menu hay quyết định tạo trang hoặc tên miền. Portfolio dùng để giới thiệu game của sinh viên; vai trò, quyền công khai, cách liên kết nhóm/dự án và phân phối game vẫn cần xác định. Giữ nguyên các dịch vụ đang chạy; không tự đổi tên miền. Không bật thanh toán thật ở bước thiết kế.

### Q002 — Tổ chức trải nghiệm hệ sinh thái (ĐÃ TRẢ LỜI C — 03/12/2026)

Hệ sinh thái nên được tổ chức thế nào để tránh quá nhiều tab rời rạc?
- A. Một Platform tích hợp: giữ FG Assets là website chính; từ đó mở một không gian thống nhất chứa game, asset, học tập, cộng đồng, hồ sơ và quyền lợi. Các website hiện có vẫn là ứng dụng riêng liên kết với Platform.
- B. Mô hình Hub: FG Assets là cổng điều hướng giữa các khu vực chuyên biệt; mỗi khu vực có trải nghiệm riêng, hướng tới tài khoản và hồ sơ chung; không nhất thiết là tên miền riêng.
- C. Kết hợp: một Platform thống nhất cho game, asset, cộng đồng, học tập và portfolio; các công cụ chuyên biệt đang có như IdeaForge và Free Games duy trì ứng dụng riêng, được liên kết theo nhu cầu. Thiết kế điều hướng chi tiết sẽ chốt ở câu sau.
- D. Khác/chưa quyết định, mô tả tự do.

Các phương án chỉ mô tả tổ chức sản phẩm, không phê duyệt tên miền, thay đổi website chính, công nghệ, đăng nhập liên thông hay triển khai.

**Kết quả Q002 (lịch sử):** chọn C, mô hình kết hợp. FG Assets giữ vai trò Hub/trang chính; IdeaForge và Free Games tiếp tục là ứng dụng chuyên biệt; lúc đó phương án đề xuất là Platform tích hợp game, asset, cộng đồng, học tập, portfolio và quyền lợi. **Đính chính bởi Q003:** không dùng Platform nhiều tab làm kiến trúc trải nghiệm mục tiêu; các khu vực là website chuyên biệt, có hồ sơ tài khoản dùng chung. Phần Hub, các ứng dụng hiện có và định hướng tài khoản dùng chung vẫn giữ. SSO chưa hoàn thiện. Không suy ra tên miền production, cách tách backend, nhánh Git hoặc quyền thay đổi website cũ.

### Q003 — Điều hướng chính của Platform (ĐÃ TRẢ LỜI D — 03/12/2026)

Mục tiêu: giảm tab, không làm trùng chức năng, mỗi nhóm có hành trình rõ ràng. Chọn cấu trúc điều hướng cấp cao (tên nhãn và bố cục chỉ là đề xuất):
- A. 5 mục: Khám phá | Game | Asset | Học tập | Cộng đồng. Khám phá là tổng quan bên trong Platform, không thay thế trang chủ FG Assets. Portfolio, thư viện và Creator Studio nằm trong menu tài khoản; Gift Asset, điểm, Arcade và gói mở rộng nằm trong trung tâm quyền lợi truy cập từ thanh công cụ.
- B. 4 mục: Cửa hàng (Game + Asset) | Học tập | Cộng đồng | Quyền lợi. Trang tổng quan không có tab riêng; hồ sơ, thư viện và Creator Studio nằm trong menu tài khoản.
- C. 3 mục: Khám phá (Game, Asset, tài liệu) | Cộng đồng (diễn đàn, dự án, hồ sơ công khai) | Không gian của tôi (portfolio, thư viện, sáng tạo, quyền lợi). Tìm kiếm toàn hệ thống và bộ lọc điều hướng theo nội dung.
- D. Khác/chưa quyết định, mô tả tự do.

Mọi phương án đều giữ truy cập vào toàn bộ nhóm nhu cầu Q001; phân cấp trang con và tài khoản không đồng nghĩa xóa chức năng. Quản trị chỉ hiển thị cho người có quyền. IdeaForge và Free Games mở qua bộ chuyển ứng dụng, không tạo thêm tab chức năng trùng. Chưa chốt route, tên miền, thứ tự trang, wireframe, cách phát hành hoặc phạm vi triển khai. Đề xuất A trước đó không được chọn.

**Kết quả Q003 (yêu cầu trực tiếp):** chia từng nhóm chức năng thành website chuyên biệt như IdeaForge hay Free Games, không phải chia các tab trong một website Platform. Ví dụ: một website diễn đàn có feed bài đăng như Facebook; một website minigame, tích điểm và điểm danh; một website cửa hàng game do sinh viên đăng tải. Mỗi tài khoản có profile tùy chỉnh như portfolio cá nhân, không nhất thiết là website riêng. Đây là điều chỉnh mô hình Q002, không phải yêu cầu tạo nhánh Git hoặc subdomain ngay.

| Khu vực | Vai trò | Trạng thái thiết kế |
|---|---|---|
| FG Assets | Hub/trang chủ hiện có | Giữ nguyên |
| IdeaForge | Công cụ sáng tạo/GDD hiện có | Giữ nguyên |
| Free Games | Khám phá game miễn phí hiện có | Giữ nguyên; phân biệt với cửa hàng game sinh viên |
| Cộng đồng | Feed bài đăng, thảo luận kiểu mạng xã hội | Website riêng theo Q003; chi tiết chưa chốt |
| Minigame và quyền lợi | Minigame, tích điểm, điểm danh | Website riêng theo Q003; Gift Asset và gói mở rộng là nhu cầu liên quan, vị trí cụ thể chưa chốt |
| Cửa hàng game sinh viên | Đăng tải, khám phá game của sinh viên | Website riêng theo Q003; quyền đăng, phân phối, giá và quy trình duyệt chưa chốt |
| Profile/Portfolio | Hồ sơ tùy chỉnh gắn với tài khoản, trưng bày game | Không bắt buộc website riêng; quyền riêng tư và URL chưa chốt |
| Kho Asset | Tìm kiếm tài nguyên phát triển game, bao gồm tài liệu phù hợp dưới dạng asset | Website riêng theo Q005, độc lập với Game Store |
| Tài liệu | Người dùng tự chia sẻ tài liệu trên diễn đàn hoặc dưới dạng asset game | Q004: không tạo website/trang tài liệu hay học tập riêng |

Các nhãn trong bảng Q003 mô tả chức năng; tên thương hiệu và hostname mục tiêu được chốt sau tại Q006. Đề xuất dùng chung xác thực, dữ liệu và ledger an toàn để giảm trùng lặp; tách trải nghiệm không đồng nghĩa tách vật lý mọi dịch vụ. Chưa chọn cách triển khai.

### Q004 — Kho Asset và tài liệu học tập (ĐÃ TRẢ LỜI D — 03/12/2026)

Nên đặt kho Asset và tài liệu học tập ở đâu trong hệ sinh thái website chuyên biệt?
- A. Hai website riêng: kho Asset để tìm kiếm, xem giấy phép, tải/nhận tài nguyên; khu học tập để tra cứu tài liệu, tutorial và lộ trình học.
- B. Một website tài nguyên chung: Asset và tài liệu học tập là hai khu vực chính trong cùng website, có tìm kiếm chung; Cộng đồng và Game Store vẫn là website riêng. Đây là đề xuất để giảm số website có nội dung gần nhau.
- C. Kho Asset là website riêng; tài liệu học tập nằm trong website Cộng đồng như khu chia sẻ kiến thức, bài hướng dẫn và danh mục tài liệu.
- D. Khác/chưa quyết định, mô tả tự do.

Q004 chỉ chốt vị trí chức năng. Không tự quyết định tên miền, giá, quyền truy cập, cơ chế cấp phép, hoặc xóa chức năng đã có.

**Kết quả Q004:** chọn D. Không có trang tài liệu/học tập riêng. Tài liệu là nội dung do người dùng tự đăng trên diễn đàn hoặc được cung cấp dưới dạng asset game. Không lập một hệ thống khóa học, lộ trình học hay thư viện tài liệu độc lập như các đề xuất trước. Nhu cầu chia sẻ kiến thức Q001 vẫn được giữ, nhưng thực hiện thông qua nội dung cộng đồng và tài nguyên; không mặc định thêm tab tài liệu riêng. Tại thời điểm Q004, vị trí kho Asset chưa chốt; xem quyết định Q005 tiếp theo.

### Q005 — Vị trí kho Asset (ĐÃ TRẢ LỜI A — 03/12/2026)

Kho Asset từ Google Sheets, tài nguyên do hệ sinh thái cung cấp và các tài nguyên phù hợp do Creator chia sẻ (nếu được phép sau này) nên nằm ở đâu?
- A. Website Asset Store riêng, độc lập với website Game Store sinh viên; có trải nghiệm tìm kiếm tài nguyên và dùng chung tài khoản/quyền sở hữu. Đề xuất này phù hợp nguyên tắc website chuyên biệt của Q003.
- B. Một website cửa hàng chung cho game sinh viên và Asset; hai khu vực danh mục rõ ràng, dùng chung trải nghiệm tìm kiếm/thư viện. Cộng đồng và minigame vẫn là website riêng.
- C. Khác/chưa quyết định, mô tả tự do.

Chỉ chốt cách phân chia website. Chưa chốt nguồn hàng nào ngoài Sheet, quyền bán/đăng tải, giá, giấy phép, URL, tên thương hiệu, nơi phát Gift Asset hay cơ chế đổi điểm. Không tạo tên miền hoặc sửa code.

**Kết quả Q005:** chọn A. Asset Store là một website chuyên biệt, tách Game Store sinh viên. Hai cửa hàng có giao diện và tìm kiếm phù hợp từng loại nội dung, hướng tới dùng chung tài khoản và quyền sở hữu. Không lập trang học tập riêng; tài liệu tiếp tục là nội dung cộng đồng hoặc asset theo Q004. Tổng thể có Hub và hai website hiện có (IdeaForge, Free Games), bốn website chức năng mới (Cộng đồng, Minigame/Quyền lợi, Game Store, Asset Store); profile/portfolio gắn tài khoản, không bắt buộc website riêng. Đây là phân chia sản phẩm, không phải quyết định số Worker, số repository hoặc tên miền.

### Q006 — Tên và tên miền của bốn website mới (ĐÃ TRẢ LỜI A — 03/12/2026)

Để tránh tự đặt tên miền sai yêu cầu như trước, cần chủ dự án chọn quy ước đặt tên. Giữ nguyên fgassets.id.vn, IdeaForge và Free Games; không đổi hoặc tạo DNS trong giai đoạn thiết kế.
- A. Tên ngắn mô tả chức năng: Community — community.fgassets.id.vn; Arcade — arcade.fgassets.id.vn; Game Store — games.fgassets.id.vn; Asset Store — assets.fgassets.id.vn.
- B. Tên sản phẩm riêng có bản sắc như IdeaForge: người dùng tự đặt hoặc giao AI đề xuất tên từng website, sau đó duyệt từng tên và tên miền.
- C. Chưa chốt tên: tiếp tục đặc tả chức năng với nhãn mô tả tạm thời, chốt tên/tên miền trước khi triển khai.
- D. Phương án khác, có thể nhập trực tiếp tên thương hiệu và tên miền muốn dùng.

Các tên và hostname ở A chỉ là đề xuất, chưa kiểm tra khả năng sử dụng hay xung đột với cấu hình hiện có. Chọn A là chốt hướng đặt tên thiết kế, không tự cấp quyền tạo DNS, route hay deploy. Với B, AI chỉ đề xuất, không tự chốt.

**Kết quả Q006:** chọn A. Tên và hostname mục tiêu trong thiết kế:

| Website | Hostname mục tiêu |
|---|---|
| Community | community.fgassets.id.vn |
| Arcade | arcade.fgassets.id.vn |
| Game Store | games.fgassets.id.vn |
| Asset Store | assets.fgassets.id.vn |

Giữ nguyên fgassets.id.vn, IdeaForge và Free Games. Đây là lựa chọn thiết kế của người dùng, chưa phải cấu hình DNS đã tạo hoặc xác nhận hostname không xung đột. Không tự tạo route, đổi domain preview, xóa dữ liệu hoặc deploy. Cần kiểm tra registry hostname, cấu hình Cloudflare, OAuth callback, CORS, phân quyền và phương án chuyển đổi trước khi triển khai.

### Q007 — Quyền truy cập khi chưa đăng nhập (ĐÃ TRẢ LỜI A — 03/12/2026)

Đã có định hướng một tài khoản dùng chung, không hỏi lại quyết định đó. Cần chốt khách chưa đăng nhập được sử dụng hệ sinh thái đến mức nào:
- A. Công khai khám phá: xem bài đăng công khai, profile công khai, danh mục và chi tiết game/asset không cần tài khoản; đăng nhập khi đăng bài, bình luận, theo dõi, phát hành, nhận/mua/tải nội dung cần quyền, điểm danh, đổi thưởng hoặc sử dụng tính năng Arcade có điểm. Trò luyện tập không thưởng có thể cho khách chơi nếu phù hợp. Đề xuất A vì giảm rào cản tiếp cận, giữ quyền tài khoản cho thao tác cá nhân.
- B. Cửa hàng công khai, Community và Arcade chỉ mở sau đăng nhập; profile công khai theo lựa chọn của chủ hồ sơ.
- C. Toàn bộ bốn website yêu cầu đăng nhập trước khi sử dụng; chỉ có trang giới thiệu công khai.
- D. Khác/chưa quyết định, mô tả riêng quyền khách theo từng website.

Không suy ra quyền tải asset miễn phí, quyền chơi game miễn phí, quyền riêng tư chi tiết, xác minh sinh viên hoặc thay đổi cơ chế đăng nhập hiện có từ Q007; các nội dung đó cần đặc tả riêng. Không có dữ liệu cá nhân, bài đăng riêng tư hoặc nội dung chưa được phép công khai hiển thị cho khách.

**Kết quả Q007:** chọn A, kèm yêu cầu tối ưu nhất có thể và bảo mật. Khách được duyệt, tìm kiếm, xem và tham khảo nội dung công khai; các thao tác tương tác/nghiệp vụ phải đăng nhập. Bao gồm đăng bài, bình luận, reaction, theo dõi, chỉnh profile, phát hành, nhận sản phẩm, mua/đổi thưởng, điểm danh và bắt đầu minigame tích điểm. Không hiểu từ 'thao tác' là cấm điều hướng/tìm kiếm/bộ lọc công khai. Không mặc định mở chơi thử cho khách, tải file trực tiếp hay nhắn tin khi chưa xác định chính sách cụ thể; yêu cầu bổ sung này ưu tiên hơn ví dụ luyện tập công khai ở phương án A ban đầu. Không thay đổi các quyền đang vận hành ở website cũ trong lượt thiết kế.

**Yêu cầu bảo mật và hiệu năng — chi tiết kỹ thuật đề xuất để nghiệm thu, chưa triển khai:** kiểm tra xác thực và quyền sở hữu tại backend cho mọi thao tác bảo vệ, không chỉ ẩn nút UI; từ chối mặc định, kiểm soát quyền theo tài nguyên, chống CSRF/XSS/IDOR, giới hạn tần suất và chống lạm dụng, quản lý session an toàn và thu hồi, MFA cho quản trị, không lưu khóa bí mật ở frontend, chỉ trả trường dữ liệu công khai; cache riêng dữ liệu công khai, không cache thông tin cá nhân/số dư giữa người dùng; phân trang, lazy-load ảnh và tải module theo nhu cầu. Kiểm thử khách gọi API trực tiếp, người dùng truy cập tài nguyên người khác, hết hạn/thu hồi session, chuyển website, cache và mobile. Các biện pháp cụ thể phải đối chiếu kiến trúc hiện tại và hạn mức Free, chưa tuyên bố đã an toàn hay tối ưu.

### Q008 — Cách đăng ký và đăng nhập tài khoản chung (ĐÃ TRẢ LỜI D — 03/12/2026)

Đã chốt một tài khoản dùng chung cho hệ sinh thái mới. Người dùng nên có các phương thức đăng ký/đăng nhập nào?
- A. Email và mật khẩu + Google: xác minh email đối với tài khoản đăng ký email, hỗ trợ khôi phục mật khẩu; Google là phương thức thuận tiện thay thế. Một tài khoản/hồ sơ chung, không tự gộp tài khoản chỉ vì trùng email. Đề xuất A vì hệ thống preview đã có mã email/password, Resend, Google OAuth và MFA admin; cần nghiệm thu thực tế và thiết kế SSO an toàn.
- B. Chỉ Google: giảm thao tác đăng ký và quản lý mật khẩu cho thành viên; có phương án khôi phục và quản trị an toàn riêng.
- C. Chỉ email và mật khẩu: không phụ thuộc Google, xác minh email, khôi phục mật khẩu an toàn.
- D. Khác/chưa quyết định, mô tả tự do.

Q008 chỉ quyết định phương thức đăng ký/đăng nhập cho thành viên. Không tự chọn hostname dịch vụ xác thực, chính sách xác minh sinh viên, cấp quyền admin, cấu hình OAuth mới, loại token/session, phí dịch vụ hoặc phương án migration. Mọi lựa chọn vẫn phải đáp ứng Q007, giữ MFA quản trị, phân quyền backend và không yêu cầu đăng nhập để xem nội dung công khai.

**Kết quả Q008:** chọn D, Discord + Google + GitHub. Đây là ba phương thức đăng ký/đăng nhập thành viên được yêu cầu cho hệ sinh thái đích; không đưa email/mật khẩu thành phương thức đăng ký mới mặc định. Người dùng chỉ cần một hồ sơ FG và có thể đăng nhập qua phương thức đã liên kết. Không tự gộp hồ sơ bằng email hoặc tên hiển thị; đề xuất liên kết thêm nhà cung cấp sau khi xác thực tài khoản FG hiện tại và xác minh sở hữu tài khoản bên ngoài, có luồng hủy liên kết/khôi phục an toàn. Chỉ yêu cầu quyền OAuth tối thiểu; không xin quyền đọc server Discord, repository riêng tư hoặc dữ liệu không liên quan để đăng nhập. Giữ MFA và cơ chế quản trị an toàn riêng; không xóa phương thức đăng nhập cũ, tài khoản, điểm, thư viện hoặc khóa truy cập hiện tại trước khi có phương án chuyển đổi. Discord và GitHub chưa được triển khai hoặc cấu hình; Google đã có trong preview nhưng chưa nghiệm thu luồng SSO mới. Chi tiết OAuth/OIDC, state, PKCE khi phù hợp, định danh theo nhà cung cấp, session, callback, phục hồi và hạn mức dịch vụ phải kiểm chứng khi thiết kế kỹ thuật; không tự đặt hostname xác thực hoặc tạo ứng dụng OAuth ở giai đoạn này.

### Q009 — Đối tượng được phát hành game (ĐÃ TRẢ LỜI A — 03/12/2026)

Game Store định hướng giới thiệu game sinh viên nhưng hệ sinh thái cũng phục vụ nhà phát triển và người chơi. Ai có thể gửi game để phát hành?
- A. Mọi thành viên đã xác thực được gửi game, không cần chứng minh là sinh viên; có nhãn sinh viên/indie nếu có căn cứ, quy trình xét duyệt trước công khai. Đề xuất A để giảm rào cản và vẫn kiểm soát nội dung.
- B. Chỉ sinh viên đã được xác minh mới được gửi game; người dùng khác có thể xem và chơi/mua theo quyền. Cách xác minh sinh viên phải thiết kế riêng, không tự thu giấy tờ nhạy cảm.
- C. Mọi thành viên được gửi yêu cầu trở thành Creator; chỉ Creator được duyệt mới có quyền gửi game. Sinh viên và nhà phát triển độc lập đều có thể đăng ký.
- D. Khác/chưa quyết định, mô tả tự do.

Q009 chỉ chốt đối tượng có quyền gửi game, không đồng nghĩa tự động công khai game, quyền bán, xác minh danh tính tài chính, cách upload/host, kiểm tra mã độc hay chính sách trả tiền. Các điều này sẽ được đặc tả riêng. Không cấp quyền Creator hoặc Admin thực tế trong lượt thiết kế.

**Kết quả Q009:** chọn A. Mọi thành viên đã đăng nhập đều có thể gửi game để phát hành, không yêu cầu xác minh sinh viên hoặc mua gói trả phí mới được quyền gửi game. Giữ xét duyệt trước công khai theo phương án A. Người dùng bổ sung yêu cầu có gói miễn phí và các bậc trả phí để mở rộng tính năng. Phân biệt quyền gửi game cơ bản với quyền lợi mở rộng, quyền bán sản phẩm và xác minh giao dịch tài chính. Không coi gói trả phí là quyền bỏ qua kiểm duyệt, bảo mật hoặc bản quyền. Phạm vi áp dụng được xác định tiếp tại Q010; số bậc, tên gói, giá, chu kỳ, quota, quyền lợi và cơ chế mua/đổi bằng điểm chưa chốt; không tự đặt. Không bật thu tiền thật ở giai đoạn thiết kế. Yêu cầu hạ tầng không phát sinh chi phí tự động vẫn giữ; phải tính khả năng cung cấp quyền lợi thực tế trước khi bán.

### Q010 — Phạm vi các gói thành viên (ĐÃ TRẢ LỜI A — 03/12/2026)

Nên tổ chức các gói miễn phí/trả phí theo toàn bộ hệ sinh thái hay theo từng website? Ví dụ Free/Plus/Pro chỉ là nhãn minh họa, chưa duyệt tên hoặc số bậc.
- A. Gói dùng chung toàn hệ sinh thái: một cấp thành viên mở quyền lợi tương ứng tại Community, Arcade, Game Store, Asset Store và các ứng dụng hiện có nếu sau này được phê duyệt tích hợp. Một nơi quản lý gói, không mua lại cùng quyền lợi ở từng website. Đề xuất A vì đơn giản và nhất quán với tài khoản chung.
- B. Gói riêng theo website: ví dụ gói Creator dành cho Game Store, gói Asset Store và gói Community độc lập; người dùng chỉ mua quyền lợi nơi họ cần.
- C. Kết hợp: một gói thành viên chung với quyền lợi cơ bản toàn hệ sinh thái, kèm các gói mở rộng chuyên biệt tùy nhu cầu Creator/Asset hoặc tính năng khác. Không thu phí trùng quyền lợi; quản lý chung trên tài khoản. Chưa chốt gói cộng thêm hoặc danh mục quyền lợi.
- D. Khác/chưa quyết định, mô tả tự do.

Q010 chỉ xác định phạm vi áp dụng gói. Dù chọn phương án nào, thành viên miễn phí vẫn được gửi game theo Q009, bảo mật/kiểm duyệt không phụ thuộc việc trả tiền. Cần đặc tả quyền lợi theo bậc, giới hạn tài nguyên có căn cứ, chi phí duy trì, giá/chu kỳ, chính sách hết hạn/hạ cấp và phương thức thanh toán ở bước sau; không áp đặt quota hoặc giá từ ví dụ, không tự bật dịch vụ trả phí hoặc sửa các website cũ.

**Kết quả Q010:** chọn A. Một hệ thống cấp thành viên dùng chung toàn hệ sinh thái. Mỗi tài khoản có một cấp đang hiệu lực, quyền lợi tương ứng được áp dụng tại Community, Arcade, Game Store, Asset Store; IdeaForge và Free Games tích hợp sau khi có thiết kế và phê duyệt cụ thể, không tự sửa các website hiện có. Không tạo gói thuê bao độc lập cho từng website. Quản lý cấp thành viên tập trung; đề xuất quyền lợi kiểm tra phía máy chủ và dữ liệu cấp thành viên có nguồn sự thật duy nhất. Không suy ra gói thành viên bao gồm miễn phí tất cả game/asset trả phí, hoặc tự chọn thanh toán định kỳ. Giao dịch mua sản phẩm và gói thành viên là hai nghiệp vụ riêng. Giữ Q009 về quyền gửi game của thành viên miễn phí; quyền lợi có thật, không bán tính năng chưa hoạt động. Số bậc được chốt tiếp tại Q011; tên thương hiệu chính thức, giá, thời hạn và quyền lợi chưa chốt.

### Q011 — Số cấp thành viên (ĐÃ TRẢ LỜI B — 03/12/2026)

Chọn số bậc cho gói thành viên dùng chung toàn hệ sinh thái. Nhãn dưới đây là tên minh họa, không phải tên thương hiệu đã duyệt.
- A. Hai cấp: Free, Premium. Một bậc miễn phí và một bậc trả phí, dễ hiểu nhưng ít phân hóa quyền lợi.
- B. Ba cấp: Free, Plus, Pro. Một bậc miễn phí và hai bậc trả phí; đề xuất B vì phù hợp nhu cầu sinh viên và nhà phát triển, đủ phân tầng mà chưa tạo quá nhiều gói.
- C. Bốn cấp: Free, Basic, Plus, Pro. Một bậc miễn phí và ba bậc trả phí, phân hóa quyền lợi sâu hơn nhưng phức tạp hơn để vận hành và cân bằng.
- D. Phương án khác/chưa quyết định, có thể nhập số cấp hoặc tên mong muốn.

Q011 chỉ chốt số cấp (và tên nếu người dùng nêu rõ); các tên minh họa, quyền lợi, giá, thời hạn, phương thức thanh toán, hạn mức tài nguyên chưa duyệt. Không triển khai dịch vụ trả phí, thanh toán thật hoặc quyền lợi vượt hạ tầng Free chưa được đánh giá. Không chia cấp theo quyền bảo mật hay cho phép bỏ qua kiểm duyệt.

**Kết quả Q011:** chọn B, ba cấp thành viên gồm một miễn phí và hai trả phí. Dùng Free, Plus, Pro làm nhãn thiết kế tạm thời theo phương án được chọn; tên chính thức chưa xác nhận riêng. Chưa chốt giá, chu kỳ, định mức hoặc danh mục quyền lợi. Thành viên Free vẫn được gửi game xét duyệt theo Q009. Cả ba cấp dùng chung toàn hệ sinh thái theo Q010.

### Q012 — Nguyên tắc phân bổ quyền lợi ba cấp (ĐÃ TRẢ LỜI B, KÈM BỔ SUNG — 03/12/2026)

Cần chốt giá trị của hai cấp trả phí trước khi thiết kế giá, quota và điều kiện vận hành. Ba phương án dưới đây là hướng sản phẩm, không phải bảng quyền lợi cam kết hoặc tính năng đã hoàn thành.
- A. Ưu tiên công cụ và tùy chỉnh: Free có trải nghiệm cơ bản hoàn chỉnh (đăng bài, portfolio, gửi game, nhận/đổi tài nguyên theo quyền, Arcade). Plus bổ sung tùy chỉnh hồ sơ, phân tích cá nhân và công cụ tiện ích; Pro mở rộng công cụ Creator, quản lý dự án, thống kê chuyên sâu, hạn mức tài nguyên nếu hạ tầng đáp ứng. Không nhân điểm, không tạo lợi thế cạnh tranh/đổi thưởng theo cấp.
- B. Ưu tiên quyền lợi nội dung: ngoài nền tảng Free, Plus và Pro có các quyền lợi Asset/Gift định kỳ, ưu đãi sản phẩm hoặc phần thưởng cố định khác nhau, chỉ đối với tài nguyên có quyền phân phối và ngân sách bảo đảm. Công cụ nâng cao là bổ trợ. Không bán lượt may rủi, không cam kết tài nguyên chưa sở hữu hoặc chuyển đổi điểm thành tiền.
- C. Kết hợp công cụ, tùy chỉnh và quyền lợi nội dung (đề xuất): Free giữ đủ tính năng cơ bản; Plus có tùy chỉnh/tiện ích nâng cao và quyền lợi Asset có căn cứ; Pro có thêm công cụ Creator, phân tích chuyên sâu, quản lý dự án và quyền lợi nội dung cao hơn nếu đủ nguồn lực. Các quyền lợi định kỳ/ưu đãi phải được xác định cụ thể, có bản quyền, giới hạn chi phí và không làm giảm quyền của Free. Không nhân điểm, không tăng lợi thế trong minigame bằng tiền hoặc gắn thưởng giá trị với ngẫu nhiên.
- D. Khác/chưa quyết định; mô tả quyền lợi mong muốn, có thể nêu rõ những gì phải miễn phí.

Q012 chỉ chốt hướng phân bổ giá trị gói. Không áp đặt giá, số lượng asset/gift, dung lượng, số project, lượt AI, tỷ lệ ưu đãi, tần suất thưởng hoặc phát hành. Không tự sửa IdeaForge/Free Games, không thay cơ chế thanh toán, không cho gói trả phí bỏ qua kiểm duyệt. Sau khi xác định hướng, cần đặc tả từng chức năng và lập bảng quyền lợi chi tiết có thể kiểm thử, kiểm tra chi phí/hạn mức và chính sách khi hết hạn trước khi mở bán.

**Kết quả Q012:** chọn B, nhưng ghi chú làm rõ mong muốn Free vẫn không giới hạn gì; Plus có ưu đãi và nâng cấp nhẹ; Pro có các gói ưu đãi cao hơn, các hệ thống chi tiết và mạnh hơn. Người dùng chưa chắc về chi tiết quyền lợi. Ghi nhận đầy đủ phần bổ sung, không giản lược thành phương án B thuần nội dung, cũng không tự chuyển sang C. Không cố tình khóa, cắt giảm hay đặt hạn mức tùy tiện lên chức năng cốt lõi của Free để ép nâng cấp. Plus và Pro tạo giá trị bổ sung; Pro cung cấp năng lực chuyên sâu hơn chứ không chỉ thay đổi giao diện/badge. Nguyên tắc không giới hạn là yêu cầu sản phẩm; chưa thể cam kết tài nguyên vật lý vô hạn, miễn phí toàn bộ hàng hóa trả phí hoặc không có kiểm soát chống spam, gian lận, bảo mật và giới hạn dịch vụ. Các giới hạn kỹ thuật thực sự cần thiết phải có căn cứ, minh bạch, và không dùng làm giới hạn thương mại giả tạo. Không thay đổi yêu cầu chi phí hạ tầng 0 VND/tháng và không tự bật dịch vụ trả phí.

**Minh họa phân tầng — đề xuất chưa duyệt:**
| Khu vực | Free | Plus | Pro |
|---|---|---|---|
| Community | Đăng bài, thảo luận, kết nối | Tùy chỉnh/tiện ích nhẹ bổ sung | Công cụ quản lý, thống kê nội dung chi tiết hơn |
| Profile/Portfolio | Tạo hồ sơ, trưng bày dự án, tùy chỉnh cơ bản | Thêm tùy chọn trình bày | Bố cục linh hoạt, phân tích lượt xem nếu triển khai an toàn |
| Game Store | Gửi game, quản lý game, cập nhật và xem số liệu thiết yếu | Thêm tiện ích và ưu đãi hợp lệ | Công cụ Creator và phân tích sản phẩm chuyên sâu |
| Asset Store | Khám phá, nhận asset miễn phí và đổi/mua theo điều kiện | Ưu đãi, quyền lợi asset bổ sung | Gói ưu đãi/asset giá trị cao hơn nếu có quyền phân phối và nguồn lực |
| Arcade | Chơi, điểm danh, tích điểm theo luật chung | Tiện ích hoặc trang trí bổ sung | Thống kê và tùy chỉnh nâng cao; không mua lợi thế đổi thưởng |

Bảng minh họa chỉ để thể hiện cách tạo giá trị bổ sung; không coi tính năng nào trong bảng đã được duyệt riêng. Không hứa số lượng, dung lượng, giá hoặc gói asset cụ thể. Không khóa chức năng bảo mật cơ bản, không pay-to-win, không gắn tiền hoặc điểm có giá trị đổi hàng với kết quả may rủi. Tạm hoãn chốt giá, quyền lợi định lượng và chu kỳ gói đến sau khi xác định các chức năng từng website và tính khả thi. Q018 làm rõ riêng quota tài nguyên upload: dung lượng khác nhau theo Free/Plus/Pro; đây là hạn mức tài nguyên công bố trước, không phải tước quyền sử dụng chức năng upload của Free. Số GB và cách tính quota vẫn chưa chốt.

### Q013 — Cách phân phối game trên Game Store (ĐÃ TRẢ LỜI D, CHƯA CHỐT CHI TIẾT — 03/12/2026)

Mọi thành viên đã được quyền gửi game (Q009), nhưng cần chốt game được đưa tới người chơi theo hình thức nào. Lựa chọn dưới đây là phạm vi sản phẩm mục tiêu, không phải phê duyệt hạ tầng lưu trữ, upload hoặc chi phí.
- A. Tải game: trang sản phẩm có mô tả, trailer, ảnh, yêu cầu hệ thống, phiên bản, nút tải game đã được duyệt; hỗ trợ file build hợp lệ cho các nền tảng phù hợp. Không cần launcher riêng.
- B. Chơi trực tiếp trên web: ưu tiên game chạy trình duyệt như Unity WebGL/HTML5, có trang chơi game và mô tả sản phẩm. Không bắt buộc bản tải về.
- C. Cả hai (đề xuất): mỗi Creator chọn cung cấp bản tải về, bản chơi trên web hoặc cả hai tùy game. Một trang sản phẩm, một hồ sơ game, nhiều loại bản phát hành nếu đáp ứng kiểm duyệt. Không bắt buộc mọi game có WebGL; không tự tạo launcher.
- D. Khác/chưa quyết định, mô tả tự do.

Chưa quyết định game miễn phí/trả phí, nơi lưu file, giới hạn upload, scanner, sandbox web, nền tảng được hỗ trợ, quy trình xác minh hoặc launcher. Với C, phải đánh giá lưu trữ, băng thông, quyền phân phối, khả năng cô lập game chạy web và hạn mức Free trước khi cam kết hỗ trợ. Có thể phải triển khai từng hình thức theo thứ tự khả thi; không hiển thị chức năng chưa hoạt động. Không tự bật upload thực tế, chạy nội dung chưa kiểm tra, thu phí hoặc đổi domain.

**Kết quả Q013:** chọn D, người dùng có thể có nhiều nền tảng phát hành khác nhau; người dùng chưa biết cách tổ chức phù hợp. Yêu cầu đa nền tảng được ghi nhận, không suy ra đã duyệt toàn bộ nền tảng hoặc hình thức phân phối cụ thể.

**Đề xuất thiết kế chưa duyệt:** một game, một trang sản phẩm, nhiều bản phát hành; tham khảo [Steamworks — Platforms](https://partner.steamgames.com/doc/store/application/platforms) và [itch.io — Your first page](https://itch.io/docs/creators/getting-started), [HTML5 games](https://itch.io/docs/creators/html5), [quality guidelines](https://itch.io/docs/creators/quality-guidelines), tra cứu ngày 03/12/2026. Tách nền tảng chạy (Windows, macOS, Linux, Android, iOS, web), kênh phân phối (FG, cửa hàng ngoài) và phương thức truy cập (tải build, chơi web, mở liên kết chính thức). Không bắt buộc game hỗ trợ mọi nền tảng. Mỗi game có ID và hồ sơ sản phẩm ổn định, nhiều bản phát hành/bản build có phiên bản, kiến trúc nếu cần, yêu cầu tương thích, dung lượng nếu xác định, thời điểm cập nhật, changelog, nguồn phân phối và trạng thái duyệt riêng. Không tạo trang game trùng theo hệ điều hành, không gắn nhãn hỗ trợ nền tảng nếu thiếu bản phát hành thực. Windows/macOS/Linux có thể tải build hợp lệ; Android có thể có APK được kiểm tra hoặc Google Play; iOS ưu tiên liên kết App Store hoặc TestFlight hợp lệ, không hứa cài IPA trực tiếp; web có thể chơi trong môi trường cô lập nếu được duyệt và có hạ tầng phù hợp; Steam/itch.io là kênh phân phối, không phải hệ điều hành. Chỉ hiển thị nút thật sự hoạt động, không tạo file giả hoặc giả lập quyền tải. Quyền sở hữu FG không tự cấp quyền tải từ cửa hàng khác, và ngược lại. Từng bản phát hành phải kiểm duyệt quyền phân phối và an toàn; chưa có scanner production, chưa hỗ trợ WebGL upload an toàn, chưa xác minh dung lượng/băng thông cho game lớn. Không cam kết hosting vô hạn, không tự bật dịch vụ trả phí.

### Q014 — Nơi lưu trữ và phân phối bản phát hành (BAN ĐẦU CHỌN A; ĐIỀU CHỈNH BỞI Q016/Q017 — 03/12/2026)

Game Store đa nền tảng có thể triển khai theo ba hướng:
- A. Liên kết chính thức: Creator đăng trang sản phẩm tại FG, người chơi mở bản phát hành trên Steam, itch.io, GitHub Releases, Google Play/App Store hoặc nguồn đã được xác minh; FG không lưu trữ bản build. Tiết kiệm lưu trữ nhưng không phải cửa hàng phân phối file trực tiếp.
- B. FG lưu trữ bản build và game web: FG trực tiếp phục vụ file, kiểm tra mã độc, cô lập web, quản lý tải và quyền truy cập. Cần hạ tầng, dung lượng và băng thông đủ, chưa chứng minh có thể vận hành theo ngân sách 0 VND/tháng. Không cam kết triển khai ngay.
- C. Kết hợp theo giai đoạn (đề xuất): một trang sản phẩm đa nền tảng hỗ trợ liên kết phát hành chính thức trước; bổ sung tải trực tiếp trên FG và chơi web khi có kiểm duyệt, bảo mật, hạn mức và hạ tầng khả thi. Cho Creator chọn từng bản phát hành. Không mở tính năng chưa nghiệm thu. Giữ thiết kế hỗ trợ bản phát hành nội bộ nhưng không tự kích hoạt, mua thêm lưu trữ hoặc bật vượt hạn mức.
- D. Khác/chưa quyết định; mô tả tự do.

Q014 chỉ chốt định hướng phân phối và ưu tiên lưu trữ, không chốt nhà cung cấp, dung lượng, phí, giá game, phương thức thanh toán hoặc triển khai. Thiết kế đa nền tảng chi tiết của Q013 vẫn là đề xuất chờ duyệt; lựa chọn Q014 có thể kèm sửa đổi đề xuất Q013.

**Kết quả ban đầu Q014:** chọn A. Game Store là nơi Creator đăng và giới thiệu sản phẩm đa nền tảng, người chơi được dẫn đến các trang phát hành chính thức bên ngoài như Steam, itch.io, GitHub Releases, Google Play/App Store hoặc nguồn được xác minh. FG không lưu trữ hoặc phục vụ trực tiếp bản build game, không tự tạo launcher, không chạy game upload trong website Game Store. Phương án B và C về lưu trữ trực tiếp không được chọn. Điều chỉnh đề xuất Q013 theo phạm vi ban đầu: một trang sản phẩm có thể chứa nhiều liên kết phát hành cho từng nền tảng; nút hành động mở nguồn bên ngoài đúng với chức năng, không hiển thị nút tải/chơi nội bộ giả. Chi tiết schema và danh sách nguồn chấp nhận còn cần đặc tả. Giữ yêu cầu đa nền tảng, quy trình xét duyệt và hồ sơ sản phẩm; ảnh bìa, trailer, thông tin game không phải bản build, cơ chế lưu ảnh/video chưa chốt. Không xóa dữ liệu hoặc mã upload hiện có trong lượt thiết kế; cần đánh giá migration khi được giao triển khai. Đề xuất kiểm tra quyền sở hữu, URL chính thức, chống phishing và liên kết hỏng, không khẳng định file bên ngoài an toàn tuyệt đối. Không tự suy ra mọi game miễn phí hoặc giao dịch được thanh toán tại FG. Arcade và Asset Store là phạm vi khác, không áp dụng quyết định về file build Game Store cho chúng.

**Điều chỉnh sau Q016/Q017:** yêu cầu mới nhất là người mua/người nhận game hợp lệ tải game từ Thư viện FG. Q017 chọn lưu trữ kết hợp theo từng game, vì vậy lựa chọn A ban đầu không còn là quy tắc tuyệt đối. Với game đủ điều kiện và được Creator cấp quyền phân phối, FG có thể lưu bản build trong kho riêng tư do FG quản lý và cấp tải qua FG. Với game không có bản build tại FG hoặc không đủ điều kiện lưu trữ, dùng nguồn bên ngoài có cơ chế tải hợp lệ; chỉ chuyển hướng khi cần và phải hiển thị rõ. Giữ nguyên các giới hạn: chưa chọn nhà cung cấp, chưa phê duyệt chi phí, chưa quyết định quota, chưa bật upload/download thật; không tự tạo launcher hoặc chạy game trong trình duyệt.

### Q015 — Mua game và giao dịch trên Game Store (ĐÃ TRẢ LỜI B — 03/12/2026)

Q014 chọn phân phối qua liên kết bên ngoài. Cần xác định nơi diễn ra giao dịch, vì trước đây có yêu cầu bán game bằng tiền hoặc điểm. Các phương án sau không thay đổi quyết định không lưu bản build.
- A. Game miễn phí và trả phí đều có thể được giới thiệu; người chơi nhận/tải/mua tại nguồn phát hành bên ngoài. FG hiển thị thông tin giá tham khảo có căn cứ hoặc dẫn người dùng xem giá ở nguồn chính thức, không thu tiền/điểm cho game, không tự cấp quyền sở hữu game bên ngoài. Đề xuất A vì phù hợp Q014, giảm chi phí và tránh thu tiền khi chưa có cơ chế giao hàng.
- B. Game miễn phí và trả phí; hỗ trợ mua bằng tiền hoặc điểm ngay tại FG trong tương lai, nhưng chỉ với những game có cơ chế giao quyền hợp lệ và được xác minh (ví dụ mã kích hoạt có quyền phân phối), có kiểm tra giao nhận, hoàn tiền và chi trả Creator. Game khác vẫn dẫn nguồn chính thức. Chưa có tích hợp giao quyền được nghiệm thu; không mở bán hoặc thu tiền khi chưa thực hiện được đầy đủ.
- C. Game Store chỉ giới thiệu game miễn phí; không có giao dịch mua game tại FG. Các gói thành viên và Asset Store vẫn là phạm vi riêng.
- D. Khác/chưa quyết định, mô tả tự do.

Q015 chỉ chốt mô hình giao dịch Game Store. Không mặc định cho phép giao dịch bằng tiền/điểm nếu chưa có giao hàng hợp lệ. Không thay đổi gói thành viên, điểm thưởng, Asset Store hoặc cơ chế thanh toán thực tế. Giá, phí, phân chia doanh thu và chính sách pháp lý/hoàn tiền chỉ đặc tả nếu mô hình được chọn cần chúng.

**Kết quả Q015:** chọn B. Game Store hỗ trợ giới thiệu game miễn phí và trả phí, hướng tới mua game bằng tiền hoặc điểm ngay tại FG đối với sản phẩm có cơ chế giao quyền hợp lệ được xác minh. Các game không đáp ứng điều kiện tiếp tục dẫn đến trang phát hành chính thức bên ngoài. Giữ quyết định Q014 không lưu bản build tại FG. Mỗi game có thể có các lựa chọn phát hành/mua khác nhau theo nền tảng, chỉ hiển thị phương thức thực sự khả dụng. Phải xác minh quyền bán và phân phối, bảo đảm giao đúng quyền đã mua, xử lý giao dịch lỗi và hoàn tiền/hoàn điểm, đối soát và chi trả Creator trước khi mở giao dịch thật. Không coi liên kết công khai, số dư điểm, một bản ghi trong thư viện FG hoặc việc Creator tự khai là bằng chứng đã giao quyền bên ngoài. Chưa chốt loại mã/quyền nhận game, cách thanh toán, tỷ lệ chuyển đổi, phí, cơ chế doanh thu, điều kiện người bán và tuân thủ; chưa tích hợp nhà cung cấp hoặc kiểm thử thực tế. Không tự bật mua game bằng tiền/điểm khi thiếu điều kiện.

### Q016 — Cách giao game sau khi mua tại FG (ĐÃ TRẢ LỜI D, CHƯA CHỐT — 03/12/2026)

Vì FG không lưu bản build, cần chọn cách giao quyền sử dụng thực tế cho người mua. Không phải mọi cửa hàng bên ngoài đều cho phép bán mã hoặc cấp quyền qua API; chỉ áp dụng với nguồn đã xác minh quyền phân phối và khả năng tích hợp.
- A. Mã kích hoạt/nhận game: Creator cung cấp mã hợp lệ có quyền phân phối, được kiểm tra và quản lý tồn kho bảo mật. Sau giao dịch thành công, hệ thống cấp đúng một mã cho người mua kèm hướng dẫn nhận game tại nguồn phát hành. Hết mã hoặc không đủ điều kiện thì không bán. Không gửi cùng một mã cho nhiều đơn, không lưu mã thật vào repository công khai.
- B. Cấp quyền tự động qua tích hợp được phép: liên kết tài khoản hoặc giao quyền qua API/cơ chế chính thức của nguồn phát hành nếu có hỗ trợ và cho phép. Chỉ xác nhận đã giao khi có bằng chứng; không yêu cầu mật khẩu tài khoản bên ngoài và không giả lập tích hợp.
- C. Kết hợp theo khả năng từng game (đề xuất): ưu tiên mã kích hoạt/nhận game hợp lệ; bổ sung tích hợp tự động khi nguồn phát hành hỗ trợ và được phép. Game không có cách giao quyền đã kiểm chứng chỉ hiển thị liên kết mua/nhận tại nguồn bên ngoài. Cả hai hình thức phải có chống giao trùng, xử lý lỗi, hoàn tiền/điểm và kiểm soát truy cập.
- D. Khác/chưa quyết định, mô tả tự do.

Q016 chốt hướng giao quyền, không xác nhận nền tảng cụ thể có API hay cho phép bán mã; phải nghiên cứu điều khoản chính thức từng nhà cung cấp trước khi triển khai. Không bật thanh toán thật, lưu mã bí mật trong tài liệu, cung cấp key không rõ nguồn hoặc tự thay đổi hạ tầng. Mô hình phí/chi trả, cách định giá game và phạm vi dùng điểm sẽ được đặc tả riêng.

**Phản hồi Q016:** người dùng chọn D và làm rõ mong muốn: sau khi mua/nhận game, người dùng có quyền tải xuống ngay tại FG, không muốn phải tự nhập mã kích hoạt ở website khác. Đây là yêu cầu về trải nghiệm và quyền tải trong Thư viện FG; chưa đồng nghĩa đã chọn nơi lưu trữ hoặc phê duyệt chi phí. Giữ nguyên Q015 (giao dịch tiền/điểm có điều kiện) và ghi nhận Q014 cần xem xét lại ở phần lưu trữ/phân phối: lựa chọn A ban đầu là liên kết ra ngoài, không đáp ứng đầy đủ nếu file phải được tải trực tiếp qua FG. Không coi người dùng đã đồng ý FG tự lưu trữ build hoặc bật dịch vụ tính phí. Hướng UX mục tiêu: game miễn phí đã nhận hoặc game đã mua hợp lệ xuất hiện trong Thư viện; FG kiểm tra quyền sở hữu trước khi cấp nút tải; người dùng chọn bản build/nền tảng và phiên bản; nếu không có quyền hoặc file không khả dụng thì không hiện nút tải giả.

**Giải thích kỹ thuật:** nút Tải xuống có thể nằm trên FG dù file không nằm trong máy chủ ứng dụng. FG có thể kiểm tra quyền trong backend rồi cấp URL tải có chữ ký, thời hạn ngắn tới kho file riêng/CDN. Cần kho lưu trữ riêng tư, không dùng URL công khai cố định cho file trả phí; kiểm tra quyền ở mỗi lần cấp link, ghi log giao file, quản lý phiên bản, checksum, giới hạn tải hợp lý và xử lý thu hồi quyền trong tương lai. Tuy nhiên, nếu FG hoặc dịch vụ do FG quản lý lưu trữ/phục vụ build thì đây là thay đổi so với Q014 A ban đầu và phát sinh chi phí lưu trữ, thao tác và/hoặc băng thông; không hứa miễn phí/vô hạn. Nếu file ở cửa hàng bên ngoài, FG chỉ có thể cấp nút tải trực tiếp khi nguồn đó cho phép tích hợp download riêng tư/ủy quyền; một URL công khai thông thường không chứng minh quyền mua và không bảo vệ file. Hướng triển khai đề xuất chưa duyệt: FG quản lý quyền tải và Thư viện; file đặt ở kho riêng có kiểm soát hoặc nguồn bên ngoài hỗ trợ cấp quyền hợp lệ; dùng liên kết phát hành ngoài làm phương án dự phòng. Chưa chốt nhà cung cấp, giá, quota, cách upload, quyền Creator hoặc chính sách giữ file.

### Q017 — Nơi lưu trữ file để tải game từ FG (ĐÃ TRẢ LỜI C — 03/12/2026)

Để có nút Tải xuống trong Thư viện FG, cần quyết định nơi giữ file build. Các phương án đều phải giữ FG làm nơi quản lý quyền sở hữu và hành trình tải:
- A. Kho lưu trữ riêng do FG quản lý (ví dụ object storage/CDN): Creator tải build lên FG; file không nằm trong máy chủ chạy website mà ở kho riêng; FG kiểm tra quyền rồi cấp URL tải tạm thời. Trải nghiệm tải trực tiếp và kiểm soát tốt nhất, nhưng FG phải vận hành quota, bảo mật file, dung lượng, băng thông và chi phí. Không mặc định R2 hay dịch vụ nào đã được chọn; phải kiểm tra gói miễn phí và chi phí hiện hành trước.
- B. Kho của Creator/nhà cung cấp bên ngoài có hỗ trợ URL tải riêng tư: FG lưu thông tin nguồn và quyền truy cập; sau khi xác minh giao dịch, FG yêu cầu nguồn cấp liên kết có thời hạn cho người mua. Giảm việc FG lưu file nhưng phụ thuộc API, điều khoản và tính ổn định của nguồn; không dùng link công khai làm cơ chế bảo vệ.
- C. Kết hợp theo từng game: ưu tiên kho riêng có kiểm soát cho sản phẩm muốn tải trong FG; game không có file hoặc không đủ điều kiện lưu trữ thì dùng nguồn phát hành/lưu trữ bên ngoài đã xác minh. FG thống nhất Thư viện và kiểm tra quyền sở hữu; chỉ bật nút tải FG khi file và quyền tải đã được xác minh. Giữ khả năng chuyển nguồn, kiểm tra chi phí trước khi bật kho và không yêu cầu Creator hỗ trợ mọi nền tảng.
- D. Chưa quyết định/giải pháp khác; mô tả tự do.

**Kết quả Q017:** người dùng chọn C. Chấp nhận mô hình lưu trữ kết hợp theo từng game: kho riêng do FG quản lý cho những bản build đủ điều kiện và được cấp quyền phân phối; nguồn bên ngoài cho game không có file tại FG hoặc không đủ điều kiện lưu trữ. Thư viện FG vẫn là điểm tập trung để người dùng xem game đã sở hữu và bắt đầu tải; vị trí file là chi tiết hạ tầng, không buộc người dùng phải tự tìm kiếm thủ công. Lựa chọn này điều chỉnh phạm vi Q014 A ban đầu: liên kết phát hành ngoài vẫn là phương án dự phòng, không còn là phương thức duy nhất.

Q017 không chốt nhà cung cấp, dung lượng miễn phí, giới hạn tải, giá bán, phí nền tảng, chi phí vận hành hoặc cách phân bổ chi phí giữa FG và Creator. Trước khi bật upload/download thật cần có chính sách quyền phân phối, kiểm tra file độc hại, giới hạn loại/kích thước file, checksum, quyền truy cập, nhật ký tải, sao lưu/khôi phục, xử lý file bị gỡ, quota và chi phí. Không bật upload công khai hoặc dùng bucket public cho game trả phí khi chưa có bảo vệ phù hợp. Không tự kích hoạt dịch vụ trả phí hoặc tự động tính phí khi chưa có lựa chọn rõ ràng của người có thẩm quyền.

**Ghi chú lịch sử — giải thích ban đầu cho Q016, trước khi người dùng làm rõ yêu cầu tải trực tiếp từ FG (không phải phương án UX hiện tại):** nhà phát triển có thể cung cấp mã nhận game hoặc liên kết cấp quyền hợp lệ từ nguồn phát hành. Ví dụ minh họa, không phải giá hay tồn kho thật: 100 mã riêng, game 50.000 VND, một đơn được giao một mã và tồn kho còn 99. Người mua dùng mã tại nguồn phát hành; FG không lưu file game. Tài liệu chính thức tra cứu 03/12/2026: [Steam Keys](https://partner.steamgames.com/doc/features/keys) mô tả phân phối/bán ngoài Steam theo điều kiện của Steam; [itch.io Download Keys](https://itch.io/docs/creators/download-keys) và [Creator FAQ](https://itch.io/docs/creators/faq) mô tả liên kết cấp quyền tải riêng. Không suy ra mọi mã được phép bán, không bảo đảm nguồn mã hoặc quyền bán của một Creator cụ thể. Cấp quyền tự động chỉ khả thi nếu có tích hợp chính thức phù hợp; đăng nhập FG không tự động cấp game trên nền tảng khác. Đề xuất C với mã/liên kết hợp lệ trước, tích hợp tự động khi đủ điều kiện, và chuyển người chơi sang nguồn chính thức nếu không thể giao quyền tại FG. Phải xác minh điều khoản, tồn kho, quyền phân phối, giao nhận, bảo mật, đối soát và hoàn trả trước khi mở bán. Chưa kiểm thử giao dịch thật, không chốt phương thức khi người dùng chưa xác nhận.

### Q018 — Chính sách dung lượng và chi phí lưu trữ (ĐÃ TRẢ LỜI B, KÈM LÀM RÕ — 03/12/2026)

Q017 đã chọn mô hình lưu trữ kết hợp, nhưng cần xác định ai chịu chi phí và cách xử lý khi dung lượng/băng thông miễn phí không đủ. Q012 xác định Free phải giữ các chức năng cốt lõi; Plus và Pro bổ sung quyền lợi. Cần phân biệt quyền sử dụng tính năng upload/download với lượng tài nguyên hạ tầng tiêu thụ.
- A. Chỉ dùng hạn mức miễn phí của nhà cung cấp; khi kho FG gần/hết hạn mức thì dừng nhận build mới vào kho FG và yêu cầu Creator dùng kho ngoài. Không tự nâng cấp hoặc tính phí. Phải có kế hoạch duy trì hoặc chuyển các bản build đã bán để không âm thầm làm mất quyền tải của người mua.
- B. Có mức sử dụng cơ bản do FG chi trả và công bố rõ; khi vượt mức, Creator có thể chuyển sang kho riêng hoặc tự nguyện mua thêm dung lượng/băng thông sau khi thấy giá và xác nhận rõ. Không tự động nâng cấp hoặc trừ tiền. Dung lượng upload được phân bổ khác nhau theo gói Free, Plus và Pro; mức cụ thể cần được công bố trước khi đăng ký/nâng cấp. Free vẫn có chức năng upload trong hạn mức của gói, không bị loại khỏi tính năng cốt lõi. **Người dùng đã chọn B và làm rõ phân tầng dung lượng theo gói.**
- C. FG chi trả toàn bộ dung lượng và băng thông không giới hạn cho mọi Creator, không đặt quota tài nguyên. Trải nghiệm đơn giản nhưng FG phải chấp nhận chi phí biến động và rủi ro vận hành lớn; không thể cam kết phương án này miễn phí nếu chưa có ngân sách và nhà cung cấp phù hợp.
- D. Khác/chưa quyết định; mô tả tự do.

**Kết quả Q018:** chọn B, kèm làm rõ rằng các gói thành viên có dung lượng upload khác nhau. Ghi nhận hướng phân tầng tài nguyên theo Free, Plus và Pro; theo cấu trúc quyền lợi đã nêu ở Q012, dung lượng dự kiến tăng theo cấp Free → Plus → Pro, nhưng chưa có số GB hoặc giới hạn cụ thể được duyệt. Dung lượng upload là quota tài nguyên, không phải khóa quyền sử dụng chức năng: thành viên Free vẫn có thể gửi game/upload build trong hạn mức Free. Khi hết hạn mức, Creator có thể dùng kho ngoài hoặc chủ động mua thêm nếu FG có cung cấp lựa chọn đó và đã công bố giá; không tự động nâng cấp, gia hạn hoặc trừ tiền. Mọi mức sử dụng do FG chi trả phải được công bố rõ. Không hứa lưu trữ/băng thông vô hạn hoặc miễn phí vô hạn.

Q018 chưa chốt số GB theo từng gói, quota tính trên toàn tài khoản hay từng game, kích thước tối đa của một file, băng thông tải xuống, thời gian giữ build, cách xử lý khi Creator hạ cấp gói hoặc khi kho FG gần/hết hạn mức, nhà cung cấp và ngân sách. Không tự đặt con số quota, bật dịch vụ trả phí hoặc làm mất quyền tải của người đã sở hữu game. Cần đặc tả chính sách chuyển kho/duy trì bản build đã bán trước khi áp dụng giới hạn tài nguyên.

### Q019 — Cách tính dung lượng upload theo gói (CHƯA TRẢ LỜI)

Q018 đã xác nhận mỗi gói Free/Plus/Pro có dung lượng upload khác nhau, nhưng chưa xác định quota được tính ở cấp tài khoản hay cấp từng game. Cách tính này ảnh hưởng trực tiếp đến Creator có nhiều game, bản cập nhật và bản build cho nhiều nền tảng.
- A. Tổng dung lượng theo tài khoản: cộng toàn bộ file build đang lưu của Creator vào một quota chung; Creator tự phân bổ quota cho các game của mình.
- B. Dung lượng riêng cho từng game: mỗi trang game có quota riêng; tổng dung lượng Creator có thể dùng là tổng các quota của các game.
- C. Kết hợp (đề xuất): mỗi Creator có quota tổng theo gói và mỗi game/bản phát hành có giới hạn kích thước file riêng để tránh một file quá lớn chiếm toàn bộ tài nguyên. Hệ thống hiển thị dung lượng đã dùng, còn lại và mức chiếm dụng theo game.
- D. Khác/chưa quyết định; mô tả cách tính mong muốn.

Q019 chỉ quyết định cấu trúc quota. Chưa chốt số GB, giới hạn file, băng thông tải xuống theo tháng, giá mua thêm hoặc chính sách khi đổi/hết hạn gói. Đề xuất C chưa được duyệt; không tự áp dụng con số hoặc giới hạn.

### Các quyết định tiếp theo (chưa hỏi, chưa duyệt)

Đối tượng và nhu cầu từng nhóm; chức năng cần giữ/gộp/ẩn; kiểm tra hostname và phương án triển khai trước khi đổi cấu hình; giao diện tham chiếu; quyền và nội dung marketplace; minigame và tiêu chí chơi; nguồn điểm, quyền lợi, giới hạn và cân bằng; liên kết hệ sinh thái; vai trò admin và dữ liệu test; ưu tiên triển khai và tiêu chuẩn nghiệm thu.

## 5. Tiêu chuẩn nghiệm thu đề xuất — CHƯA DUYỆT

- Mỗi trang có mục đích chính và hành trình đầu cuối; không thêm menu cho chức năng chưa hoàn thiện. Dữ liệu trống trình bày trung thực, không tạo nội dung giả.
- Bản thiết kế có sitemap, wireframe, UI states, dữ liệu, quyền và tiêu chí test trước khi thay mã. So sánh với trang tham chiếu theo hành vi chứ không sao chép.
- Kiểm thử người dùng thật trên desktop/mobile: tìm kiếm, điều hướng, thao tác, khôi phục lỗi; minh chứng screenshot/video và kết quả thực tế. Kiểm tra accessibility, bàn phím, tràn màn hình, loading, dữ liệu lưu.
- Mỗi minigame có mục tiêu, luật, độ khó, hiệu ứng, điều khiển, kết quả và vòng lặp chơi lại; đánh giá bằng playtest, không bằng số lượng test pass. Hoàn thiện game mẫu trước khi nhân rộng; không coi Phaser hay công nghệ khác đã được chọn.
- Bảo toàn ledger, quyền sở hữu, dữ liệu và phiên bản; kiểm thử hồi quy, migration/rollback, giới hạn Free. Không hạ bảo mật để test.
- Chỉ báo đạt khi có bằng chứng đúng phạm vi. Không bảo đảm không bao giờ có lỗi; lỗi còn lại được ghi rõ.

## 6. Lịch sử cập nhật sản phẩm

- 01–02/12/2026: chuyển preview sang Supabase Free, thay cron bằng alarm, đồng bộ Sheet, cải tiến Arcade và giao diện. Release preview.8 thành công. Không coi release là duyệt thiết kế.
- 03/12/2026: yêu cầu rà soát và xây lại thiết kế trước khi tiếp tục mở rộng; ghi nhận Arcade 2/10, điều hướng quá nhiều và chất lượng chung chưa đạt. Bắt đầu Q001. Chưa sửa mã, đổi domain hoặc deploy.
- Vị trí tài liệu theo yêu cầu: apps/platform/PRODUCT_DESIGN.md trên feature/fg-platform. Đây chỉ là đặc tả và trạng thái sản phẩm có thể công khai. Không thay đổi Rules/Context/Config chính thức, quyền GitHub hoặc ghi nhật ký hội thoại riêng tư vào nhánh code. Quy tắc tham chiếu: https://github.com/Dev-GiaPhu/Project-Start-Template/blob/ai-context/AI_PROJECT_WORKING_RULES.md (blob 4ff5736e4ada65613db1329c03cdf4048d9284b0 tại thời điểm đọc); nếu cần thay đổi cơ chế ghi tài liệu nội bộ, phải tách khỏi đặc tả này và xử lý đúng quy trình quản trị.
- 03/12/2026: Q001 chọn E, xác nhận định hướng hệ sinh thái Steam + asset + kết nối nhà phát triển/người chơi/sinh viên, học tập, portfolio và chương trình quyền lợi; ghi nhận Q002 đang mở. Chỉ sửa tài liệu sản phẩm, chưa sửa code/deploy.
- 03/12/2026: Q002 chọn C (mô hình kết hợp), mở Q003 về điều hướng cấp cao; không thay mã, domain hay deploy.
- 03/12/2026: Q003 chọn D, xác định các website chuyên biệt cho cộng đồng, minigame/điểm danh/tích điểm và cửa hàng game sinh viên; profile có portfolio gắn tài khoản, không nhất thiết website riêng. Điều chỉnh phần tổ chức của Q002, giữ lịch sử. Mở Q004 về vị trí kho Asset và tài liệu. Không đổi domain, mã nguồn, hạ tầng hay triển khai.
- 03/12/2026: Q004 chọn D, bỏ ý tưởng website/trang tài liệu học tập riêng; tài liệu do người dùng chia sẻ trên diễn đàn hoặc như asset game. Giữ lịch sử lựa chọn, mở Q005 về vị trí kho Asset. Chỉ cập nhật đặc tả, không sửa mã, domain hoặc deploy.
- 03/12/2026: Q005 chọn A, tách Asset Store thành website riêng, độc lập Game Store sinh viên. Ghi nhận cấu trúc sản phẩm mới và mở Q006 về quy ước tên/tên miền. Chỉ cập nhật đặc tả; không sửa code, DNS, hạ tầng hoặc deploy.
- 03/12/2026: Q006 chọn A, ghi nhận Community, Arcade, Game Store, Asset Store và bốn hostname mục tiêu; mở Q007 về truy cập của khách chưa đăng nhập. Chỉ cập nhật tài liệu, không đổi DNS, route, code hay deploy.
- 03/12/2026: Q007 chọn A, khách xem/tham khảo nội dung công khai, thao tác tương tác/nghiệp vụ phải đăng nhập; nhấn mạnh hiệu năng và bảo mật. Ghi đề xuất tiêu chí kỹ thuật, mở Q008 về phương thức đăng ký/đăng nhập. Chỉ cập nhật đặc tả; không sửa code, DNS hoặc deploy.
- 03/12/2026: Q008 chọn D, đăng nhập thành viên qua Discord, Google và GitHub; ghi yêu cầu một hồ sơ dùng chung và các biện pháp liên kết tài khoản đề xuất. Mở Q009 về đối tượng được gửi game phát hành. Chỉ cập nhật đặc tả; chưa cấu hình OAuth, thay code, DNS hoặc deploy.
- 03/12/2026: Q009 chọn A, mọi thành viên có quyền gửi game phát hành; bổ sung gói miễn phí và nhiều bậc trả phí mở rộng tính năng. Mở Q010 về phạm vi các gói. Chỉ cập nhật đặc tả, chưa sửa code, DNS, thanh toán hoặc deploy.
- 03/12/2026: Q010 chọn A, cấp thành viên dùng chung toàn hệ sinh thái, một nơi quản lý gói; không chia thuê bao theo website. Mở Q011 về số cấp thành viên. Chỉ cập nhật đặc tả; chưa sửa code, DNS, thanh toán hoặc deploy.
- 03/12/2026: Q011 chọn B, xác nhận một cấp miễn phí và hai cấp trả phí; Free/Plus/Pro là tên minh họa tạm. Mở Q012 về nguyên tắc phân bổ quyền lợi. Chỉ cập nhật đặc tả; chưa sửa code, DNS, thanh toán hoặc deploy.
- 03/12/2026: Q012 chọn B kèm bổ sung: Free không bị cố tình giới hạn chức năng, Plus ưu đãi/nâng cấp nhẹ, Pro ưu đãi cao hơn và hệ thống mạnh/chi tiết hơn. Ghi nhận chưa chắc về quyền lợi cụ thể; bảng minh họa chưa duyệt; phân biệt giới hạn kỹ thuật bắt buộc với giới hạn thương mại. Mở Q013 về cách phân phối game. Chỉ cập nhật đặc tả; chưa thay code, DNS, thanh toán hoặc deploy.
- 03/12/2026: Q013 chọn D, yêu cầu nhiều nền tảng phát hành, chưa chắc cách tổ chức; ghi đề xuất một game/một trang/nhiều bản phát hành và tham chiếu Steamworks, itch.io. Mở Q014 về lưu trữ và phân phối. Chỉ cập nhật đặc tả; chưa sửa code, DNS, hạ tầng, upload, thanh toán hoặc deploy.
- 03/12/2026: Q014 chọn A, Game Store chỉ phân phối qua liên kết phát hành chính thức bên ngoài, không lưu bản build tại FG; điều chỉnh đề xuất đa nền tảng theo phạm vi mới. Mở Q015 về giao dịch game. Chỉ cập nhật đặc tả; không sửa code, DNS, upload, thanh toán hay deploy.
- 03/12/2026: Q015 chọn B, hướng tới giao dịch game bằng tiền/điểm tại FG với cơ chế giao quyền hợp lệ đã xác minh; giữ phân phối bản build bên ngoài. Mở Q016 về cách giao quyền sau mua. Chỉ cập nhật đặc tả; không sửa code, DNS, thanh toán hoặc deploy.
- 03/12/2026: Q016 chọn D vì chưa rõ cách giao game; ghi nhận chưa chốt, bổ sung giải thích và tham chiếu chính thức, giữ Q016 mở. Chỉ cập nhật đặc tả, chưa sửa code hoặc bật giao dịch thật.
- 03/12/2026: Q016 làm rõ yêu cầu tải game trực tiếp từ Thư viện FG sau khi mua/nhận; giữ Q016 ở trạng thái đã làm rõ trải nghiệm nhưng chưa chốt kỹ thuật. Ghi nhận Q014 cần xem xét lại vì lựa chọn liên kết ngoài ban đầu không tự đáp ứng tải trong FG. Mở Q017 về nơi lưu trữ build; chưa chọn nhà cung cấp hoặc chi phí, chưa sửa code/deploy.
- 03/12/2026: Q017 chọn C, mô hình lưu trữ kết hợp theo từng game: kho FG riêng tư cho build đủ điều kiện, nguồn ngoài cho game không đủ điều kiện; Thư viện FG quản lý quyền và hành trình tải. Điều chỉnh Q014 A ban đầu, giữ liên kết ngoài làm dự phòng. Mở Q018 về quota tài nguyên và chi phí; chưa chọn nhà cung cấp, ngân sách hoặc giới hạn, chưa sửa code/deploy.
- 03/12/2026: Q018 chọn B và làm rõ dung lượng upload khác nhau theo Free/Plus/Pro; quota là quyền lợi tài nguyên công bố trước, không khóa chức năng upload của Free. Không chốt số GB, quota theo tài khoản/game, kích thước file hoặc băng thông; mở Q019 về cách tính quota. Chỉ cập nhật tài liệu thiết kế, chưa sửa code/hạ tầng, chưa chọn nhà cung cấp hoặc bật dịch vụ trả phí.
- Điểm tiếp nhận tiếp theo: đọc Rules nguồn, kiểm HEAD/diff mới và tiếp tục Q019. Không tự triển khai khi đang ở phạm vi thiết kế.
