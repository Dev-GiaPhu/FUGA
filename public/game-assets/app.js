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
  const downloadDialog = document.querySelector("#download-dialog");
  const detailTitle = document.querySelector("#detail-title");
  const detailImage = document.querySelector("#detail-image");
  const detailVideo = document.querySelector("#detail-video");
  const detailThumbnails = document.querySelector("#detail-thumbnails");
  const detailTags = document.querySelector("#detail-tags");
  const detailPackage = document.querySelector("#detail-package");
  const detailSource = document.querySelector("#detail-source");
  const requestAssetName = document.querySelector("#request-asset-name");
  const requestMessage = document.querySelector("#request-message");
  const requestSuccess = document.querySelector("#request-success");
  const requestSuccessAsset = document.querySelector("#request-success-asset");
  const downloadMessage = document.querySelector("#download-message");
  const memberDownloadButton = document.querySelector("#member-download");
  const membershipDownloadHelp = document.querySelector("#membership-download-help");
  const requestForm = document.querySelector("#request-form");
  const downloadForm = document.querySelector("#download-form");
  const downloadButton = document.querySelector("#open-download");

  let catalog = [];
  let available = new Set();
  let selectedAsset = null;
  let galleryMedia = [];
  let galleryIndex = 0;
  let membershipAccess = null;
  let selectedType = "Tất cả";
  let currentPage = 1;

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
        const order = catalogOrder.get(right.id) - catalogOrder.get(left.id);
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
      return;
    }
    galleryIndex = (index + galleryMedia.length) % galleryMedia.length;
    const item = galleryMedia[galleryIndex];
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
      detailImage.src = item.url;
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
        if (left < detailThumbnails.scrollLeft) {
          detailThumbnails.scrollTo({ left, behavior: "smooth" });
        } else if (right > detailThumbnails.scrollLeft + detailThumbnails.clientWidth) {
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

  function openDetails(asset) {
    selectedAsset = asset;
    detailTitle.textContent = asset.name;
    setGalleryMedia(asset.imageUrl ? [{ type: "image", url: asset.imageUrl }] : []);
    detailPackage.textContent = asset.packageName;
    detailTags.replaceChildren(...asset.tags.map(makeTag));
    detailSource.href = asset.sourceUrl;
    const ready = available.has(asset.id);
    downloadButton.disabled = !ready;
    downloadButton.setAttribute("aria-disabled", String(!ready));
    document.querySelector("#download-help").textContent = ready
      ? "Đăng nhập để xem gói và hạn mức tải. Tải bằng mã duyệt vẫn dùng được nếu bạn đã được cấp mã."
      : "Tệp tải đang được quản trị viên thiết lập. Bạn vẫn có thể gửi đơn xin sử dụng.";
    membershipAccess = null;
    memberDownloadButton.disabled = true;
    memberDownloadButton.textContent = "Đang kiểm tra quyền tải…";
    membershipDownloadHelp.textContent = "";
    detailDialog.showModal();
    fetch("https://accounts.fgassets.id.vn/api/platform/asset-access?assetId=" + encodeURIComponent(asset.id), { credentials: "include", cache: "no-store" })
      .then(async response => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.ok === false) throw new Error(result.error || "Chưa kiểm tra được gói.");
        if (selectedAsset?.id !== asset.id) return;
        membershipAccess = result;
        if (!result.authenticated) {
          memberDownloadButton.disabled = false;
          memberDownloadButton.textContent = "Đăng nhập / xem gói";
          membershipDownloadHelp.textContent = "Một tài khoản dùng chung cho các trang FG Assets.";
        } else if (result.reason === "rights_unverified") {
          memberDownloadButton.textContent = "Tải chưa mở";
          membershipDownloadHelp.textContent = "Tài nguyên đang chờ xác nhận quyền phân phối.";
        } else if (result.reason === "tier_locked") {
          memberDownloadButton.disabled = false;
          memberDownloadButton.textContent = "Xem gói phù hợp";
          membershipDownloadHelp.textContent = "Tài nguyên này cần hạng " + result.asset.requiredTier + ". Gói hiện tại: hạng " + result.subscription.accessTier + ".";
        } else if (result.reason === "quota_exceeded") {
          memberDownloadButton.disabled = false;
          memberDownloadButton.textContent = "Xem gói dung lượng cao hơn";
          membershipDownloadHelp.textContent = "Gói hiện tại không còn đủ dung lượng cho tệp " + formatBytes(result.asset.sizeBytes) + ".";
        } else if (result.reason === "no_active_plan") {
          memberDownloadButton.disabled = false;
          memberDownloadButton.textContent = "Xem gói thành viên";
          membershipDownloadHelp.textContent = "Bạn đã đăng nhập nhưng chưa có gói còn hiệu lực.";
        } else {
          memberDownloadButton.disabled = !ready;
          memberDownloadButton.textContent = ready ? "Tải bằng gói thành viên" : "Tệp đang được chuẩn bị";
          membershipDownloadHelp.textContent = result.subscription.plan + " · còn " + formatBytes(result.subscription.remainingBytes) + " · tối đa " + formatBytes(result.subscription.speedBytesPerSecond) + "/giây.";
        }
      })
      .catch(error => {
        if (selectedAsset?.id !== asset.id) return;
        memberDownloadButton.disabled = false;
        memberDownloadButton.textContent = "Mở tài khoản";
        membershipDownloadHelp.textContent = error.message;
      });
    fetchJson("/source-images?assetId=" + encodeURIComponent(asset.id)).then(result => {
      if (selectedAsset?.id !== asset.id) return;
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
    image.src = asset.imageUrl;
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
    for (const tag of asset.tags.slice(0, 3)) tags.append(makeTag(tag));
    const title = document.createElement("strong");
    title.className = "asset-card-title";
    title.textContent = asset.name;
    const subtitle = document.createElement("span");
    subtitle.className = "asset-card-subtitle";
    subtitle.textContent = asset.sourceTitle.includes("Unity Asset Store") ? "Unity Asset Store" : "Trang nguồn chính thức";
    body.append(tags, title);
    if (asset.contributor) {
      const contributor = document.createElement("span");
      contributor.className = "asset-card-contributor";
      contributor.textContent = asset.contributor + " đóng góp";
      body.append(contributor);
    }
    body.append(subtitle);
    open.append(imageWrap, body);
    open.addEventListener("click", () => openDetails(asset));

    const footer = document.createElement("div");
    footer.className = "asset-card-footer";
    const ready = available.has(asset.id);
    const availability = document.createElement("span");
    availability.className = "availability-label" + (ready ? " is-ready" : "");
    availability.textContent = ready ? "Có tệp tải" : "Gửi yêu cầu";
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
    const start = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
    for (let page = start; page <= Math.min(pageCount, start + 4); page += 1) {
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
    status.textContent = result.length + " tài nguyên" + (selectedType === "Tất cả" ? "" : " · " + selectedType) + " · trang " + currentPage + "/" + pageCount;
    renderPagination(pageCount);
  }

  document.querySelectorAll("[data-close-dialog]").forEach(button => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });
  detailDialog.addEventListener("click", event => {
    if (event.target === detailDialog) detailDialog.close();
  });
  document.querySelector("#gallery-prev").addEventListener("click", () => showGalleryMedia(galleryIndex - 1));
  document.querySelector("#gallery-next").addEventListener("click", () => showGalleryMedia(galleryIndex + 1));
  requestDialog.addEventListener("click", event => {
    if (event.target === requestDialog) requestDialog.close();
  });
  downloadDialog.addEventListener("click", event => {
    if (event.target === downloadDialog) downloadDialog.close();
  });

  document.querySelector("#detail-request").addEventListener("click", () => {
    if (!selectedAsset) return;
    requestDialog.querySelector("#request-asset-name").textContent = selectedAsset.name;
    requestForm.reset();
    clearRequestErrors();
    requestForm.hidden = false;
    requestSuccess.hidden = true;
    requestMessage.hidden = false;
    requestSuccessAsset.textContent = "";
    setMessage(requestMessage, "");
    detailDialog.close();
    requestDialog.showModal();
  });

  let requestValidationStarted = false;
  function validateRequestForm(focusFirst = false) {
    const values = new FormData(requestForm);
    const reasonLength = String(values.get("reason") || "").trim().length;
    const email = String(values.get("email") || "").trim();
    const errors = {
      name: String(values.get("name") || "").trim() ? "" : "Nhập họ tên của bạn.",
      email: !email ? "Nhập email liên hệ." : /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email) ? "" : "Email chưa đúng định dạng. Kiểm tra lại địa chỉ đã nhập.",
      project: String(values.get("project") || "").trim() ? "" : "Nhập tên dự án hoặc nhóm.",
      usage: values.get("usage") ? "" : "Chọn mục đích sử dụng.",
      reason: reasonLength >= 20 ? "" : "Lý do cần ít nhất 20 ký tự. Hiện có " + reasonLength + ".",
      accepted: values.get("accepted") === "on" ? "" : "Xác nhận bạn sẽ tuân thủ điều khoản sử dụng."
    };
    let firstInvalid = null;
    for (const [name, message] of Object.entries(errors)) {
      const field = requestForm.elements.namedItem(name);
      const error = document.querySelector("#" + name + "-error");
      if (error) error.textContent = message;
      field?.setAttribute("aria-invalid", String(Boolean(message)));
      if (message && !firstInvalid) firstInvalid = field;
    }
    const counter = document.querySelector("#reason-counter");
    if (counter) counter.textContent = reasonLength + "/20 ký tự tối thiểu";
    if (focusFirst && firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }
  function clearRequestErrors() {
    requestValidationStarted = false;
    for (const name of ["name", "email", "project", "usage", "reason", "accepted"]) {
      const field = requestForm.elements.namedItem(name);
      const error = document.querySelector("#" + name + "-error");
      if (error) error.textContent = "";
      field?.setAttribute("aria-invalid", "false");
    }
    document.querySelector("#reason-counter").textContent = "Tối thiểu 20 ký tự";
  }
  requestForm.addEventListener("input", () => {
    const length = String(new FormData(requestForm).get("reason") || "").trim().length;
    document.querySelector("#reason-counter").textContent = length + "/20 ký tự tối thiểu";
    if (requestValidationStarted) validateRequestForm();
  });
  requestForm.addEventListener("change", () => {
    if (requestValidationStarted) validateRequestForm();
  });
  downloadButton.addEventListener("click", () => {
    if (!selectedAsset || !available.has(selectedAsset.id)) return;
    downloadForm.reset();
    setMessage(downloadMessage, "");
    downloadDialog.showModal();
  });

  requestForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!selectedAsset) return;
    requestValidationStarted = true;
    if (!validateRequestForm(true)) return;
    const submit = requestForm.querySelector("button[type=submit]");
    submit.disabled = true;
    setMessage(requestMessage, "Đang gửi yêu cầu…");
    const form = new FormData(requestForm);
    try {
      await fetchJson("/requests", {
        method: "POST",
        body: JSON.stringify({
          assetId: selectedAsset.id,
          name: form.get("name"),
          email: form.get("email"),
          project: form.get("project"),
          usage: form.get("usage"),
          reason: form.get("reason"),
          accepted: form.get("accepted") === "on"
        })
      });
      requestForm.reset();
      clearRequestErrors();
      requestForm.hidden = true;
      requestMessage.hidden = true;
      requestSuccessAsset.textContent = selectedAsset.name;
      requestSuccess.hidden = false;
      requestSuccess.focus();
    } catch (error) {
      setMessage(requestMessage, error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  downloadForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!selectedAsset) return;
    const submit = downloadForm.querySelector("button[type=submit]");
    const form = new FormData(downloadForm);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "").trim();
    if (!email || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) {
      setMessage(downloadMessage, "Nhập email hợp lệ đã dùng trong đơn.", "error");
      downloadForm.elements.email.focus();
      return;
    }
    if (!password) {
      setMessage(downloadMessage, "Nhập mã tải bạn đã nhận qua email.", "error");
      downloadForm.elements.password.focus();
      return;
    }
    if (!/^[0-9]{6}$/.test(password) && !/^[A-Za-z0-9_-]{20,100}$/.test(password)) {
      setMessage(downloadMessage, "Mã tải mới gồm 6 chữ số.", "error");
      downloadForm.elements.password.focus();
      return;
    }
    submit.disabled = true;
    setMessage(downloadMessage, "Đang xác thực mã tải…");
    try {
      await fetchJson("/download-ticket", {
        method: "POST",
        body: JSON.stringify({
          assetId: selectedAsset.id,
          email,
          password
        })
      });
      setMessage(downloadMessage, "Đang chuẩn bị tệp tải xuống.", "success");
      const target = "/api/game-assets/download/" + encodeURIComponent(selectedAsset.id);
      window.location.assign(target);
    } catch (error) {
      setMessage(downloadMessage, error.message, "error");
      submit.disabled = false;
    }
  });

  memberDownloadButton.addEventListener("click", async () => {
    if (!selectedAsset) return;
    if (!membershipAccess?.authenticated || !membershipAccess?.eligible) {
      const target = "https://accounts.fgassets.id.vn/?next=" + encodeURIComponent(window.location.href);
      window.location.assign(target);
      return;
    }
    memberDownloadButton.disabled = true;
    memberDownloadButton.textContent = "Đang chuẩn bị tệp…";
    try {
      const response = await fetch("https://accounts.fgassets.id.vn/api/platform/download-ticket", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId: selectedAsset.id })
      });
      const ticket = await response.json().catch(() => ({}));
      if (!response.ok || !ticket.ok || !ticket.ticket) throw new Error(ticket.error || "Chưa cấp được lượt tải.");
      const cookieResponse = await fetchJson("/plan-ticket", {
        method: "POST", body: JSON.stringify({ assetId: selectedAsset.id, ticket: ticket.ticket })
      });
      if (!cookieResponse.ok) throw new Error(cookieResponse.error || "Không thể mở lượt tải.");
      window.location.assign("/api/game-assets/download/" + encodeURIComponent(selectedAsset.id));
    } catch (error) {
      membershipDownloadHelp.textContent = error.message;
      memberDownloadButton.disabled = false;
      memberDownloadButton.textContent = "Thử tải lại";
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
    fetchJson("/availability").catch(() => ({ assets: [] }))
  ]).then(([data, availability]) => {
    catalog = Array.isArray(data.assets) ? data.assets : [];
    available = new Set((availability.assets || []).filter(item => item.ready).map(item => item.id));
    document.querySelector("#asset-count").textContent = String(catalog.length);
    renderFilters();
    renderAssets();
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
  const loginForm = document.querySelector("#admin-login-form");
  const loginMessage = document.querySelector("#admin-login-message");
  const adminMessage = document.querySelector("#admin-message");
  const fileMessage = document.querySelector("#admin-file-message");
  const requestsTarget = document.querySelector("#admin-requests");
  const fileStatusTarget = document.querySelector("#admin-file-status");
  const sourceForm = document.querySelector("#admin-asset-form");
  const sourceAssetSelect = document.querySelector("#source-asset-select");
  const sourceUrlInput = document.querySelector("#source-url");
  const sourceNameInput = document.querySelector("#source-name");
  const sourceTypeInput = document.querySelector("#source-type");
  const sourceTagsInput = document.querySelector("#source-tags");
  const sourcePackageInput = document.querySelector("#source-package");
  const sourceImagesTarget = document.querySelector("#source-image-options");
  const sourceManualImages = document.querySelector("#source-manual-images");
  const sourceMessage = document.querySelector("#source-message");
  const oneTimeCodes = new Map();
  let adminCatalog = [];
  let sourceTitle = "";

  function setLoggedIn(loggedIn) {
    loginPanel.hidden = loggedIn;
    dashboard.hidden = !loggedIn;
    document.querySelector("#admin-setup-notes").hidden = loggedIn;
  }

  function dateLabel(value) {
    if (!value) return "Chưa có";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Chưa có";
    return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(date);
  }

  function addRequestMeta(target, label, value) {
    const item = document.createElement("span");
    item.textContent = label + ": " + (value || "—");
    target.append(item);
  }

  async function loadAdminData() {
    const [requestData, fileData, catalogData] = await Promise.all([
      fetchJson("/admin/requests"),
      fetchJson("/admin/files"),
      fetchJson("/admin/catalog")
    ]);
    const requests = requestData.requests || [];
    const files = fileData.files || [];
    adminCatalog = catalogData.assets || [];
    requestsTarget.replaceChildren();
    if (!requests.length) {
      const empty = document.createElement("p");
      empty.className = "privacy-note";
      empty.textContent = "Chưa có đơn xin sử dụng.";
      requestsTarget.append(empty);
    }
    for (const request of requests) requestsTarget.append(makeRequestRow(request));

    sourceAssetSelect.replaceChildren();
    const createOption = document.createElement("option");
    createOption.value = "";
    createOption.textContent = "Thêm tài nguyên mới";
    sourceAssetSelect.append(createOption);
    fileStatusTarget.replaceChildren();
    for (const asset of adminCatalog) {
      const option = document.createElement("option");
      option.value = asset.id;
      option.textContent = asset.name;
      sourceAssetSelect.append(option);
    }
    for (const file of files) {
      const row = document.createElement("div");
      row.className = "file-status-row";
      const name = document.createElement("strong");
      name.textContent = file.name;
      const state = document.createElement("span");
      state.className = file.configured ? "file-status-ready" : "file-status-missing";
      state.textContent = file.configured ? "Sẵn sàng tải" : "Chưa có gói trên Drive";
      row.append(name, state);
      fileStatusTarget.append(row);
    }
    fillSourceForm(adminCatalog.find(asset => asset.id === sourceAssetSelect.value) || null);
  }

  function renderSourceImages(urls, selected = []) {
    sourceImagesTarget.replaceChildren();
    const unique = [...new Set(urls.filter(Boolean))].slice(0, 24);
    for (const [index, imageUrl] of unique.entries()) {
      const label = document.createElement("label");
      label.className = "source-image-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = imageUrl;
      checkbox.checked = selected.length ? selected.includes(imageUrl) : index < 8;
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = "";
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      label.append(checkbox, image);
      sourceImagesTarget.append(label);
    }
  }

  function fillSourceForm(asset) {
    sourceForm.elements.id.value = asset?.id || "";
    sourceUrlInput.value = asset?.sourceUrl || "";
    sourceNameInput.value = asset?.name || "";
    sourceTypeInput.value = asset?.type || "";
    sourceTagsInput.value = (asset?.tags || []).join(", ");
    sourcePackageInput.value = asset?.packageName || "";
    sourceManualImages.value = (asset?.imageUrls || (asset?.imageUrl ? [asset.imageUrl] : [])).join("\n");
    sourceTitle = asset?.sourceTitle || "";
    renderSourceImages(asset?.imageUrls?.length ? asset.imageUrls : asset?.imageUrl ? [asset.imageUrl] : [], asset?.imageUrls || (asset?.imageUrl ? [asset.imageUrl] : []));
    setMessage(sourceMessage, "");
  }

  function makeRequestRow(request) {
    const row = document.createElement("article");
    row.className = "request-row";
    row.dataset.requestId = request.id;
    const content = document.createElement("div");
    const title = document.createElement("h4");
    title.textContent = request.assetName;
    const meta = document.createElement("div");
    meta.className = "request-meta";
    addRequestMeta(meta, "Người xin", request.applicantName);
    addRequestMeta(meta, "Email", request.email);
    addRequestMeta(meta, "Dự án", request.project);
    addRequestMeta(meta, "Mục đích", usageLabels[request.usage] || request.usage);
    addRequestMeta(meta, "Gửi lúc", dateLabel(request.createdAt));
    const reason = document.createElement("p");
    reason.className = "request-reason";
    reason.textContent = request.reason;
    const status = document.createElement("span");
    status.className = "request-status status-" + request.status;
    status.textContent = request.status === "pending" ? "Chờ duyệt"
      : request.status === "approved" ? "Đã duyệt · hết hạn " + dateLabel(request.expiresAt)
      : request.status === "revoked" ? "Đã thu hồi"
      : "Đã từ chối";
    content.append(title, meta, reason, status);
    if (oneTimeCodes.has(request.id)) content.append(makeOneTimeCode(request, oneTimeCodes.get(request.id)));

    const actions = document.createElement("div");
    actions.className = "request-actions";
    if (request.status === "pending") {
      actions.append(actionButton("Duyệt và tạo mã", "button-primary", () => reviewRequest(request.id, "approve")));
      actions.append(actionButton("Từ chối", "button-danger", () => reviewRequest(request.id, "reject")));
    } else if (request.status === "approved") {
      actions.append(actionButton("Cấp mã mới", "button-quiet", () => reviewRequest(request.id, "approve")));
      actions.append(actionButton("Thu hồi mã", "button-danger", () => reviewRequest(request.id, "revoke")));
    } else if (request.status === "rejected") {
      actions.append(gmailButton(request.email, "FG Assets | Kết quả yêu cầu sử dụng tài nguyên", [
        "FG ASSETS",
        "THƯ VIỆN TÀI NGUYÊN GAME",
        "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
        "THÔNG BÁO KẾT QUẢ YÊU CẦU SỬ DỤNG",
        "",
        "Kính gửi " + request.applicantName + ",",
        "",
        "Cảm ơn bạn đã gửi yêu cầu. Sau khi xem xét, FG Assets hiện chưa thể chấp thuận việc sử dụng tài nguyên dưới đây.",
        "",
        "THÔNG TIN YÊU CẦU",
        "Tài nguyên: " + request.assetName,
        "Mã yêu cầu: " + request.id,
        "",
        "Bạn có thể gửi lại đơn nếu có thêm thông tin phù hợp về dự án, phạm vi sử dụng hoặc quyền sử dụng tài nguyên.",
        "Nếu cần làm rõ kết quả, hãy trả lời email này.",
        "",
        "Trân trọng,",
        "Bộ phận FG Assets",
        "https://assets.fgassets.id.vn/"
      ].join("\n"), "Mở Gmail để phản hồi"));
    }
    actions.append(actionButton("Xóa đơn", "button-quiet", () => deleteRequest(request.id)));
    row.append(content, actions);
    return row;
  }

  function actionButton(label, style, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button " + style;
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function gmailButton(to, subject, body, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-quiet";
    button.textContent = label;
    button.addEventListener("click", () => {
      const compose = new URL("https://mail.google.com/mail/u/0/");
      compose.searchParams.set("view", "cm");
      compose.searchParams.set("fs", "1");
      compose.searchParams.set("to", to);
      compose.searchParams.set("su", subject);
      compose.searchParams.set("body", body);
      window.open(compose.href, "_blank", "noopener,noreferrer");
    });
    return button;
  }

  function makeOneTimeCode(request, details) {
    const box = document.createElement("div");
    box.className = "one-time-code";
    const label = document.createElement("strong");
    const message = document.createElement("span");
    label.textContent = details.emailSent ? "Đã gửi thư duyệt HTML" : "Mã mới — chỉ hiển thị lần này";
    message.textContent = details.emailSent
      ? "Đã gửi tới " + request.email + "."
      : (details.emailError ? "Chưa gửi được thư: " + details.emailError : "Email chưa được gửi.");
    box.append(label, message);
    if (details.emailSent || !details.password) return box;

    const code = document.createElement("code");
    code.textContent = details.password;
    const expires = document.createElement("span");
    expires.textContent = "Hết hạn: " + dateLabel(details.expiresAt);
    const copyCode = document.createElement("button");
    copyCode.type = "button";
    copyCode.className = "button button-quiet";
    copyCode.textContent = "Sao chép mã";
    copyCode.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(details.password);
        setMessage(adminMessage, "Đã sao chép mã tải.", "success");
      } catch {
        setMessage(adminMessage, "Không thể sao chép tự động. Hãy chọn mã trong khung này.", "error");
      }
    });
    const sendEmail = document.createElement("button");
    sendEmail.type = "button";
    sendEmail.className = "button button-primary";
    sendEmail.textContent = "Gửi email HTML";
    sendEmail.addEventListener("click", async () => {
      sendEmail.disabled = true;
      sendEmail.textContent = "Đang gửi…";
      try {
        await fetchJson("/admin/requests/" + encodeURIComponent(request.id) + "/send-email", {
          method: "POST",
          body: JSON.stringify({ password: details.password })
        });
        oneTimeCodes.set(request.id, { emailSent: true, expiresAt: details.expiresAt });
        await loadAdminData();
        setMessage(adminMessage, "Đã gửi email HTML tới Gmail trong đơn.", "success");
      } catch (error) {
        details.emailError = error.message;
        message.textContent = "Chưa gửi được thư: " + error.message;
        setMessage(adminMessage, error.message, "error");
      } finally {
        sendEmail.disabled = false;
        sendEmail.textContent = "Gửi email HTML";
      }
    });
    box.append(code, expires, document.createElement("br"), copyCode, sendEmail);
    return box;
  }

  async function reviewRequest(id, action) {
    const label = action === "approve" ? "duyệt đơn và tạo mã" : action === "revoke" ? "thu hồi mã" : "từ chối đơn";
    if (!window.confirm("Xác nhận " + label + "?")) return;
    try {
      const result = await fetchJson("/admin/requests/" + encodeURIComponent(id) + "/" + action, {
        method: "POST",
        body: JSON.stringify({})
      });
      if (action === "approve" && result.emailSent) {
        oneTimeCodes.set(id, { emailSent: true, expiresAt: result.expiresAt });
      } else if (action === "approve" && result.password) {
        oneTimeCodes.set(id, { password: result.password, expiresAt: result.expiresAt, emailSent: false, emailError: result.emailError || "" });
      } else {
        oneTimeCodes.delete(id);
      }
      const successMessage = action === "approve"
        ? (result.emailSent ? "Đã duyệt và gửi thư HTML tới Gmail trong đơn." : "Đã duyệt, nhưng chưa gửi được email. Mã đang hiển thị trong danh sách để bạn thử gửi lại.")
        : "Đã cập nhật trạng thái đơn.";
      setMessage(adminMessage, successMessage, action === "approve" && !result.emailSent ? "error" : "success");
      await loadAdminData();
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
    }
  }

  async function deleteRequest(id) {
    if (!window.confirm("Xóa đơn này và thu hồi mã tải liên quan nếu còn hiệu lực?")) return;
    try {
      await fetchJson("/admin/requests/" + encodeURIComponent(id), { method: "DELETE" });
      oneTimeCodes.delete(id);
      setMessage(adminMessage, "Đã xóa đơn.", "success");
      await loadAdminData();
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
    }
  }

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
    try { await fetchJson("/admin/session", { method: "DELETE" }); } catch { /* Clearing the interface is still safe. */ }
    oneTimeCodes.clear();
    setLoggedIn(false);
    setMessage(loginMessage, "Đã đăng xuất.", "success");
  });
  document.querySelector("#admin-refresh").addEventListener("click", async () => {
    try {
      await loadAdminData();
      setMessage(adminMessage, "Danh sách đã được làm mới.", "success");
    } catch (error) {
      setMessage(adminMessage, error.message, "error");
      setLoggedIn(false);
    }
  });
  sourceAssetSelect.addEventListener("change", () => {
    fillSourceForm(adminCatalog.find(asset => asset.id === sourceAssetSelect.value) || null);
  });

  document.querySelector("#source-preview").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    setMessage(sourceMessage, "Đang tìm thông tin và ảnh…");
    try {
      const result = await fetchJson("/admin/assets/preview", {
        method: "POST",
        body: JSON.stringify({ sourceUrl: sourceUrlInput.value })
      });
      sourceTitle = result.sourceTitle || "";
      if (!sourceNameInput.value || !sourceAssetSelect.value) sourceNameInput.value = result.title || "";
      renderSourceImages(result.imageUrls || []);
      sourceManualImages.value = (result.imageUrls || []).join("\n");
      setMessage(sourceMessage, result.imageUrls?.length
        ? "Đã tìm thấy " + result.imageUrls.length + " ảnh. Bỏ chọn ảnh không cần dùng rồi lưu."
        : "Đã mở trang nguồn nhưng chưa tìm thấy ảnh để hiển thị.", result.imageUrls?.length ? "success" : "error");
    } catch (error) {
      setMessage(sourceMessage, error.message + " Nếu trang nguồn chặn tự lấy ảnh, hãy dán liên kết ảnh bên dưới.", "error");
    } finally {
      button.disabled = false;
    }
  });

  sourceForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = sourceForm.querySelector("button[type=submit]");
    const selectedImages = [...new Set([
      ...[...sourceImagesTarget.querySelectorAll("input:checked")].map(input => input.value),
      ...sourceManualImages.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean)
    ])].slice(0, 12);
    if (!sourceNameInput.value.trim() || !sourceTypeInput.value.trim() || !sourceTagsInput.value.trim() || !sourceUrlInput.value.trim()) {
      setMessage(sourceMessage, "Nhập tên, loại, nhãn và địa chỉ trang nguồn.", "error");
      return;
    }
    if (!selectedImages.length) {
      setMessage(sourceMessage, "Chọn ảnh hoặc dán ít nhất một liên kết ảnh hợp lệ.", "error");
      return;
    }
    submit.disabled = true;
    setMessage(sourceMessage, "Đang lưu tài nguyên…");
    try {
      const result = await fetchJson("/admin/catalog", {
        method: "POST",
        body: JSON.stringify({ asset: {
          id: sourceForm.elements.id.value,
          name: sourceNameInput.value,
          type: sourceTypeInput.value,
          tags: sourceTagsInput.value.split(",").map(tag => tag.trim()).filter(Boolean),
          packageName: sourcePackageInput.value || sourceNameInput.value,
          sourceTitle,
          sourceUrl: sourceUrlInput.value,
          imageUrls: selectedImages
        } })
      });
      await loadAdminData();
      sourceAssetSelect.value = result.asset.id;
      fillSourceForm(result.asset);
      setMessage(sourceMessage, "Đã lưu. Ảnh sẽ được làm mới từ trang nguồn khi người xem mở chi tiết.", "success");
    } catch (error) {
      setMessage(sourceMessage, error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector("#admin-sync-drive").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    setMessage(fileMessage, "Đang dò gói tải trong thư mục Drive riêng…");
    try {
      const result = await fetchJson("/admin/files/sync", { method:"POST", body:JSON.stringify({}) });
      await loadAdminData();
      const extra = result.unmatched?.length ? " " + result.unmatched.length + " gói chưa có thông tin trong thư viện." : "";
      setMessage(fileMessage,"Đã tìm thấy " + (result.discovered ?? result.configured) + " gói trong Drive; nối " + result.configured + " tệp với tài nguyên." + extra,result.unmatched?.length ? "error" : "success");
    } catch (error) {
      const message = /KV put\(\) limit exceeded for the day/i.test(error.message)
        ? "Hệ thống lưu trữ đã hết lượt cập nhật trong hôm nay. Hệ thống sẽ tự thử lại khi lượt được làm mới."
        : error.message;
      setMessage(fileMessage,message,"error");
    } finally {
      button.disabled = false;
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
