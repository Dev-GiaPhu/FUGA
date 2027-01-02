const API_ROOT = "/api/game-assets";
const PAGE_SIZE = 16;
const usageLabels = {
  student: "Học tập / bài tập",
  personal: "Dự án cá nhân",
  commercial: "Dự án thương mại",
  other: "Khác"
};

const catalogApp = document.querySelector("#catalog-app");
const adminApp = document.querySelector("#admin-app");
const isAdminPage = location.pathname === "/quanli" || location.pathname === "/quanli/";
setupThemeToggle();
if (isAdminPage) {
  catalogApp.hidden = true;
  adminApp.hidden = false;
  startAdmin();
} else {
  startCatalog();
}

async function fetchJson(path, options = {}) {
  const response = await fetch(API_ROOT + path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  let data = {};
  try { data = await response.json(); } catch { /* A non-JSON response gets a general message below. */ }
  if (!response.ok || data.ok === false) throw new Error(data.error || "Không thể hoàn tất yêu cầu. Hãy thử lại.");
  return data;
}

function setMessage(element, text, kind = "") {
  if (!element) return;
  element.textContent = text;
  element.classList.toggle("is-error", kind === "error");
  element.classList.toggle("is-success", kind === "success");
}

function setupThemeToggle() {
  const brandLogo = document.querySelector(".brand-logo");
  if (brandLogo) {
    const showLogo = () => { if (brandLogo.naturalWidth > 0) brandLogo.classList.add("is-ready"); };
    if (brandLogo.complete) showLogo();
    else brandLogo.addEventListener("load", showLogo, { once: true });
  }
  const toggle = document.querySelector("#theme-toggle");
  const label = document.querySelector("#theme-label");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!toggle) return;
  const apply = (theme, save = false) => {
    const mode = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = mode;
    toggle.setAttribute("aria-pressed", String(mode === "dark"));
    const next = mode === "dark" ? "sáng" : "tối";
    toggle.setAttribute("aria-label", "Chuyển sang giao diện " + next);
    toggle.title = "Chuyển sang giao diện " + next;
    if (label) label.textContent = mode === "dark" ? "Giao diện tối" : "Giao diện sáng";
    meta?.setAttribute("content", mode === "dark" ? "#101114" : "#f5f2ef");
    if (save) window.FGEcosystemTheme?.save(mode);
  };
  toggle.addEventListener("click", () => apply(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true));
  apply(document.documentElement.dataset.theme, false);
}

function makeTag(text) {
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = text;
  return tag;
}

function formatBytes(value) {
  const size = Number(value || 0);
  if (!size) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const index = Math.min(Math.floor(Math.log(size) / Math.log(1024)), units.length - 1);
  return (size / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1) + " " + units[index];
}

function tierName(value) {
  const names = [
    "Cơ bản · 2D, giao diện, âm thanh",
    "Cộng thêm 3D và hoạt ảnh",
    "Cộng thêm hiệu ứng và công cụ",
    "Toàn bộ nhóm, gồm mẫu game"
  ];
  const tier = Number(value);
  return tier >= 1 && tier <= names.length
    ? "Hạng " + tier + " · " + names[tier - 1]
    : ("Hạng " + (tier || "—"));
}

function planDurationLabel(plan) {
  const days = Math.round(Number(plan?.duration_seconds || 0) / 86400);
  if (days === 30) return "1 tháng";
  if (days > 0) return days + " ngày";
  return "";
}

function accountUrl(assetId = "") {
  const returnTo = new URL(window.location.href);
  returnTo.hash = "";
  if (assetId) returnTo.searchParams.set("asset", String(assetId));
  else returnTo.searchParams.delete("asset");
  return "https://accounts.fgassets.id.vn/?next=" + encodeURIComponent(returnTo.toString()) + "#membership";
}

