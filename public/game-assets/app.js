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
const isAdminPage = location.pathname.startsWith("/game-assets/admin");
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

function makeTag(text) {
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = text;
  return tag;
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
  const detailTags = document.querySelector("#detail-tags");
  const detailPackage = document.querySelector("#detail-package");
  const detailSource = document.querySelector("#detail-source");
  const detailAvailability = document.querySelector("#detail-availability");
  const requestAssetName = document.querySelector("#request-asset-name");
  const requestMessage = document.querySelector("#request-message");
  const downloadMessage = document.querySelector("#download-message");
  const requestForm = document.querySelector("#request-form");
  const downloadForm = document.querySelector("#download-form");
  const downloadButton = document.querySelector("#open-download");

  let catalog = [];
  let available = new Set();
  let selectedAsset = null;
  let selectedType = "Tất cả";
  let currentPage = 1;

  function filteredAssets() {
    const query = searchInput.value.trim().toLocaleLowerCase("vi");
    return catalog.filter(asset => {
      const typeMatches = selectedType === "Tất cả" || asset.tags.includes(selectedType);
      const searchMatches = !query || [asset.name, asset.type, asset.packageName].join(" ").toLocaleLowerCase("vi").includes(query);
      return typeMatches && searchMatches;
    }).sort((left, right) => sortSelect.value === "newest"
      ? Number(right.id) - Number(left.id)
      : left.name.localeCompare(right.name, "vi", { sensitivity: "base" }));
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

  function openDetails(asset) {
    selectedAsset = asset;
    detailTitle.textContent = asset.name;
    detailImage.src = asset.imageUrl;
    detailImage.alt = "Ảnh xem trước: " + asset.name;
    detailPackage.textContent = asset.packageName;
    detailTags.replaceChildren(...asset.tags.map(makeTag));
    detailSource.href = asset.sourceUrl;
    const ready = available.has(asset.id);
    detailAvailability.textContent = ready ? "Có file tải · cần mã đã duyệt" : "File tải chưa được cấu hình";
    detailAvailability.classList.toggle("is-ready", ready);
    downloadButton.disabled = !ready;
    downloadButton.setAttribute("aria-disabled", String(!ready));
    document.querySelector("#download-help").textContent = ready
      ? "Nhập email và mã tải được cấp sau khi đơn của bạn được duyệt. Mã hết hạn sau 24 giờ."
      : "File tải đang được quản trị viên thiết lập. Bạn vẫn có thể gửi đơn xin sử dụng.";
    detailDialog.showModal();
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
    body.append(tags, title, subtitle);
    open.append(imageWrap, body);
    open.addEventListener("click", () => openDetails(asset));

    const footer = document.createElement("div");
    footer.className = "asset-card-footer";
    const ready = available.has(asset.id);
    const availability = document.createElement("span");
    availability.className = "availability-label" + (ready ? " is-ready" : "");
    availability.textContent = ready ? "Có file tải" : "Theo yêu cầu";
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
  requestDialog.addEventListener("click", event => {
    if (event.target === requestDialog) requestDialog.close();
  });
  downloadDialog.addEventListener("click", event => {
    if (event.target === downloadDialog) downloadDialog.close();
  });

  document.querySelector("#detail-request").addEventListener("click", () => {
    if (!selectedAsset) return;
    requestDialog.querySelector("#request-asset-name").textContent = selectedAsset.name;
    requestDialog.querySelector("#request-message").textContent = "";
    requestForm.reset();
    detailDialog.close();
    requestDialog.showModal();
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
    const submit = requestForm.querySelector("button[type=submit]");
    submit.disabled = true;
    setMessage(requestMessage, "Đang gửi yêu cầu…");
    const form = new FormData(requestForm);
    try {
      const result = await fetchJson("/requests", {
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
      setMessage(requestMessage, result.message + " Mã đơn: " + result.requestId, "success");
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
    submit.disabled = true;
    setMessage(downloadMessage, "Đang xác thực mã tải…");
    try {
      await fetchJson("/download-ticket", {
        method: "POST",
        body: JSON.stringify({
          assetId: selectedAsset.id,
          email: form.get("email"),
          password: form.get("password")
        })
      });
      setMessage(downloadMessage, "Đang chuẩn bị file tải xuống.", "success");
      const target = "/api/game-assets/download/" + encodeURIComponent(selectedAsset.id);
      window.location.assign(target);
    } catch (error) {
      setMessage(downloadMessage, error.message, "error");
      submit.disabled = false;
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
    fetch("/game-assets/catalog.json", { credentials: "same-origin" }).then(response => {
      if (!response.ok) throw new Error("catalog");
      return response.json();
    }),
    fetchJson("/availability").catch(() => ({ assets: [] }))
  ]).then(([assets, availability]) => {
    catalog = Array.isArray(assets) ? assets : [];
    available = new Set((availability.assets || []).filter(item => item.ready).map(item => item.id));
    document.querySelector("#asset-count").textContent = String(catalog.length);
    renderFilters();
    renderAssets();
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
  const assetSelect = document.querySelector("#admin-asset-select");
  const fileForm = document.querySelector("#admin-file-form");
  const oneTimeCodes = new Map();

  function setLoggedIn(loggedIn) {
    loginPanel.hidden = loggedIn;
    dashboard.hidden = !loggedIn;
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
    const [requestData, fileData] = await Promise.all([
      fetchJson("/admin/requests"),
      fetchJson("/admin/files")
    ]);
    const requests = requestData.requests || [];
    const files = fileData.files || [];
    requestsTarget.replaceChildren();
    if (!requests.length) {
      const empty = document.createElement("p");
      empty.className = "privacy-note";
      empty.textContent = "Chưa có đơn xin sử dụng.";
      requestsTarget.append(empty);
    }
    for (const request of requests) requestsTarget.append(makeRequestRow(request));

    assetSelect.replaceChildren();
    fileStatusTarget.replaceChildren();
    for (const file of files) {
      const option = document.createElement("option");
      option.value = file.id;
      option.textContent = file.name + " — " + file.packageName;
      assetSelect.append(option);
      const row = document.createElement("div");
      row.className = "file-status-row";
      const name = document.createElement("strong");
      name.textContent = file.name;
      const state = document.createElement("span");
      state.className = file.configured ? "file-status-ready" : "file-status-missing";
      state.textContent = file.configured ? "Đã gắn file" : "Chưa gắn file";
      row.append(name, state);
      fileStatusTarget.append(row);
    }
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

  function makeOneTimeCode(request, details) {
    const box = document.createElement("div");
    box.className = "one-time-code";
    const label = document.createElement("strong");
    label.textContent = "Mã mới — chỉ hiển thị lần này";
    const code = document.createElement("code");
    code.textContent = details.password;
    const expires = document.createElement("span");
    expires.textContent = "Hết hạn: " + dateLabel(details.expiresAt);
    const copyCode = document.createElement("button");
    copyCode.type = "button";
    copyCode.textContent = "Sao chép email phản hồi";
    copyCode.addEventListener("click", async () => {
      const message = "Chào " + request.applicantName + ",\n\nYêu cầu sử dụng asset “" + request.assetName + "” đã được duyệt. Mã tải: " + details.password + "\nMã có hiệu lực đến " + dateLabel(details.expiresAt) + ". Vui lòng nhập đúng email đã dùng trong đơn tại trang thư viện FG&UA.\n\nKhông chia sẻ lại mã hoặc file tải.";
      try {
        await navigator.clipboard.writeText(message);
        setMessage(adminMessage, "Đã sao chép email có mã tải.", "success");
      } catch {
        setMessage(adminMessage, "Không thể sao chép tự động. Hãy chọn và sao chép mã trong khung này.", "error");
      }
    });
    box.append(label, code, expires, document.createElement("br"), copyCode);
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
      if (action === "approve" && result.password) oneTimeCodes.set(id, { password: result.password, expiresAt: result.expiresAt });
      else oneTimeCodes.delete(id);
      setMessage(adminMessage, action === "approve" ? "Đơn đã duyệt. Mã chỉ hiện ở đây; hãy gửi email cho người xin." : "Đã cập nhật trạng thái đơn.", "success");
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
    const key = new FormData(loginForm).get("key");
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
  fileForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = fileForm.querySelector("button[type=submit]");
    submit.disabled = true;
    const form = new FormData(fileForm);
    try {
      await fetchJson("/admin/files/" + encodeURIComponent(form.get("assetId")), {
        method: "POST",
        body: JSON.stringify({ driveLink: form.get("driveLink") })
      });
      fileForm.querySelector("input[name=driveLink]").value = "";
      setMessage(fileMessage, "Đã lưu nguồn tải kín cho asset.", "success");
      await loadAdminData();
    } catch (error) {
      setMessage(fileMessage, error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  document.querySelector("#admin-import-button").addEventListener("click", async event => {
    const button = event.currentTarget;
    const input = document.querySelector("#admin-import-file");
    const file = input.files?.[0];
    if (!file) {
      setMessage(fileMessage, "Chọn file JSON quản trị trước.", "error");
      return;
    }
    if (file.size > 18000) {
      setMessage(fileMessage, "File nhập quá lớn.", "error");
      return;
    }
    button.disabled = true;
    try {
      const imported = JSON.parse(await file.text());
      const result = await fetchJson("/admin/files/import", {
        method: "POST",
        body: JSON.stringify(imported)
      });
      input.value = "";
      setMessage(fileMessage, "Đã cấu hình " + result.configured + " file tải. File ID không được gửi ngược về trình duyệt.", "success");
      await loadAdminData();
    } catch (error) {
      setMessage(fileMessage, error instanceof SyntaxError ? "File JSON không hợp lệ." : error.message, "error");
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
