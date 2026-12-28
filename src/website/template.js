/* Nội dung HTML website — chỉnh sửa bố cục tại đây. */
export const HTML_TEMPLATE = String.raw`<!DOCTYPE html>
<html lang="vi" data-site="freegames">

<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#191919">
<script src="/js/theme-init.js"></script>
<script src="/js/theme-sync.js"></script>
<meta name="description" content="FreeGames — khám phá game miễn phí, ưu đãi game, bản demo và asset từ các nền tảng chính thức.">
<meta property="og:site_name" content="FreeGames">
<meta property="og:title" content="FreeGames — Khám phá game và ưu đãi">

<title>FreeGames — Game miễn phí, giảm giá và tài nguyên</title>

<!-- Upload logo FreeGames vào public/logo.png trên GitHub. -->
<link rel="icon" type="image/png" href="/logo.png?v=__FG_VERSION__">
<link rel="stylesheet" href="/app.css?v=__FG_VERSION__">
</head>

<body>

<div class="utility">
  <div class="wrap">
    <span>FREEGAMES • ƯU ĐÃI GAME &amp; ASSET</span>
    <span>
      <b>NGUỒN CHÍNH THỨC</b> /
      <span id="updated">ĐANG TẢI</span>
    </span>
    <button id="refresh-sources" class="refresh-sources utility-refresh" type="button" title="Cập nhật danh mục (quản trị)">
      <span aria-hidden="true">↻</span> CẬP NHẬT NGUỒN
    </button>
  </div>
</div>

<header class="header">
  <div class="wrap header-inner">

    <a class="brand" href="/" aria-label="FreeGames — Trang chủ">
      <img class="brand-logo" src="/logo.png?v=__FG_VERSION__"
           alt="Logo FreeGames" decoding="async"
           loading="eager">
      <span class="brand-mark">FG.</span>
      <span class="brand-name">Free<strong>Games</strong><small>GAME • ASSET • ƯU ĐÃI</small></span>
    </a>

    <nav class="navigation" aria-label="Danh mục ưu đãi">
      <a href="#catalog" data-category="ALL"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-7H9v7H3z"/></svg>Tất cả</a>
      <a href="#catalog" data-category="FREE"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M3 13h18M12 9c-2-4-8-5-8-1 0 2 4 1 8 1zm0 0c2-4 8-5 8-1 0 2-4 1-8 1z"/></svg>Miễn phí</a>
      <a href="#catalog" data-category="SALE100"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9z"/><circle cx="8" cy="8" r="1.3"/><path d="m10 16 5-5"/></svg>Giảm 100%</a>
      <a href="#catalog" data-category="SALE"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9z"/><circle cx="8" cy="8" r="1.3"/><path d="m11 16 4-4"/></svg>Sale 1–99%</a>
      <a class="fg-ecosystem-link" href="/game-assets/" aria-label="Mở thư viện asset" title="Thư viện tài nguyên game">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="m12 2 8 4.5v9L12 20l-8-4.5v-9L12 2Z"/><path d="m4 6.5 8 4.7 8-4.7M12 11.2V20"/></svg>
        <span>Thư viện asset</span>
      </a>
    </nav>

    <div class="header-actions">
      <a class="fg-ecosystem-link" href="https://fgassets.id.vn/" target="_blank" rel="noopener noreferrer" aria-label="Hệ sinh thái FG Assets" title="Xem hệ sinh thái FG Assets">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/></svg>
        <span>Hệ sinh thái</span>
      </a>
      <button type="button" class="header-search" id="header-search" aria-label="Tìm kiếm sản phẩm" title="Tìm game và asset">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/></svg>
        <span>Tìm sản phẩm</span>
        <kbd>/</kbd>
      </button>
      <button type="button" id="theme-toggle" class="theme-toggle"
        aria-label="Chuyển chế độ tối sáng" title="Đổi giao diện tối / sáng">
        <svg class="theme-moon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 15.2A8.7 8.7 0 0 1 8.8 3.4 8.8 8.8 0 1 0 20.6 15.2Z"/></svg>
        <svg class="theme-sun" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <span class="theme-caption">Giao diện tối</span>
      </button>
      <a
        class="messenger-link"
        href="https://m.me/__FG_PAGE_ID__"
        target="_blank"
        rel="noopener noreferrer"
      >
        Messenger ↗
      </a>
    </div>

  </div>
</header>

<section class="hero">

  <div class="hero-bg" aria-hidden="true">
    <div class="slide active" style="background-image:url('/banner/1.png')"></div>
    <div class="slide" style="background-image:url('/banner/2.png')"></div>
    <div class="slide" style="background-image:url('/banner/3.png')"></div>
  </div>

  <div class="wrap hero-inner">
    <div class="hero-copy">
      <span class="eyebrow">
        FREEGAMES / GAME / DEMO / ASSET
      </span>

      <h1>
        Discover games.<br>
        <em>Unlock deals.</em>
      </h1>

      <p>
        Khám phá game miễn phí, các ưu đãi đang diễn ra, bản chơi thử
        và tài nguyên phát triển game từ những cửa hàng chính thức.
      </p>
      <div class="hero-actions">
        <a class="hero-cta" href="#catalog">Khám phá ưu đãi
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
        </a>
        <span class="hero-secondary"><span class="hero-status-dot" aria-hidden="true"></span> Danh mục được cập nhật tự động</span>
      </div>
    </div>
  </div>

  <div class="hero-nav">
    <button class="active" type="button" aria-label="Banner 1"></button>
    <button type="button" aria-label="Banner 2"></button>
    <button type="button" aria-label="Banner 3"></button>
  </div>

</section>

<section class="metrics">
  <div class="wrap metrics-inner">

    <div class="metric">
      <div>
        <small>Game &amp; Asset miễn phí</small>
        <strong id="stat-free">—</strong>
      </div>
      <i>01</i>
    </div>

    <div class="metric">
      <div>
        <small>Game &amp; Asset Sale</small>
        <strong id="stat-sale">—</strong>
      </div>
      <i>02</i>
    </div>

    <div class="metric">
      <div>
        <small>Game demo</small>
        <strong id="stat-demo">—</strong>
      </div>
      <i>03</i>
    </div>

    <div class="metric">
      <div>
        <small>Assets</small>
        <strong id="stat-asset">—</strong>
      </div>
      <i>04</i>
    </div>

  </div>
</section>

<main class="wrap" id="catalog">

  <div class="section-head">
    <div>
      <span>01 / DANH MỤC SẢN PHẨM</span>
      <h2>Khám phá ưu đãi</h2>
    </div>


  </div>

  <div class="tabs" id="tabs">
    <button class="tab" data-category="ALL">Tất cả</button>
    <button class="tab" data-category="FREE">Miễn phí</button>
    <button class="tab" data-category="SALE100">Giảm 100%</button>
    <button class="tab" data-category="SALE">Sale 1–99%</button>
  </div>

  <div class="catalog">

    <aside class="aside">
      <div class="aside-inner">

        <div class="side-title">
          BỘ LỌC SẢN PHẨM
        </div>

        <div class="filter-group">
          <h3>01 / NỀN TẢNG</h3>
          <div id="source-filters" class="filter-options"></div>
        </div>

        <div class="filter-group">
          <h3>02 / LOẠI SẢN PHẨM</h3>
          <div id="kind-filters" class="filter-options"></div>
        </div>


        <div class="filter-group filter-options-check">
          <h3>03 / ĐIỀU KIỆN BỔ SUNG</h3>
          <label class="check">
            <input id="high-only" type="checkbox">
            Ưu đãi đã xác minh
          </label>
          <label class="check">
            <input id="ending-only" type="checkbox">
            Hết hạn trong 48 giờ
          </label>
        </div>

        <button id="clear-filters" class="reset">
          XÓA TẤT CẢ BỘ LỌC
        </button>



      </div>
    </aside>

    <div class="results">

      <div class="toolbar">
        <b>DANH SÁCH SẢN PHẨM</b>
        <span id="result-count">Đang tải...</span>
      </div>

      <div class="controls">

        <input
          id="search"
          type="search"
          maxlength="100"
          placeholder="Tìm tên game, asset hoặc cửa hàng..."
        >


        <select id="sort">
          <option value="latest">Mới cập nhật nhất</option>
          <option value="oldest">Cập nhật cũ nhất</option>
          <option value="discount">Giảm giá cao nhất</option>
          <option value="discount-asc">Giảm giá thấp nhất</option>
          <option value="ending">Sắp hết hạn</option>
          <option value="ending-last">Hết hạn xa nhất</option>
          <option value="name">Tên A–Z</option>
          <option value="name-desc">Tên Z–A</option>
        </select>

      </div>

      <div id="active-filters" class="active-filters" aria-live="polite"></div>

      <div class="status">
        <span id="status" role="status">Đang tải danh mục...</span>
        <span title="Lịch bắt đầu quét; thời gian hoàn tất có thể khác tùy nguồn">QUÉT: 00:00 · 06:00 · 12:00 · 18:00 (GMT+7)</span>
      </div>

      <section id="scan-loading" class="scan-loading" role="status" aria-label="Tiến độ cập nhật danh mục" aria-live="off">
        <div class="scan-scene scan-scene-left" aria-hidden="true"></div>
        <div class="scan-scene scan-scene-right" aria-hidden="true"></div>
        <div class="scan-shell">
          <div class="scan-topbar">
            <div class="scan-top-brand">
              <img src="/logo.png?v=__FG_VERSION__" alt="" decoding="async" aria-hidden="true">
              <span>Free<strong>Games</strong></span>
              <span class="scan-top-divider" aria-hidden="true"></span>
              <small>KHÁM PHÁ ƯU ĐÃI</small>
            </div>
            <button id="scan-dismiss" class="scan-dismiss" type="button" aria-label="Đóng màn hình quét để xem danh mục">
              Xem danh mục
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
            </button>
          </div>

          <div class="scan-content">
            <div class="scan-hero-icon" aria-hidden="true">
              <span class="scan-orbit" aria-hidden="true"></span>
              <svg class="scan-search-symbol" viewBox="0 0 100 100" fill="none" focusable="false">
                <defs>
                  <linearGradient id="scan-search-gradient" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#ffc19b"/>
                    <stop offset="55%" stop-color="#ff9559"/>
                    <stop offset="100%" stop-color="#ed612d"/>
                  </linearGradient>
                </defs>
                <circle cx="42" cy="41" r="25" stroke="url(#scan-search-gradient)" stroke-width="7"/>
                <path d="M61 60L80 79" stroke="#ff9559" stroke-width="10" stroke-linecap="round"/>
                <path d="M30 41L39 50L55 33" stroke="#fff3e9" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>

            <p class="scan-overline"><span></span> FREEGAMES · TÌM KIẾM ƯU ĐÃI <span></span></p>
            <h3>Đang tìm game &amp; assets <em>mới nhất</em></h3>
            <p id="scan-message" class="scan-message" aria-live="polite">Đang kiểm tra giá và tình trạng ưu đãi ở các cửa hàng.</p>

            <div class="scan-panel">
              <div class="scan-panel-head">
                <div class="scan-panel-label">
                  <span class="scan-panel-symbol" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 11a8 8 0 0 0-14.1-5M4 4v5h5M4 13a8 8 0 0 0 14.1 5M20 20v-5h-5"/></svg>
                  </span>
                  <span class="scan-panel-title">Đang quét các cửa hàng</span>
                  <span id="scan-count" class="scan-count">0/6 cửa hàng</span>
                </div>
                <span id="scan-percent" class="scan-percent">0%</span>
              </div>
              <div class="scan-track" id="scan-progress-track" role="progressbar" aria-label="Tiến độ kiểm tra cửa hàng" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <span id="scan-progress" style="width:0%"></span>
              </div>
              <div id="scan-stores" class="scan-stores" aria-label="Tiến độ từng cửa hàng"></div>
              <div class="scan-note">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.5"/></svg>
                <span>Dữ liệu được đối chiếu với các cửa hàng chính thức. Bạn có thể xem danh mục trong lúc hệ thống tiếp tục cập nhật.</span>
              </div>
            </div>

            <div class="scan-highlights" aria-label="Tính năng FreeGames">
              <div class="scan-highlight">
                <span class="scan-highlight-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m13 2-9 12h7l-1 8 10-13h-7z"/></svg></span>
                <span><strong>Cập nhật tự động</strong><small>Thông tin mới từ nhiều nguồn</small></span>
              </div>
              <div class="scan-highlight">
                <span class="scan-highlight-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9zm-8 12h4"/></svg></span>
                <span><strong>Thông báo ưu đãi</strong><small>Theo dõi qua Messenger</small></span>
              </div>
              <div class="scan-highlight">
                <span class="scan-highlight-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 2 9 5-9 5-9-5 9-5zm-9 10 9 5 9-5M3 17l9 5 9-5"/></svg></span>
                <span><strong>Nhiều nền tảng</strong><small>Steam, Epic, GOG, itch.io, Unity, Fab</small></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div id="grid" class="grid" aria-live="polite"></div>
      <div id="page-loading" class="page-loading" hidden role="status" aria-live="polite">
        <span class="page-loading-spinner" aria-hidden="true"></span>
        <span>Đang tải trang sản phẩm từ danh sách đã lưu…</span>
      </div>
      <nav id="pagination" class="pagination" aria-label="Chuyển trang sản phẩm" hidden></nav>

    </div>

  </div>

</main>

<section class="wrap info">

  <article>
    <b>01 / TÌM KIẾM</b>
    <h3>Lọc theo nhu cầu</h3>
    <p>
      Chọn game miễn phí, game và Assets
      đang giảm giá hoặc bản chơi thử.
    </p>
  </article>

  <article>
    <b>02 / ĐỐI CHIẾU</b>
    <h3>Xem giá và loại sản phẩm</h3>
    <p>
      Game Demo không phải bản đầy đủ;
      game giảm giá không phải game tặng miễn phí.
    </p>
  </article>

  <article>
    <b>03 / TRUY CẬP</b>
    <h3>Mở trang chính thức</h3>
    <p>
      Kiểm tra điều kiện và giá tại cửa hàng
      trước khi nhận hoặc mua.
    </p>
  </article>

</section>

<footer class="footer">
  <div class="wrap">

    <div class="footer-inner">
      <div>
        <h2>FreeGames</h2>
        <p>
          Tổng hợp game miễn phí, game giảm giá,
          game demo và Assets phát triển game.
        </p>
      </div>

      <nav class="footer-links">
        <a href="#catalog">Khám phá</a>
        <a href="#mien-tru-trach-nhiem">Miễn trừ trách nhiệm</a>
        <a href="https://www.facebook.com/__FG_PAGE_ID__" target="_blank" rel="noopener noreferrer">Facebook</a>
        <a href="https://m.me/__FG_PAGE_ID__" target="_blank" rel="noopener noreferrer">Messenger</a>
      </nav>
    </div>

    <details class="legal" id="mien-tru-trach-nhiem">
      <summary class="legal-summary" id="legal-heading">
        <span>MIỄN TRỪ TRÁCH NHIỆM &amp; THÔNG TIN PHÁP LÝ</span>
        <span class="legal-more" aria-hidden="true">+</span>
      </summary>
      <div class="legal-content">
      <p><strong>1. Bản chất dịch vụ và tính độc lập.</strong> FreeGames là trang tổng hợp, giới thiệu và dẫn liên kết đến game, bản chơi thử, ưu đãi và tài nguyên phát triển game của bên thứ ba. FreeGames không trực tiếp bán, cấp giấy phép, phân phối hoặc quản lý giao dịch của các sản phẩm được giới thiệu, trừ khi có thông báo riêng nêu rõ. Việc xuất hiện tên cửa hàng hoặc nhãn hiệu không đồng nghĩa với quan hệ hợp tác, tài trợ hay chứng thực chính thức.</p>
      <p><strong>2. Độ chính xác và thời điểm thông tin.</strong> Tên sản phẩm, ảnh, giá gốc, giá giảm, mức giảm, mã khuyến mại, điều kiện, khu vực áp dụng và thời hạn ưu đãi được tổng hợp từ nguồn công khai và có thể thay đổi mà không báo trước. Thông tin có thể được cập nhật chậm, không đầy đủ hoặc khác theo tài khoản, khu vực, tiền tệ, thuế và thời điểm. Giá, điều kiện và khả năng nhận hoặc mua được xác định theo thông tin tại cửa hàng cung cấp ở thời điểm thực hiện giao dịch. FreeGames không cam kết mọi ưu đãi đều còn hiệu lực hay áp dụng cho mọi người dùng.</p>
      <p><strong>3. Liên kết và giao dịch với bên thứ ba.</strong> Khi mở liên kết ngoài, người dùng rời FG&amp;UA và sử dụng dịch vụ theo điều khoản, chính sách quyền riêng tư, thanh toán, hoàn tiền và hỗ trợ của bên thứ ba. FreeGames không kiểm soát, bảo đảm tính liên tục, chất lượng, tính hợp pháp của mọi nội dung bên ngoài hoặc kết quả của từng giao dịch. Mọi khoản thanh toán và yêu cầu hoàn tiền cần được trao đổi trực tiếp với đơn vị bán hoặc nền tảng giao dịch tương ứng.</p>
      <p><strong>4. Bản quyền, nhãn hiệu và giấy phép sử dụng.</strong> Tên thương mại, logo, ảnh bìa, hình ảnh minh họa và nội dung liên quan đến sản phẩm thuộc quyền của chủ sở hữu tương ứng. Việc dẫn nguồn, hiển thị thông tin hoặc liên kết không chuyển giao quyền sở hữu trí tuệ và không đồng nghĩa với việc cấp quyền sử dụng hay phân phối lại sản phẩm. Người dùng cần tuân thủ giấy phép của từng trò chơi, asset và nền tảng, đặc biệt đối với điều kiện sử dụng thương mại, phân phối lại và giới hạn số lượng chỗ ngồi/thiết bị.</p>
      <p><strong>5. Trách nhiệm và giới hạn trách nhiệm.</strong> FreeGames nỗ lực cung cấp thông tin hữu ích, nhưng không đưa ra bảo đảm tuyệt đối về tính chính xác, đầy đủ hoặc sẵn có của thông tin hay dịch vụ bên thứ ba. Trong phạm vi pháp luật cho phép, FreeGames không chịu trách nhiệm đối với thiệt hại phát sinh chỉ từ việc người dùng dựa vào thông tin đã cũ hoặc tự nguyện thực hiện giao dịch trên nền tảng khác. Điều khoản này không nhằm loại trừ hoặc hạn chế những trách nhiệm mà pháp luật bắt buộc phải thực hiện hay các quyền hợp pháp của người tiêu dùng.</p>
      <p><strong>6. Thông báo Messenger, dữ liệu và quyền riêng tư.</strong> Khi người dùng chủ động nhắn tin, yêu cầu theo dõi hoặc chọn cửa hàng, hệ thống có thể xử lý mã định danh cuộc trò chuyện, lựa chọn theo dõi, thời điểm tương tác và lịch sử gửi thông báo để thực hiện tính năng được yêu cầu. Người dùng có thể chọn dừng thông báo trong Messenger. FreeGames không yêu cầu người dùng cung cấp mật khẩu đăng nhập cửa hàng hoặc thông tin thẻ thanh toán qua tin nhắn.</p>
      <p><strong>7. Phản hồi, khiếu nại và yêu cầu chỉnh sửa.</strong> Để báo lỗi giá, thời hạn, liên kết, yêu cầu điều chỉnh thông tin hoặc phản ánh vấn đề về nội dung và quyền sở hữu trí tuệ, vui lòng liên hệ qua <a href="https://m.me/__FG_PAGE_ID__" target="_blank" rel="noopener noreferrer">Messenger của FreeGames</a>. Đối với vấn đề mua hàng, hoàn tiền, tài khoản hoặc giấy phép sản phẩm, người dùng cần đồng thời liên hệ cửa hàng có liên quan.</p>
      <p><strong>8. Minh bạch và tuân thủ pháp luật.</strong> Trang giới thiệu liên kết đến dịch vụ do các bên thứ ba vận hành; nghĩa vụ công bố thông tin, đăng ký hoặc thông báo website, bảo vệ dữ liệu cá nhân và quyền người tiêu dùng sẽ được thực hiện theo quy định áp dụng tương ứng với mô hình hoạt động thực tế. Nội dung miễn trừ không thay thế chính sách bảo mật, điều khoản sử dụng hoặc các thông tin bắt buộc phải công khai nếu pháp luật yêu cầu. Mọi khoản hoa hồng liên kết hoặc hợp tác thương mại, nếu có, cần được công bố minh bạch tại vị trí phù hợp.</p>
      <p><strong>9. Phạm vi áp dụng.</strong> Nội dung này áp dụng cho thông tin giới thiệu và liên kết trên FreeGames cùng các bài đăng hoặc tin nhắn liên quan. Trường hợp quy định pháp luật bắt buộc có nội dung khác, quy định pháp luật được ưu tiên áp dụng. FG&amp;UA có thể cập nhật nội dung miễn trừ này khi có thay đổi thực tế về dịch vụ hoặc quy định liên quan.</p>
      </div>
    </details>

    <div class="foot-bottom">
      <span>© FreeGames</span>
      <span class="footer-version">FG&amp;UA <strong>V__FG_VERSION__</strong></span>
    </div>

  </div>
</footer>

<!-- Support panel: public details come only from /donate/config.json after upload. -->
<button id="coffee-open" class="coffee-float" type="button"
  aria-haspopup="dialog" aria-controls="coffee-dialog" aria-label="Mời cà phê" title="Mời cà phê">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z"/>
    <path d="M16 9h2a3 3 0 0 1 0 6h-2M3 22h15M7 3v2M12 3v2"/>
  </svg>
  <span>Mời cà phê</span>
</button>
<dialog id="coffee-dialog" class="coffee-dialog" aria-labelledby="coffee-title"
  aria-describedby="coffee-subtitle">
  <div class="coffee-panel">
    <div class="coffee-head">
      <span class="coffee-eyebrow">ỦNG HỘ DỰ ÁN FREEGAMES</span>
      <button id="coffee-close" type="button" class="coffee-close"
        aria-label="Đóng thông tin ủng hộ">×</button>
    </div>
    <h2 id="coffee-title">Mời FreeGames một ly cà phê</h2>
    <p id="coffee-subtitle">Đóng góp tự nguyện giúp duy trì và phát triển trang.</p>
    <div id="coffee-details" class="coffee-details" aria-live="polite">
      <p class="coffee-loading">Đang tải thông tin ủng hộ…</p>
    </div>
    <p class="coffee-footnote">Bạn không cần thanh toán để xem hoặc nhận ưu đãi trên FreeGames.</p>
  </div>
</dialog>

<div id="interaction-feedback" class="interaction-feedback" role="status"
  aria-live="polite" aria-atomic="true" hidden>
  <span class="interaction-feedback-icon" aria-hidden="true"></span>
  <span id="interaction-feedback-text">Đang tải dữ liệu…</span>
  <button id="interaction-feedback-retry" type="button" hidden>Thử lại</button>
  <button id="interaction-feedback-dismiss" type="button" aria-label="Đóng thông báo">×</button>
</div>
<button id="fg-back-top" class="fg-back-top" type="button" tabindex="-1"
  aria-hidden="true" aria-label="Lên đầu trang" title="Lên đầu trang">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>
</button>
<script type="module" src="/js/cursor-overlay.js?v=__FG_VERSION__"></script>
<script type="module" src="/js/coffee-dock.js?v=__FG_VERSION__"></script>
<script type="module" src="/app.js?v=__FG_VERSION__"></script>

</body>
</html>`;