function startCatalog() {
  const grid = document.querySelector("#asset-grid");
  const status = document.querySelector("#catalog-status");
  const emptyState = document.querySelector("#empty-state");
  const filters = document.querySelector("#type-filters");
  const searchInput = document.querySelector("#asset-search");
  const sortSelect = document.querySelector("#asset-sort");
  const pagination = document.querySelector("#pagination");
  const detailDialog = document.querySelector("#detail-dialog");
  const requestDialog = document.querySelector("#request-dialog");
  const requestForm = document.querySelector("#request-form");
  const requestMessage = document.querySelector("#request-message");
  const requestAssetName = document.querySelector("#request-asset-name");
  const requestPrivacyNote = document.querySelector("#request-privacy-note");
  const requestSuccess = document.querySelector("#request-success");
  const requestSuccessAsset = document.querySelector("#request-success-asset");
  const requestSuccessClose = document.querySelector("#request-success-close");
  const downloadDialog = document.querySelector("#download-dialog");
  const downloadForm = document.querySelector("#download-form");
  const downloadMessage = document.querySelector("#download-message");
  const downloadAssetName = document.querySelector("#download-asset-name");
  const openRequestDownloadButton = document.querySelector("#open-request-download");
  const detailRequestButton = document.querySelector("#detail-request");
  const detailTitle = document.querySelector("#detail-title");
  const detailImage = document.querySelector("#detail-image");
  const detailCoverWrap = detailImage?.closest(".detail-cover-wrap");
  const detailVideo = document.querySelector("#detail-video");
  const detailThumbnails = document.querySelector("#detail-thumbnails");
  const detailTags = document.querySelector("#detail-tags");
  const detailPackage = document.querySelector("#detail-package");
  const detailSource = document.querySelector("#detail-source");
  const detailTier = document.querySelector("#detail-tier");
  const detailSize = document.querySelector("#detail-size");
  const detailFileStatus = document.querySelector("#detail-file-status");
  const detailPlan = document.querySelector("#detail-plan");
  const downloadHeading = document.querySelector("#download-heading");
  const downloadHelp = document.querySelector("#download-help");
  const memberDownloadButton = document.querySelector("#member-download");
  const membershipDownloadHelp = document.querySelector("#membership-download-help");
  const accountLink = document.querySelector("#account-link");
  if (accountLink) accountLink.href = accountUrl();

  let catalog = [];
  let available = new Set();
  let accessMetadata = new Map();
  let accessCatalogState = "loading";
  let plans = [];
  let plansCatalogState = "loading";
  let selectedAsset = null;
  let requestAssetId = "";
  let requestDownloadAssetId = "";
  let galleryMedia = [];
  let galleryIndex = 0;
  let membershipAccess = null;
  let selectedType = "Tất cả";
  let currentPage = 1;
  let detailRequestId = 0;

  function filteredAssets() {
    const query = searchInput.value.trim().toLocaleLowerCase("vi");
    const catalogOrder = new Map(catalog.map((asset, index) => [asset.id, index]));
    const matches = catalog.filter(asset => {
      const typeMatches = selectedType === "Tất cả" || asset.tags.includes(selectedType);
      const searchMatches = !query || [asset.name, asset.type, asset.packageName].join(" ").toLocaleLowerCase("vi").includes(query);
      return typeMatches && searchMatches;
    });
    return matches.sort((left, right) => {
      const mode = sortSelect.value;
      if (mode === "newest" || mode === "oldest") {
        const leftCreatedAt = Date.parse(left.createdAt || "");
        const rightCreatedAt = Date.parse(right.createdAt || "");
        const hasLeftTimestamp = Number.isFinite(leftCreatedAt);
        const hasRightTimestamp = Number.isFinite(rightCreatedAt);
        let order;
        if (hasLeftTimestamp && hasRightTimestamp && leftCreatedAt !== rightCreatedAt) {
          order = rightCreatedAt - leftCreatedAt;
        } else if (hasLeftTimestamp !== hasRightTimestamp) {
          order = hasLeftTimestamp ? -1 : 1;
        } else {
          order = catalogOrder.get(right.id) - catalogOrder.get(left.id);
        }
        return mode === "newest" ? order : -order;
      }
      const order = left.name.localeCompare(right.name, "vi", { sensitivity: "base" });
      return mode === "name-desc" ? -order : order;
    });
  }

  function renderFilters() {
    const types = ["Tất cả", ...new Set(catalog.flatMap(asset => asset.tags))];
    filters.replaceChildren();
    for (const type of types) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter-button";
      button.textContent = type;
      button.setAttribute("aria-pressed", String(selectedType === type));
      button.addEventListener("click", () => {
        selectedType = type;
        currentPage = 1;
        renderFilters();
        renderAssets();
      });
      filters.append(button);
    }
  }

  function renderGalleryThumbnails() {
    detailThumbnails.replaceChildren();
    galleryMedia.forEach((item, position) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "detail-thumbnail" + (item.type === "video" ? " detail-thumbnail-video" : "");
      button.setAttribute("aria-label", (item.type === "video" ? "Xem video " : "Xem ảnh ") + (position + 1));
      button.setAttribute("aria-current", "false");
      if (item.poster || item.type === "image") {
        const image = document.createElement("img");
        image.src = item.poster || item.url;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.referrerPolicy = "no-referrer";
        button.append(image);
      }
      if (item.type === "video") {
        const play = document.createElement("span");
        play.className = "detail-thumbnail-play";
        play.setAttribute("aria-hidden", "true");
        button.append(play);
      }
      button.addEventListener("click", () => showGalleryMedia(position));
      detailThumbnails.append(button);
    });
    const hasMultipleItems = galleryMedia.length > 1;
    document.querySelector("#gallery-prev").hidden = !hasMultipleItems;
    document.querySelector("#gallery-next").hidden = !hasMultipleItems;
    detailThumbnails.hidden = !hasMultipleItems;
  }

  function showGalleryMedia(index) {
    if (!galleryMedia.length) {
      detailImage.hidden = true;
      detailVideo.hidden = true;
      if (detailCoverWrap) detailCoverWrap.style.aspectRatio = "16 / 9";
      return;
    }
    galleryIndex = (index + galleryMedia.length) % galleryMedia.length;
    const item = galleryMedia[galleryIndex];
    if (detailCoverWrap) detailCoverWrap.style.aspectRatio = "16 / 9";
    detailVideo.replaceChildren();
    if (item.type === "video") {
      detailImage.hidden = true;
      detailVideo.hidden = false;
      if (item.provider === "youtube" || item.provider === "vimeo") {
        const frame = document.createElement("iframe");
        frame.src = item.url;
        frame.title = (selectedAsset?.name || "Tài nguyên game") + " – video xem trước";
        frame.loading = "lazy";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow = "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.allowFullscreen = true;
        detailVideo.append(frame);
      } else {
        const video = document.createElement("video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.src = item.url;
        if (item.poster) video.poster = item.poster;
        detailVideo.append(video);
      }
    } else {
      detailVideo.hidden = true;
      detailImage.hidden = false;
      const updateMediaAspectRatio = () => {
        if (detailCoverWrap && detailImage.naturalWidth > 0 && detailImage.naturalHeight > 0) {
          detailCoverWrap.style.aspectRatio = detailImage.naturalWidth + " / " + detailImage.naturalHeight;
        }
      };
      detailImage.onload = updateMediaAspectRatio;
      detailImage.src = item.url;
      if (detailImage.complete) updateMediaAspectRatio();
      detailImage.alt = "Ảnh " + (galleryIndex + 1) + " trong " + galleryMedia.length + ": " + (selectedAsset?.name || "tài nguyên game");
      detailImage.referrerPolicy = "no-referrer";
    }
    const thumbnails = detailThumbnails.querySelectorAll(".detail-thumbnail");
    thumbnails.forEach((button, position) => {
      const active = position === galleryIndex;
      button.classList.toggle("is-current", active);
      button.setAttribute("aria-current", String(active));
      if (active) {
        const left = button.offsetLeft;
        const right = left + button.offsetWidth;
        if (left < detailThumbnails.scrollLeft) detailThumbnails.scrollTo({ left, behavior: "smooth" });
        else if (right > detailThumbnails.scrollLeft + detailThumbnails.clientWidth) {
          detailThumbnails.scrollTo({ left: right - detailThumbnails.clientWidth, behavior: "smooth" });
        }
      }
    });
  }

  function setGalleryMedia(items, preserveUrl = "") {
    const seen = new Set();
    galleryMedia = items.filter(item => {
      if (!item || !["image", "video"].includes(item.type) || typeof item.url !== "string" || !item.url) return false;
      const key = item.type + ":" + item.url;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 40);
    const preservedIndex = preserveUrl ? galleryMedia.findIndex(item => item.url === preserveUrl) : -1;
    galleryIndex = preservedIndex >= 0 ? preservedIndex : 0;
    renderGalleryThumbnails();
    showGalleryMedia(galleryIndex);
  }

  function recommendedPlan(metadata) {
    const tier = Number(metadata?.requiredTier || 0);
    const size = Number(metadata?.sizeBytes || 0);
    if (!tier || !size) return null;
    return plans
      .filter(plan => Number(plan.enabled) === 1 && Number(plan.price_vnd) >= 1000 &&
        Number(plan.access_tier) >= tier && Number(plan.quota_bytes) >= size)
      .sort((a, b) => Number(a.duration_seconds) - Number(b.duration_seconds) || Number(a.price_vnd) - Number(b.price_vnd))[0] || null;
  }

  function showAssetMetadata(metadata) {
    const requiredTier = Number(metadata?.requiredTier);
    const sizeBytes = Number(metadata?.sizeBytes);
    const tierReady = Number.isInteger(requiredTier) && requiredTier >= 1 && requiredTier <= 4;
    const sizeReady = Number.isSafeInteger(sizeBytes) && sizeBytes > 0;
    detailTier.textContent = tierReady ? tierName(requiredTier) : "Chưa được đồng bộ";
    detailSize.textContent = sizeReady ? formatBytes(sizeBytes) : "Chưa được đồng bộ";
    const plan = tierReady && sizeReady ? recommendedPlan(metadata) : null;
    if (plan) {
      const duration = planDurationLabel(plan);
      const planName = String(plan.name || "").trim();
      const hasTermAtEnd = duration && planName.toLocaleLowerCase("vi").endsWith(duration.toLocaleLowerCase("vi"));
      const displayName = hasTermAtEnd
        ? planName.slice(0, -duration.length).trim().replace(/[·|–—-] *$/u, "").trim() || planName
        : planName;
      detailPlan.textContent = displayName +
        (duration ? " · " + duration : "") +
        " · " + new Intl.NumberFormat("vi-VN").format(Number(plan.price_vnd)) + " ₫";
    } else if (!tierReady || !sizeReady) {
      detailPlan.textContent = "Chưa thể xác định gói";
    } else if (plansCatalogState !== "loaded") {
      detailPlan.textContent = "Chưa tải được danh sách gói";
    } else if (!plans.some(plan => Number(plan.enabled) === 1)) {
      detailPlan.textContent = plans.length ? "Các gói chưa mở bán" : "Chưa có gói phù hợp";
    } else {
      detailPlan.textContent = "Chưa có gói đáp ứng hạng và dung lượng";
    }
  }

  function setDownloadState({ heading, help, button, disabled, action = "account" }) {
    downloadHeading.textContent = heading;
    downloadHelp.textContent = help;
    membershipDownloadHelp.textContent = "";
    memberDownloadButton.textContent = button;
    memberDownloadButton.disabled = Boolean(disabled);
    memberDownloadButton.dataset.action = action;
  }

  function applyMembershipState(metadata, result) {
    const ready = available.has(selectedAsset.id);
    showAssetMetadata(metadata);
    detailFileStatus.textContent = ready ? "Tệp đã sẵn sàng" : "Đang cập nhật tệp";
    if (!ready) {
      setDownloadState({
        heading: "Tệp chưa sẵn sàng",
        help: "Tệp sẽ xuất hiện ở đây sau khi được đồng bộ vào thư viện.",
        button: "Đang cập nhật tệp",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    const requiredTier = Number(metadata?.requiredTier);
    const sizeBytes = Number(metadata?.sizeBytes);
    if (!Number.isInteger(requiredTier) || requiredTier < 1 || requiredTier > 4 ||
        !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) {
      detailFileStatus.textContent = "Thiếu thông tin tải";
      setDownloadState({
        heading: "Chưa thể chọn gói",
        help: "Hạng hoặc dung lượng chưa được đồng bộ đầy đủ. Hãy quay lại sau khi thông tin tài nguyên được cập nhật.",
        button: "Chưa đủ thông tin",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    if (metadata.distributionStatus !== "allowed") {
      detailFileStatus.textContent = "Chưa mở phân phối";
      setDownloadState({
        heading: "Tệp đang được kiểm tra",
        help: "Tệp chưa thể tải cho đến khi quyền phân phối được xác nhận.",
        button: "Chưa thể tải",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    if (!result?.authenticated) {
      setDownloadState({
        heading: "Đăng nhập để chọn gói",
        help: "Một tài khoản FG Assets dùng chung. Gói sẽ hiện rõ giá, thời hạn và hạn mức trước khi thanh toán.",
        button: "Đăng nhập để chọn gói",
        disabled: false,
        action: "account"
      });
      return;
    }
    if (result.reason === "no_active_plan") {
      setDownloadState({
        heading: "Chọn gói thành viên",
        help: "Tài khoản đã đăng nhập nhưng chưa có gói còn hiệu lực.",
        button: "Xem các gói",
        disabled: false,
        action: "account"
      });
      return;
    }
    if (result.reason === "rights_unverified") {
      detailFileStatus.textContent = "Chưa mở phân phối";
      setDownloadState({
        heading: "Tệp đang được kiểm tra",
        help: "Tệp chưa thể tải cho đến khi quyền phân phối được xác nhận.",
        button: "Chưa thể tải",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    if (result.reason === "tier_locked") {
      setDownloadState({
        heading: "Gói hiện tại chưa đủ hạng",
        help: "Tài nguyên cần " + tierName(metadata?.requiredTier) + ". Gói hiện tại: hạng " + result.subscription?.accessTier + ".",
        button: "Tìm gói phù hợp",
        disabled: false,
        action: "account"
      });
      return;
    }
    if (result.reason === "daily_limit") {
      const today = Number(result.subscription?.downloadsToday || 0);
      const limit = Number(result.subscription?.dailyDownloadLimit || 0);
      setDownloadState({
        heading: "Đã hết lượt tải hôm nay",
        help: "Bạn đã dùng " + today + "/" + limit + " lượt. Hạn mức làm mới lúc 00:00 (giờ Việt Nam).",
        button: "Đã hết lượt hôm nay",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    if (result.reason === "quota_exceeded") {
      setDownloadState({
        heading: "Không đủ dung lượng còn lại",
        help: "Tệp " + formatBytes(metadata?.sizeBytes) + " lớn hơn dung lượng còn lại của gói.",
        button: "Xem các gói",
        disabled: false,
        action: "account"
      });
      return;
    }
    if (result.reason === "concurrency_limit") {
      setDownloadState({
        heading: "Đang dùng hết lượt tải đồng thời",
        help: "Chờ một lượt tải đang chạy kết thúc rồi thử lại.",
        button: "Tải đang bận",
        disabled: true,
        action: "disabled"
      });
      return;
    }
    setDownloadState({
      heading: "Gói của bạn đáp ứng yêu cầu",
      help: result.subscription?.plan + " · còn " + formatBytes(result.subscription?.remainingBytes) +
        " · đã dùng " + Number(result.subscription?.downloadsToday || 0) + "/" + Number(result.subscription?.dailyDownloadLimit || 0) + " lượt hôm nay" +
        " · tốc độ tối đa " + formatBytes(result.subscription?.speedBytesPerSecond) + "/giây.",
      button: "Tải xuống · " + formatBytes(metadata?.sizeBytes),
      disabled: false,
      action: "download"
    });
  }

  async function openDetails(asset) {
    selectedAsset = asset;
    const requestId = ++detailRequestId;
    membershipAccess = null;
    detailTitle.textContent = asset.name;
    detailPackage.textContent = asset.packageName || "Gói tải được quản lý trong tài khoản FG Assets";
    detailTags.replaceChildren(...(asset.tags || []).map(makeTag));
    detailSource.href = asset.sourceUrl;
    detailTier.textContent = "Đang kiểm tra";
    detailSize.textContent = "Đang kiểm tra";
    detailFileStatus.textContent = available.has(asset.id) ? "Đã đồng bộ tệp" : "Đang cập nhật tệp";
    detailPlan.textContent = "Đang kiểm tra gói";
    const initialMetadata = accessMetadata.get(String(asset.id));
    if (initialMetadata) showAssetMetadata(initialMetadata);
    setDownloadState({
      heading: "Đang kiểm tra gói",
      help: "Đang lấy hạng, dung lượng và quyền truy cập hiện tại.",
      button: "Đang kiểm tra quyền tải…",
      disabled: true,
      action: "disabled"
    });
    setGalleryMedia(asset.imageUrl ? [{ type: "image", url: asset.imageUrl }] : []);
    detailDialog.showModal();

    try {
      const response = await fetch("https://accounts.fgassets.id.vn/api/platform/asset-access?assetId=" + encodeURIComponent(asset.id), {
        credentials: "include",
        cache: "no-store"
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false) throw new Error(result.error || "Chưa kiểm tra được gói.");
      if (requestId !== detailRequestId || selectedAsset?.id !== asset.id) return;
      membershipAccess = result;
      if (result.asset) accessMetadata.set(String(asset.id), result.asset);
      applyMembershipState(result.asset || initialMetadata, result);
    } catch {
      if (requestId !== detailRequestId || selectedAsset?.id !== asset.id) return;
      applyMembershipState(initialMetadata, null);
      if (initialMetadata) {
        setDownloadState({
          heading: "Chưa kiểm tra được tài khoản",
          help: "Thông tin hạng và dung lượng vẫn ở trên. Hãy thử lại sau khi kết nối tài khoản FG Assets.",
          button: "Mở trang tài khoản",
          disabled: false,
          action: "account"
        });
      } else {
        setDownloadState({
          heading: "Đang cập nhật thông tin tài nguyên",
          help: "Chưa đồng bộ đủ hạng và dung lượng để chọn gói. Hãy thử lại sau khi dữ liệu được cập nhật.",
          button: "Chưa thể tải",
          disabled: true,
          action: "disabled"
        });
      }
    }

    fetchJson("/source-images?assetId=" + encodeURIComponent(asset.id)).then(result => {
      if (requestId !== detailRequestId || selectedAsset?.id !== asset.id) return;
      const fetchedMedia = Array.isArray(result.media)
        ? result.media
        : (Array.isArray(result.imageUrls) ? result.imageUrls.map(url => ({ type: "image", url })) : []);
      if (asset.imageUrl && !fetchedMedia.some(item => item?.type === "image" && item.url === asset.imageUrl)) {
        fetchedMedia.push({ type: "image", url: asset.imageUrl });
      }
      const currentUrl = galleryMedia[galleryIndex]?.url || asset.imageUrl || "";
      setGalleryMedia(fetchedMedia, currentUrl);
    }).catch(() => {});
  }

  function makeCard(asset) {
    const card = document.createElement("article");
    card.className = "asset-card";
    const open = document.createElement("button");
    open.type = "button";
    open.className = "asset-card-open";
    open.setAttribute("aria-label", "Mở chi tiết: " + asset.name);
    const imageWrap = document.createElement("span");
    imageWrap.className = "asset-card-image-wrap";
    const image = document.createElement("img");
    image.className = "asset-card-image";
    image.src = asset.imageUrl || "";
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
    imageWrap.append(image);
    const body = document.createElement("span");
    body.className = "asset-card-body";
    const tags = document.createElement("span");
    tags.className = "card-tag-row";
    for (const tag of (asset.tags || []).slice(0, 3)) tags.append(makeTag(tag));
    const title = document.createElement("strong");
    title.className = "asset-card-title";
    title.textContent = asset.name;
    body.append(tags, title);
    const metadata = accessMetadata.get(String(asset.id));
    const spec = document.createElement("span");
    spec.className = "asset-card-spec";
    const requiredTier = Number(metadata?.requiredTier);
    const sizeBytes = Number(metadata?.sizeBytes);
    const hasDownloadMetadata = Number.isInteger(requiredTier) && requiredTier >= 1 && requiredTier <= 4 &&
      Number.isSafeInteger(sizeBytes) && sizeBytes > 0;
    spec.textContent = hasDownloadMetadata
      ? "Hạng " + requiredTier + " · " + formatBytes(sizeBytes)
      : accessCatalogState === "unavailable"
        ? "Không tải được thông tin gói"
        : "Chưa đủ thông tin tải";
    body.append(spec);
    if (asset.contributor) {
      const contributor = document.createElement("span");
      contributor.className = "asset-card-contributor";
      contributor.textContent = asset.contributor + " đóng góp";
      body.append(contributor);
    }
    const subtitle = document.createElement("span");
    subtitle.className = "asset-card-subtitle";
    subtitle.textContent = asset.sourceTitle?.includes("Unity Asset Store") ? "Unity Asset Store" : "Trang nguồn chính thức";
    body.append(subtitle);
    open.append(imageWrap, body);
    open.addEventListener("click", () => openDetails(asset));

    const footer = document.createElement("div");
    footer.className = "asset-card-footer";
    const ready = available.has(asset.id);
    const availability = document.createElement("span");
    availability.className = "availability-label" + (ready ? " is-ready" : "");
    availability.textContent = ready ? "Đã đồng bộ tệp" : "Đang cập nhật tệp";
    const details = document.createElement("span");
    details.className = "card-open-label";
    details.textContent = "Xem chi tiết";
    footer.append(availability, details);
    card.append(open, footer);
    return card;
  }

  function renderPagination(pageCount) {
    pagination.replaceChildren();
    if (pageCount <= 1) return;
    const addButton = (label, page, disabled = false, current = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "page-button";
      button.textContent = label;
      button.disabled = disabled;
      if (current) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => {
        currentPage = page;
        renderAssets();
        document.querySelector("#library-heading").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      pagination.append(button);
    };
    addButton("Trước", Math.max(1, currentPage - 1), currentPage === 1);
    const startPage = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
    for (let page = startPage; page <= Math.min(pageCount, startPage + 4); page += 1) {
      addButton(String(page), page, false, page === currentPage);
    }
    addButton("Sau", Math.min(pageCount, currentPage + 1), currentPage === pageCount);
  }

  function renderAssets() {
    const result = filteredAssets();
    const pageCount = Math.max(1, Math.ceil(result.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, pageCount);
    const start = (currentPage - 1) * PAGE_SIZE;
    grid.replaceChildren(...result.slice(start, start + PAGE_SIZE).map(makeCard));
    emptyState.hidden = result.length > 0;
    const knownMetadata = catalog.reduce((count, asset) => {
      const metadata = accessMetadata.get(String(asset.id));
      const tier = Number(metadata?.requiredTier);
      const size = Number(metadata?.sizeBytes);
      return count + (Number.isInteger(tier) && tier >= 1 && tier <= 4 &&
        Number.isSafeInteger(size) && size > 0 ? 1 : 0);
    }, 0);
    const missingMetadata = Math.max(0, catalog.length - knownMetadata);
    const statusParts = [
      result.length + " tài nguyên" + (selectedType === "Tất cả" ? "" : " · " + selectedType),
      "trang " + currentPage + "/" + pageCount
    ];
    if (accessCatalogState === "unavailable") {
      statusParts.push("Chưa tải được hạng và dung lượng; chưa thể chọn gói cho các tệp thiếu thông tin");
    } else if (missingMetadata) {
      statusParts.push(missingMetadata + " tài nguyên chưa đủ hạng hoặc dung lượng để chọn gói");
    }
    status.textContent = statusParts.join(" · ");
    renderPagination(pageCount);
  }

  function updateAccountLink() {
    fetch("https://accounts.fgassets.id.vn/api/platform/me", { credentials: "include", cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(result => {
        if (!result || !accountLink) return;
        const loggedIn = result.authenticated === true;
        accountLink.href = accountUrl();
        accountLink.setAttribute("aria-label", loggedIn ? "Mở tài khoản FG Assets" : "Đăng nhập tài khoản FG Assets");
        accountLink.querySelector("span").textContent = loggedIn ? "Tài khoản" : "Đăng nhập";
      })
      .catch(() => {});
  }

  async function loadAccessCatalog() {
    try {
      const response = await fetch("https://accounts.fgassets.id.vn/api/platform/asset-catalog", { credentials: "include", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok === false || !Array.isArray(result.assets)) {
        throw new Error("Chưa tải được hạng và dung lượng.");
      }
      for (const asset of result.assets) {
        if (asset && asset.id != null) accessMetadata.set(String(asset.id), asset);
      }
      accessCatalogState = "loaded";
    } catch {
      accessCatalogState = "unavailable";
    }
  }

  async function loadPlans() {
    try {
      const response = await fetch("https://accounts.fgassets.id.vn/api/platform/plans", { credentials: "include", cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.ok !== true || !Array.isArray(result.plans)) {
        throw new Error("Chưa tải được danh sách gói.");
      }
      plans = result.plans;
      plansCatalogState = "loaded";
    } catch {
      plansCatalogState = "unavailable";
    }
  }

  document.querySelectorAll("[data-close-dialog]").forEach(button => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  detailDialog.addEventListener("click", event => {
    if (event.target === detailDialog) detailDialog.close();
  });
  detailDialog.addEventListener("close", () => {
    detailRequestId += 1;
    selectedAsset = null;
    membershipAccess = null;
  });
  requestDialog.addEventListener("click", event => {
    if (event.target === requestDialog) requestDialog.close();
  });
  downloadDialog.addEventListener("click", event => {
    if (event.target === downloadDialog) downloadDialog.close();
  });
  openRequestDownloadButton.addEventListener("click", () => {
    if (!selectedAsset) return;
    requestDownloadAssetId = selectedAsset.id;
    downloadAssetName.textContent = selectedAsset.name;
    downloadForm.reset();
    setMessage(downloadMessage, "");
    detailDialog.close();
    downloadDialog.showModal();
  });
  downloadForm.addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(downloadForm);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "").trim();
    const emailField = downloadForm.elements.namedItem("email");
    const codeField = downloadForm.elements.namedItem("password");
    if (!email || !emailField.validity.valid) {
      setMessage(downloadMessage, "Nhập email hợp lệ đã dùng trong đơn.", "error");
      emailField.focus();
      return;
    }
    if (!/^[0-9]{6}$/.test(password)) {
      setMessage(downloadMessage, "Mã tải phải gồm đúng sáu chữ số.", "error");
      codeField.focus();
      return;
    }
    const submit = downloadForm.querySelector("button[type=submit]");
    submit.disabled = true;
    submit.textContent = "Đang xác thực…";
    setMessage(downloadMessage, "Đang kiểm tra mã tải…");
    try {
      await fetchJson("/download-ticket", {
        method: "POST",
        body: JSON.stringify({ assetId: requestDownloadAssetId, email, password })
      });
      setMessage(downloadMessage, "Mã hợp lệ. Đang chuẩn bị tệp…", "success");
      window.location.assign(API_ROOT + "/download/" + encodeURIComponent(requestDownloadAssetId));
    } catch (error) {
      setMessage(downloadMessage, error.message, "error");
    } finally {
      submit.disabled = false;
      submit.textContent = "Xác thực và tải";
    }
  });
  detailRequestButton.addEventListener("click", () => {
    if (!selectedAsset) return;
    requestAssetId = selectedAsset.id;
    requestAssetName.textContent = selectedAsset.name;
    requestForm.reset();
    requestForm.hidden = false;
    requestPrivacyNote.hidden = false;
    requestSuccess.hidden = true;
    requestSuccessAsset.textContent = "";
    requestMessage.hidden = false;
    setMessage(requestMessage, "");
    detailDialog.close();
    requestDialog.showModal();
  });
  requestSuccessClose.addEventListener("click", () => requestDialog.close());
  requestForm.addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(requestForm);
    const values = {
      assetId: requestAssetId,
      name: String(form.get("name") || "").trim(),
      email: String(form.get("email") || "").trim(),
      project: String(form.get("project") || "").trim(),
      usage: String(form.get("usage") || ""),
      reason: String(form.get("reason") || "").trim(),
      accepted: form.get("accepted") === "on"
    };
    let invalidField = null;
    let message = "";
    if (!values.name) { message = "Nhập họ tên của bạn."; invalidField = requestForm.elements.namedItem("name"); }
    else if (!values.email || !requestForm.elements.namedItem("email").validity.valid) { message = "Nhập địa chỉ Gmail hoặc email hợp lệ."; invalidField = requestForm.elements.namedItem("email"); }
    else if (!values.project) { message = "Nhập tên dự án hoặc nhóm."; invalidField = requestForm.elements.namedItem("project"); }
    else if (!["student", "personal", "commercial", "other"].includes(values.usage)) { message = "Chọn mục đích sử dụng."; invalidField = requestForm.elements.namedItem("usage"); }
    else if (values.reason.length < 20) { message = "Lý do cần ít nhất 20 ký tự."; invalidField = requestForm.elements.namedItem("reason"); }
    else if (!values.accepted) { message = "Hãy xác nhận điều khoản sử dụng."; invalidField = requestForm.elements.namedItem("accepted"); }
    if (message) {
      setMessage(requestMessage, message, "error");
      invalidField?.focus();
      return;
    }
    const submit = requestForm.querySelector("button[type=submit]");
    submit.disabled = true;
    submit.textContent = "Đang gửi đơn…";
    setMessage(requestMessage, "Đang gửi đơn xin tải miễn phí…");
    try {
      await fetchJson("/requests", { method: "POST", body: JSON.stringify(values) });
      requestForm.reset();
      requestForm.hidden = true;
      requestPrivacyNote.hidden = true;
      requestSuccessAsset.textContent = requestAssetName.textContent;
      requestMessage.hidden = true;
      setMessage(requestMessage, "");
      requestSuccess.hidden = false;
      requestSuccessClose.focus();
    } catch (error) {
      setMessage(requestMessage, error.message, "error");
    } finally {
      submit.disabled = false;
      submit.textContent = "Gửi đơn";
    }
  });
  document.querySelector("#gallery-prev").addEventListener("click", () => showGalleryMedia(galleryIndex - 1));
  document.querySelector("#gallery-next").addEventListener("click", () => showGalleryMedia(galleryIndex + 1));

  memberDownloadButton.addEventListener("click", async () => {
    if (!selectedAsset || memberDownloadButton.disabled) return;
    if (memberDownloadButton.dataset.action !== "download") {
      window.location.assign(accountUrl(selectedAsset.id));
      return;
    }
    const assetId = selectedAsset.id;
    memberDownloadButton.disabled = true;
    memberDownloadButton.textContent = "Đang chuẩn bị tệp…";
    try {
      const response = await fetch("https://accounts.fgassets.id.vn/api/platform/download-ticket", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId })
      });
      const ticket = await response.json().catch(() => ({}));
      if (!response.ok || !ticket.ok || !ticket.ticket) throw new Error(ticket.error || "Chưa cấp được lượt tải.");
      const cookieResponse = await fetchJson("/plan-ticket", {
        method: "POST",
        body: JSON.stringify({ assetId, ticket: ticket.ticket })
      });
      if (!cookieResponse.ok) throw new Error(cookieResponse.error || "Không thể mở lượt tải.");
      window.location.assign("/api/game-assets/download/" + encodeURIComponent(assetId));
    } catch (error) {
      membershipDownloadHelp.textContent = error.message;
      memberDownloadButton.disabled = false;
      memberDownloadButton.textContent = "Thử tải lại";
      memberDownloadButton.dataset.action = "download";
    }
  });

  searchInput.addEventListener("input", () => { currentPage = 1; renderAssets(); });
  sortSelect.addEventListener("change", () => { currentPage = 1; renderAssets(); });
  document.addEventListener("keydown", event => {
    if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
      event.preventDefault();
      searchInput.focus();
    }
  });

  Promise.all([
    fetchJson("/catalog"),
    fetchJson("/availability").catch(() => ({ assets: [] })),
    loadAccessCatalog(),
    loadPlans()
  ]).then(([data, availability]) => {
    catalog = Array.isArray(data.assets) ? data.assets : [];
    available = new Set((availability.assets || []).filter(item => item.ready).map(item => item.id));
    const assetCount = document.querySelector("#asset-count");
    if (assetCount) assetCount.textContent = String(catalog.length);
    renderFilters();
    renderAssets();
    updateAccountLink();
    const requestedAssetId = new URLSearchParams(location.search).get("asset");
    if (requestedAssetId) {
      const requestedAsset = catalog.find(asset => String(asset.id) === requestedAssetId);
      if (requestedAsset) openDetails(requestedAsset);
    }
  }).catch(() => {
    status.textContent = "Không thể tải thư viện lúc này. Hãy thử tải lại trang.";
    grid.replaceChildren();
  });
}

async function startAdmin() {
  const loginPanel = document.querySelector("#admin-login-panel");
  const dashboard = document.querySelector("#admin-dashboard");
  const setupNotes = document.querySelector("#admin-setup-notes");
  const loginForm = document.querySelector("#admin-login-form");
  const loginMessage = document.querySelector("#admin-login-message");
  const adminMessage = document.querySelector("#admin-message");
  const fileStatusTarget = document.querySelector("#admin-file-status");
  const requestTarget = document.querySelector("#admin-requests");
  const requestFilter = document.querySelector("#admin-request-filter");
  const requestCount = document.querySelector("#admin-request-count");
  const fileCount = document.querySelector("#admin-file-count");
  const pendingSummary = document.querySelector("#admin-pending-summary");
  const oneTimeCodes = new Map();
  let adminRequests = [];

  function selectAdminTab(name) {
    for (const tab of document.querySelectorAll("#admin-tabs [role=tab]")) {
      const active = tab.dataset.adminTab === name;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      document.querySelector("#admin-panel-" + tab.dataset.adminTab).hidden = !active;
    }
  }

  function renderAdminRequests() {
    const pending = adminRequests.filter(item => item.status === "pending");
    requestCount.textContent = String(pending.length);
    pendingSummary.textContent = pending.length
      ? pending.length + " đơn đang chờ bạn xem xét."
      : "Hiện không có đơn nào cần duyệt.";
    const visibleRequests = requestFilter.value === "all" ? adminRequests : pending;
    requestTarget.replaceChildren();
    if (!visibleRequests.length) {
      const empty = document.createElement("p");
      empty.className = "admin-empty-state";
      empty.textContent = requestFilter.value === "all"
        ? "Chưa có đơn xin tải nào."
        : "Không có đơn đang chờ duyệt. Chọn “Tất cả đơn” để xem các đơn cũ.";
      requestTarget.append(empty);
      return;
    }
    for (const item of visibleRequests) requestTarget.append(makeRequestRow(item));
  }

  function setLoggedIn(loggedIn) {
    loginPanel.hidden = loggedIn;
    dashboard.hidden = !loggedIn;
    setupNotes.hidden = loggedIn;
    if (loggedIn) {
      requestFilter.value = "pending";
      selectAdminTab("requests");
    }
  }

  async function loadAdminData() {
    const [data, requestData] = await Promise.all([
      fetchJson("/admin/files"),
      fetchJson("/admin/requests")
    ]);
    const files = data.files || [];
    adminRequests = requestData.requests || [];
    renderAdminRequests();
    fileCount.textContent = String(files.length);
    fileStatusTarget.replaceChildren();
    if (!files.length) {
      const empty = document.createElement("p");
      empty.className = "privacy-note";
      empty.textContent = "Chưa có tệp nào trong lần đồng bộ gần nhất.";
      fileStatusTarget.append(empty);
      return;
    }
    for (const file of files) {
      const row = document.createElement("div");
      row.className = "file-status-row";
      const name = document.createElement("strong");
      name.textContent = file.name;
      const state = document.createElement("span");
      state.className = file.configured ? "file-status-ready" : "file-status-missing";
      state.textContent = file.configured ? "Sẵn sàng" : "Chưa có tệp tải";
      row.append(name, state);
      fileStatusTarget.append(row);
    }
  }

  function dateLabel(value) {
    const parsed = Date.parse(value || "");
    return Number.isFinite(parsed)
      ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(parsed)
      : "Chưa có";
  }

  function adminAction(label, style, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button " + style;
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function makeRequestRow(item) {
    const row = document.createElement("article");
    row.className = "request-row";
    const content = document.createElement("div");
    const title = document.createElement("h4");
    title.textContent = item.assetName || "Tài nguyên";
    const meta = document.createElement("div");
    meta.className = "request-meta";
    for (const [label, value] of [
      ["Người xin", item.applicantName],
      ["Email", item.email],
      ["Dự án", item.project],
      ["Mục đích", usageLabels[item.usage] || item.usage],
      ["Gửi lúc", dateLabel(item.createdAt)]
    ]) {
      const span = document.createElement("span");
      span.textContent = label + ": " + (value || "—");
      meta.append(span);
    }
    const reason = document.createElement("p");
    reason.className = "request-reason";
    reason.textContent = item.reason || "";
    const status = document.createElement("span");
    status.className = "request-status status-" + item.status;
    status.textContent = item.status === "pending" ? "Chờ duyệt"
      : item.status === "approved" ? "Đã duyệt · hết hạn " + dateLabel(item.expiresAt)
      : item.status === "revoked" ? "Đã thu hồi" : "Đã từ chối";
    content.append(title, meta, reason, status);
    const codeDetails = oneTimeCodes.get(item.id);
    if (codeDetails) {
      const codeBox = document.createElement("div");
      codeBox.className = "one-time-code";
      const codeTitle = document.createElement("strong");
      codeTitle.textContent = "Mã mới — chỉ hiển thị trong phiên quản trị này";
      const code = document.createElement("code");
      code.textContent = codeDetails.password;
      const expires = document.createElement("span");
      expires.textContent = "Hết hạn: " + dateLabel(codeDetails.expiresAt);
      const emailBody = "Chào " + item.applicantName + ",\n\nĐơn xin tải tài nguyên “" + item.assetName + "” đã được duyệt. Mã tải gồm 6 chữ số: " + codeDetails.password + ". Mã chỉ dùng một lần và hết hạn " + dateLabel(codeDetails.expiresAt) + ". Hãy nhập email này và mã tại https://assets.fgassets.id.vn/.\n\nTrân trọng,\nFG Assets";
      const gmail = adminAction("Mở Gmail để gửi mã", "button-quiet", () => {
        const compose = new URL("https://mail.google.com/mail/u/0/");
        compose.searchParams.set("view", "cm");
        compose.searchParams.set("fs", "1");
        compose.searchParams.set("to", item.email);
        compose.searchParams.set("su", "Mã tải tài nguyên: " + item.assetName);
        compose.searchParams.set("body", emailBody);
        window.open(compose.href, "_blank", "noopener,noreferrer");
      });
      codeBox.append(codeTitle, code, expires, gmail);
      content.append(codeBox);
    }
    const actions = document.createElement("div");
    actions.className = "request-actions";
    if (item.status === "pending") {
      actions.append(adminAction("Duyệt đơn", "button-primary", () => reviewRequest(item.id, "approve")));
      actions.append(adminAction("Từ chối", "button-danger", () => reviewRequest(item.id, "reject")));
    } else if (item.status === "approved") {
      actions.append(adminAction("Cấp mã mới", "button-quiet", () => reviewRequest(item.id, "approve")));
      actions.append(adminAction("Thu hồi mã", "button-danger", () => reviewRequest(item.id, "revoke")));
    }
    actions.append(adminAction("Xóa đơn", "button-quiet", () => deleteRequest(item.id)));
    row.append(content, actions);
    return row;
  }

  async function reviewRequest(id, action) {
    const actionText = action === "approve" ? "duyệt đơn và cấp mã" : action === "revoke" ? "thu hồi mã" : "từ chối đơn";
    if (!window.confirm("Xác nhận " + actionText + "?")) return;
    try {
      const result = await fetchJson("/admin/requests/" + encodeURIComponent(id) + "/" + action, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (action === "approve" && result.password) oneTimeCodes.set(id, { password: result.password, expiresAt: result.expiresAt });
      else oneTimeCodes.delete(id);
      if (action === "approve" && !result.emailSent && result.password) requestFilter.value = "all";
      const message = action === "approve"
        ? result.emailSent ? "Đơn đã duyệt và email mã tải đã được gửi."
          : result.password ? "Đơn đã duyệt. Gửi mã đang hiển thị cho người xin qua Gmail."
            : result.emailError || "Đơn đã duyệt."
        : "Đã cập nhật trạng thái đơn.";
      setMessage(adminMessage, message, "success");
      await loadAdminData();
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
    }
  }

  async function deleteRequest(id) {
    if (!window.confirm("Xóa đơn này và thu hồi mã còn hiệu lực?")) return;
    try {
      await fetchJson("/admin/requests/" + encodeURIComponent(id), { method: "DELETE" });
      oneTimeCodes.delete(id);
      setMessage(adminMessage, "Đã xóa đơn.", "success");
      await loadAdminData();
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
    }
  }

  for (const tab of document.querySelectorAll("#admin-tabs [role=tab]")) {
    tab.addEventListener("click", () => selectAdminTab(tab.dataset.adminTab));
    tab.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const tabs = Array.from(document.querySelectorAll("#admin-tabs [role=tab]"));
      const current = tabs.indexOf(tab);
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const next = tabs[(current + direction + tabs.length) % tabs.length];
      selectAdminTab(next.dataset.adminTab);
      next.focus();
    });
  }
  requestFilter.addEventListener("change", renderAdminRequests);

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = loginForm.querySelector("button[type=submit]");
    submit.disabled = true;
    setMessage(loginMessage, "Đang đăng nhập…");
    const key = String(new FormData(loginForm).get("key") || "").trim();
    if (!key) {
      setMessage(loginMessage, "Nhập mã quản lý để đăng nhập.", "error");
      submit.disabled = false;
      loginForm.elements.key.focus();
      return;
    }
    try {
      await fetchJson("/admin/session", { method: "POST", body: JSON.stringify({ key }) });
      loginForm.reset();
      setLoggedIn(true);
      await loadAdminData();
    } catch (error) {
      setMessage(loginMessage, error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector("#admin-logout").addEventListener("click", async () => {
    try { await fetchJson("/admin/session", { method: "DELETE" }); } catch {}
    setLoggedIn(false);
    setMessage(loginMessage, "Đã đăng xuất.", "success");
  });
  document.querySelector("#admin-refresh").addEventListener("click", async () => {
    try {
      await loadAdminData();
      setMessage(adminMessage, "Danh sách đã được làm mới.", "success");
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
      if (error.message.includes("quản trị")) setLoggedIn(false);
    }
  });

  try {
    const session = await fetchJson("/admin/session");
    setLoggedIn(session.ok === true);
    if (session.ok) await loadAdminData();
  } catch {
    setLoggedIn(false);
  }
}
