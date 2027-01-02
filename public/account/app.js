const API = "/api/platform";
const $ = selector => document.querySelector(selector);
const state = { user: null, plans: [], catalog: [], selectedPlan: null, selectedRequestKey: "" };

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = String(text);
  return el;
}
function money(value) {
  const n = Number(value || 0);
  return n ? new Intl.NumberFormat("vi-VN").format(n) + " ₫" : "Chưa công bố";
}
function bytes(value) {
  const n = Number(value || 0);
  if (!n) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const place = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  return (n / Math.pow(1024, place)).toFixed(place === 0 ? 0 : 1) + " " + units[place];
}
function speed(value) { return bytes(value) + "/giây"; }
function checkoutRequestKey(planId) {
  const key = "fg-platform-checkout:" + String(planId);
  try {
    const stored = sessionStorage.getItem(key);
    if (stored && /^[A-Za-z0-9_-]{20,80}$/.test(stored)) return stored;
  } catch {}
  const fresh = (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2, "0")).join("")).replaceAll("-", "");
  try { sessionStorage.setItem(key, fresh); } catch {}
  return fresh;
}
function date(value) {
  if (!value) return "—";
  const n = Number(value);
  const d = new Date(n < 100000000000 ? n * 1000 : n);
  return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(d);
}
function duration(seconds) {
  const days = Math.round(Number(seconds || 0) / 86400);
  return days === 30 ? "30 ngày" : days + " ngày";
}
function tierName(value) {
  return [
    "Cơ bản · 2D, giao diện, âm thanh",
    "Cộng thêm 3D và hoạt ảnh",
    "Cộng thêm hiệu ứng và công cụ",
    "Toàn bộ nhóm, gồm mẫu game"
  ][Number(value) - 1] || ("Hạng " + value);
}
function showNotice(message, error = false) {
  const el = $("#notice");
  el.textContent = message || "";
  el.hidden = !message;
  el.classList.toggle("error", error);
}
async function call(path, options = {}) {
  const response = await fetch(API + path, {
    credentials: "include",
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) throw new Error(result.error || "Chưa thực hiện được. Hãy thử lại.");
  return result;
}
function recommendedAssetTier(category, sourcePriceVnd, valueRating) {
  const price = Math.max(0, Number(sourcePriceVnd) || 0);
  const rating = Math.min(5, Math.max(1, Number(valueRating) || 1));
  const categoryTier = category === "Mẫu game" ? 4
    : category === "Hiệu ứng" || category === "Công cụ" ? 3
      : category === "3D" || category === "Hoạt ảnh" || category === "2D" || category === "Giao diện" ? 2 : 1;
  const priceTier = price >= 1500000 ? 4 : price >= 600000 ? 3 : price >= 150000 ? 2 : 1;
  const valueTier = rating >= 5 ? 4 : rating >= 4 ? 3 : rating >= 3 ? 2 : 1;
  return Math.max(categoryTier, priceTier, valueTier);
}
function saveStatusNode() {
  const status = node("span", "save-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  return status;
}
async function saveWithFeedback(button, status, action, successText = "Đã lưu thay đổi.") {
  const idleText = button.dataset.idleText || button.textContent || "Lưu";
  button.dataset.idleText = idleText;
  if (button._saveResetTimer) clearTimeout(button._saveResetTimer);
  button.disabled = true;
  button.dataset.saveState = "saving";
  button.classList.remove("save-success", "save-error");
  button.classList.add("is-saving");
  button.setAttribute("aria-busy", "true");
  button.textContent = "Đang lưu…";
  status.className = "save-status is-saving";
  status.textContent = "Đang lưu thay đổi…";
  try {
    await action();
    button.dataset.saveState = "success";
    button.classList.remove("is-saving");
    button.classList.add("save-success");
    button.textContent = "Đã lưu ✓";
    status.className = "save-status is-success";
    status.textContent = successText;
    showNotice(successText);
  } catch (error) {
    button.dataset.saveState = "error";
    button.classList.remove("is-saving");
    button.classList.add("save-error");
    button.textContent = "Thử lại";
    status.className = "save-status is-error";
    status.textContent = "Chưa lưu: " + (error?.message || "Hãy thử lại.");
    showNotice(error?.message || "Chưa lưu được. Hãy thử lại.", true);
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
    button._saveResetTimer = setTimeout(() => {
      if (!button.isConnected || button.dataset.saveState === "saving") return;
      button.textContent = button.dataset.idleText || idleText;
      button.classList.remove("is-saving", "save-success", "save-error");
      delete button.dataset.saveState;
      status.className = "save-status";
      status.textContent = "";
    }, 3500);
  }
}
function catalogItem(id) {
  return Array.isArray(state.catalog)
    ? state.catalog.find(item => String(item.id) === String(id)) || null
    : null;
}
function catalogItems(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.assets)) return payload.assets;
  return [];
}
function planCard(plan, index) {
  const card = node("article", "plan-card" + (index === 2 ? " featured" : "") + (plan.enabled ? "" : " disabled"));
  const kicker = node("div", "plan-kicker");
  kicker.append(node("span", "", "GÓI " + String(index + 1).padStart(2, "0")));
  kicker.append(node("span", "", plan.enabled ? "ĐANG MỞ" : "CHƯA MỞ BÁN"));
  card.append(kicker);
  card.append(node("h3", "", plan.name));
  const price = node("p", "plan-price", plan.enabled ? money(plan.price_vnd) : (plan.price_vnd ? "Dự kiến " + money(plan.price_vnd) : "Giá đang cập nhật"));
  if (plan.price_vnd) price.append(node("small", "", " / " + duration(plan.duration_seconds)));
  card.append(price);
  card.append(node("p", "plan-description", plan.description));
  const list = node("ul", "plan-details");
  const details = [
    ["Dung lượng", bytes(plan.quota_bytes)],
    ["Tốc độ tối đa", speed(plan.speed_bytes_per_second)],
    ["Tài nguyên", tierName(plan.access_tier)],
    ["Lượt tải mỗi ngày", Number(plan.daily_download_limit) + " lượt"],
    ["Tải đồng thời", plan.max_concurrent + " lượt"]
  ];
  for (const [label, value] of details) {
    const li = node("li");
    li.append(node("span", "", label), node("strong", "", value));
    list.append(li);
  }
  card.append(list);
  const button = node("button", "primary-button", plan.enabled ? "Chọn gói" : "Chưa mở bán");
  button.type = "button";
  button.disabled = !plan.enabled;
  button.addEventListener("click", () => choosePlan(plan));
  card.append(button);
  return card;
}
function renderPlans() {
  const root = $("#plans");
  root.replaceChildren();
  if (!state.plans.length) {
    root.append(node("div", "loading-card", "Chưa tải được thông tin gói. Vui lòng tải lại trang sau ít phút."));
    return;
  }
  state.plans.forEach((plan, index) => root.append(planCard(plan, index)));
  if (!state.plans.some(plan => plan.enabled)) {
    const message = node("p", "plan-availability", "Các gói thành viên hiện chưa mở bán. Thông tin sẽ được cập nhật tại đây khi sẵn sàng.");
    message.setAttribute("role", "status");
    root.append(message);
  }
}
function renderMembership() {
  $("#login").hidden = Boolean(state.user);
  const accountLead = $("#account-lead");
  if (accountLead) accountLead.textContent = state.user
    ? "Bạn đã đăng nhập. Xem gói, hạn mức tải và các giao dịch của bạn tại FG Assets."
    : "Đăng nhập bằng Google để xem gói đang dùng, hạn mức tải và các giao dịch của bạn trên FG Assets.";
  const secureNote = $("#secure-note");
  if (secureNote) secureNote.hidden = Boolean(state.user);
  $("#logout").hidden = !state.user;
  $("#history").hidden = !state.user;
  $("#account-badge").textContent = state.user ? "ĐÃ ĐĂNG NHẬP" : "CHƯA ĐĂNG NHẬP";
  $("#account-email").textContent = state.user
    ? (state.user.name ? state.user.name + " · " : "") + state.user.email
    : "Đăng nhập để xem quyền truy cập và dung lượng còn lại.";
  $("#active-plan").hidden = !state.user;
  $("#active-plan").replaceChildren();
  if (state.user) {
    const current = (state.subscriptions || []).find(x => x.status === "active" && Number(x.starts_at) <= Date.now() / 1000 && Number(x.ends_at) > Date.now() / 1000);
    if (current) {
      const remaining = Math.max(0, Number(current.quota_bytes) - Number(current.used_bytes) - Number(current.reserved_bytes || 0));
      const line1 = node("strong", "", current.plan_name + " · còn " + bytes(remaining));
      const line2 = node("div", "", bytes(current.used_bytes) + " / " + bytes(current.quota_bytes) + " đã tải");
      const line3 = node("div", "", Number(current.downloads_today || 0) + " / " + Number(current.daily_download_limit || 0) + " lượt tải hôm nay");
      const line4 = node("div", "", "Hết hạn " + date(current.ends_at));
      $("#active-plan").append(line1, line2);
      if (Number(current.reserved_bytes) > 0) $("#active-plan").append(node("div", "", bytes(current.reserved_bytes) + " đang dành cho lượt tải đang chạy"));
      $("#active-plan").append(line3, line4);
    } else {
      $("#active-plan").append(node("strong", "", "Chưa có gói đang hoạt động"));
      const next = (state.subscriptions || []).find(x => x.status === "scheduled");
      if (next) $("#active-plan").append(node("div", "", next.plan_name + " bắt đầu " + date(next.starts_at)));
    }
  }
  $("#subscriptions-list").replaceChildren();
  for (const item of state.subscriptions || []) {
    const row = node("div", "history-item");
    row.append(node("strong", "", item.plan_name + " · " + (item.status === "scheduled" ? "Sắp đến hạn" : item.status === "active" ? "Đang dùng" : item.status)));
    row.append(node("span", "", date(item.starts_at) + " — " + date(item.ends_at) + " · " + bytes(item.used_bytes) + "/" + bytes(item.quota_bytes)));
    $("#subscriptions-list").append(row);
  }
  if (!(state.subscriptions || []).length) $("#subscriptions-list").append(node("p", "empty-state", "Bạn chưa có gói thành viên."));
  $("#orders-list").replaceChildren();
  for (const item of state.orders || []) {
    const row = node("div", "history-item");
    row.append(node("strong", "", item.plan_name + " · " + money(item.amount_vnd)));
    row.append(node("span", "", "Đơn " + item.order_code + " · " + paymentStatus(item.status) + " · " + date(item.created_at)));
    $("#orders-list").append(row);
  }
  if (!(state.orders || []).length) $("#orders-list").append(node("p", "empty-state", "Chưa có giao dịch."));
  $("#downloads-list").replaceChildren();
  for (const item of state.downloads || []) {
    const row = node("div", "history-item");
    row.append(node("strong", "", catalogItem(item.asset_id)?.name || "Tài nguyên " + item.asset_id));
    row.append(node("span", "", bytes(item.bytes_sent) + " · " + (item.outcome === "complete" ? "Hoàn tất" : item.outcome) + " · " + date(item.started_at)));
    $("#downloads-list").append(row);
  }
  if (!(state.downloads || []).length) $("#downloads-list").append(node("p", "empty-state", "Chưa có lượt tải."));
  const isAdmin = Boolean(state.user?.isAdmin);
  $("#admin").hidden = !isAdmin;
  $("#admin-nav").hidden = !isAdmin;
  if (isAdmin) loadAdmin();
}
function paymentStatus(status) {
  return ({ pending: "Đang chờ thanh toán", paid: "Đã thanh toán", failed: "Thất bại", expired: "Hết hạn", cancelled: "Đã hủy", refunded: "Đã hoàn tiền" })[status] || status;
}
function choosePlan(plan) {
  if (!state.user) {
    window.location.assign(API + "/oauth/start?next=" + encodeURIComponent(window.location.href));
    return;
  }
  state.selectedPlan = plan;
  state.selectedRequestKey = checkoutRequestKey(plan.plan_id);
  $("#checkout-title").textContent = plan.name + " · " + money(plan.price_vnd);
  $("#checkout-description").textContent = duration(plan.duration_seconds) + ", " + Number(plan.daily_download_limit) + " lượt tải mỗi ngày, " + bytes(plan.quota_bytes) + " tổng dung lượng, tốc độ tối đa " + speed(plan.speed_bytes_per_second) + ", " + tierName(plan.access_tier) + ". Nếu bạn đang có gói, gói này sẽ bắt đầu sau gói hiện tại.";
  $("#terms-accepted").checked = false;
  $("#checkout-message").textContent = "";
  $("#checkout-dialog").showModal();
}
async function startCheckout() {
  const button = $("#checkout-pay");
  if (!$("#terms-accepted").checked) {
    $("#checkout-message").textContent = "Hãy xác nhận điều khoản trước khi tiếp tục.";
    return;
  }
  button.disabled = true;
  $("#checkout-message").textContent = "Đang tạo đơn thanh toán bảo mật…";
  try {
    const result = await call("/payment/orders", {
      method: "POST",
      body: JSON.stringify({ planId: state.selectedPlan.plan_id, acceptedTerms: true, requestKey: state.selectedRequestKey })
    });
    window.location.assign(result.checkoutUrl);
  } catch (error) {
    $("#checkout-message").textContent = error.message;
    if (error.message.includes("Đơn trước đã kết thúc")) {
      try { sessionStorage.removeItem("fg-platform-checkout:" + state.selectedPlan.plan_id); } catch {}
      state.selectedRequestKey = checkoutRequestKey(state.selectedPlan.plan_id);
    }
    button.disabled = false;
  }
}
function table(headers, rows) {
  const wrap = node("div", "admin-table-wrap");
  const tableEl = node("table", "admin-table");
  const head = node("thead");
  const tr = node("tr");
  headers.forEach(value => tr.append(node("th", "", value)));
  head.append(tr);
  tableEl.append(head);
  const body = node("tbody");
  for (const values of rows) {
    const row = node("tr");
    values.forEach(value => row.append(node("td", "", value)));
    body.append(row);
  }
  tableEl.append(body);
  wrap.append(tableEl);
  return wrap;
}
function inputField(labelText, value, type = "text", step = "") {
  const label = node("label", "", labelText);
  const input = document.createElement("input");
  input.type = type;
  input.value = value;
  if (step) input.step = step;
  label.append(input);
  return { label, input };
}
function selectField(labelText, items, selected) {
  const label = node("label", "", labelText);
  const select = document.createElement("select");
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.value;
    option.textContent = item.label;
    option.selected = String(item.value) === String(selected);
    select.append(option);
  }
  label.append(select);
  return { label, input: select };
}
async function loadAdmin() {
  const results = await Promise.allSettled([
    call("/admin/overview"), call("/admin/plans"), call("/admin/assets"), call("/admin/orders"),
    call("/admin/users"), call("/admin/transactions"), call("/admin/daily"), call("/admin/webhooks"), call("/admin/audit")
  ]);
  const data = (index, selector, label) => {
    const result = results[index];
    if (result.status === "fulfilled") return result.value;
    const message = result.reason?.message || "Hãy thử cập nhật lại.";
    $(selector).replaceChildren(node("p", "admin-load-error", label + " chưa tải được: " + message));
    return null;
  };
  const overview = data(0, "#admin-stats", "Thống kê");
  const plans = data(1, "#admin-plans", "Gói thành viên");
  const assets = data(2, "#admin-assets", "Phân loại tài nguyên");
  const orders = data(3, "#admin-orders", "Đơn hàng");
  const users = data(4, "#admin-users", "Tài khoản");
  const transactions = data(5, "#admin-transactions", "Giao dịch");
  const daily = data(6, "#admin-daily", "Thống kê ngày");
  const webhooks = data(7, "#admin-webhooks", "Thông báo PayOS");
  const audit = data(8, "#admin-audit", "Nhật ký quản trị");
  if (overview) renderStats(overview.stats);
  if (plans) renderAdminPlans(plans.plans);
  if (assets) renderAdminAssets(assets.assets, assets.categories);
  if (users) renderAdminUsers(users.users);
  if (orders) $("#admin-orders").replaceChildren(table(
    ["Mã đơn", "Gmail", "Gói", "Số tiền", "Trạng thái", "Ngày"],
    (orders.orders || []).map(x => [x.order_code, x.email, x.plan_name, money(x.amount_vnd), paymentStatus(x.status), date(x.created_at)])
  ));
  if (transactions) $("#admin-transactions").replaceChildren(table(
    ["Mã đơn", "Gmail", "Gói", "Loại", "Số tiền", "Mã đối soát", "Thời điểm"],
    (transactions.transactions || []).map(x => [x.order_code, x.email, x.plan_name, x.kind === "refund" ? "Hoàn tiền" : "Thanh toán", money(x.amount_vnd), x.provider_reference || "—", date(x.created_at)])
  ));
  if (daily) $("#admin-daily").replaceChildren(table(
    ["Ngày", "Đơn đã trả", "Doanh thu gộp", "Hoàn tiền", "Lượt tải", "Dung lượng gửi"],
    (daily.days || []).map(x => [x.day, x.paid_order_count, money(x.gross_revenue_vnd), money(x.refunds_vnd), x.download_count, bytes(x.bytes_sent)])
  ));
  if (webhooks) $("#admin-webhooks").replaceChildren(table(
    ["Mã đơn từ PayOS", "Mã tham chiếu", "Gmail", "Kết quả", "Thời điểm"],
    (webhooks.receipts || []).map(x => [x.order_code, x.provider_reference, x.email || "Chưa ghép được đơn", "Đã lưu để đối soát", date(x.received_at)])
  ));
  if (audit) $("#admin-audit").replaceChildren(table(
    ["Thao tác", "Đối tượng", "Lý do", "Quản trị", "Thời điểm"],
    (audit.entries || []).map(x => [x.action, x.target_type + " " + x.target_id, x.reason, x.actor_email, date(x.created_at)])
  ));
}
function renderAdminUsers(users) {
  const wrap = node("div", "admin-table-wrap");
  const tableEl = node("table", "admin-table");
  const head = node("thead");
  const heading = node("tr");
  ["Gmail", "Tên", "Trạng thái", "Tạo lúc", "Lý do và thao tác"].forEach(value => heading.append(node("th", "", value)));
  head.append(heading);
  tableEl.append(head);
  const body = node("tbody");
  for (const user of users || []) {
    const row = node("tr");
    const statusCell = node("td", "", user.status === "active" ? "Đang hoạt động" : "Đã khóa");
    row.append(node("td", "", user.email), node("td", "", user.display_name || "—"), statusCell, node("td", "", date(user.created_at)));
    const actionCell = node("td", "", "");
    const control = node("div", "user-admin-control");
    const reason = document.createElement("input");
    reason.maxLength = 500;
    reason.placeholder = "Nhập lý do";
    reason.setAttribute("aria-label", "Lý do thay đổi tài khoản " + user.email);
    const button = node("button", "quiet-button", user.status === "active" ? "Khóa tài khoản" : "Mở khóa");
    button.type = "button";
    const feedback = saveStatusNode();
    button.addEventListener("click", async () => {
      if (!reason.value.trim()) { reason.focus(); showNotice("Nhập lý do trước khi lưu.", true); return; }
      await saveWithFeedback(button, feedback, async () => {
        const nextStatus = user.status === "active" ? "blocked" : "active";
        await call("/admin/users/" + encodeURIComponent(user.user_id), {
          method: "POST", body: JSON.stringify({ status: nextStatus, reason: reason.value.trim() })
        });
        user.status = nextStatus;
        statusCell.textContent = nextStatus === "active" ? "Đang hoạt động" : "Đã khóa";
        button.dataset.idleText = nextStatus === "active" ? "Khóa tài khoản" : "Mở khóa";
      }, "Trạng thái tài khoản đã được lưu.");
    });
    control.append(reason, button, feedback);
    actionCell.append(control);
    row.append(actionCell);
    body.append(row);
  }
  if (!(users || []).length) {
    const row = node("tr");
    const cell = node("td", "", "Chưa có tài khoản người dùng.");
    cell.colSpan = 5;
    row.append(cell);
    body.append(row);
  }
  tableEl.append(body);
  wrap.append(tableEl);
  $("#admin-users").replaceChildren(wrap);
}
function renderStats(stats) {
  const items = [
    ["Tài khoản", stats.users], ["Đang có gói", stats.activeMembers], ["Doanh thu gộp", money(stats.grossRevenueVnd)],
    ["Hoàn tiền", money(stats.refundsVnd)], ["Doanh thu thuần", money(stats.revenueVnd)],
    ["Đơn chờ", stats.pendingOrders], ["Lượt tải", stats.downloadCount], ["Dữ liệu đã gửi", bytes(stats.bytesSent)]
  ];
  $("#admin-stats").replaceChildren();
  for (const [label, value] of items) {
    const card = node("div", "stat-card");
    card.append(node("span", "", label), node("strong", "", value));
    $("#admin-stats").append(card);
  }
}
function renderAdminPlans(plans) {
  const root = $("#admin-plans");
  root.replaceChildren();
  for (const plan of plans || []) {
    const row = node("form", "admin-plan-row");
    row.addEventListener("submit", event => event.preventDefault());
    const identity = node("div", "");
    identity.append(node("strong", "", "Mã gói " + plan.plan_id), node("div", "empty-state", "Cấu hình sẽ áp dụng cho đơn mới."));
    row.append(identity);
    const name = inputField("Tên gói", plan.name, "text");
    const durationDays = inputField("Thời hạn (ngày)", Math.round(Number(plan.duration_seconds) / 86400), "number", "1");
    const description = inputField("Mô tả", plan.description, "text");
    const price = inputField("Giá VND", plan.price_vnd, "number", "1000");
    const quota = inputField("Dung lượng GiB", (Number(plan.quota_bytes) / 1024 ** 3).toFixed(2), "number", "0.1");
    const speedInput = inputField("Tốc độ MiB/s", (Number(plan.speed_bytes_per_second) / 1024 ** 2).toFixed(1), "number", "0.1");
    const tier = selectField("Hạng cao nhất", [1,2,3,4].map(x => ({ value: x, label: "Hạng " + x })), plan.access_tier);
    const parallel = inputField("Lượt đồng thời", plan.max_concurrent, "number", "1");
    const dailyLimit = inputField("Lượt tải mỗi ngày", plan.daily_download_limit, "number", "1");
    const active = document.createElement("label");
    active.className = "checkbox-label";
    const activeInput = document.createElement("input");
    activeInput.type = "checkbox";
    activeInput.checked = Number(plan.enabled) === 1;
    active.append(activeInput, node("span", "", "Mở bán"));
    description.label.className = "plan-description-field";
    row.append(name.label, durationDays.label, price.label, quota.label, speedInput.label, tier.label, parallel.label, dailyLimit.label, active, description.label);
    const reason = inputField("Lý do cập nhật", "Cấu hình gói thành viên");
    reason.label.className = "plan-reason";
    const save = node("button", "quiet-button", "Lưu");
    save.type = "button";
    const feedback = node("div", "admin-save-area");
    const status = saveStatusNode();
    feedback.append(save, status);
    save.addEventListener("click", () => saveWithFeedback(save, status, async () => {
      const payload = {
        name: name.input.value,
        durationDays: Number(durationDays.input.value),
        description: description.input.value,
        priceVnd: Number(price.input.value),
        quotaBytes: Math.round(Number(quota.input.value) * 1024 ** 3),
        speedBytesPerSecond: Math.round(Number(speedInput.input.value) * 1024 ** 2),
        accessTier: Number(tier.input.value),
        maxConcurrent: Number(parallel.input.value),
        dailyDownloadLimit: Number(dailyLimit.input.value),
        enabled: activeInput.checked,
        reason: reason.input.value
      };
      await call("/admin/plans/" + encodeURIComponent(plan.plan_id), { method: "POST", body: JSON.stringify(payload) });
      const current = state.plans.find(item => item.plan_id === plan.plan_id);
      if (current) Object.assign(current, {
        name: payload.name, description: payload.description, duration_seconds: payload.durationDays * 86400,
        price_vnd: payload.priceVnd, quota_bytes: payload.quotaBytes, speed_bytes_per_second: payload.speedBytesPerSecond,
        access_tier: payload.accessTier, max_concurrent: payload.maxConcurrent,
        daily_download_limit: payload.dailyDownloadLimit, enabled: payload.enabled ? 1 : 0
      });
      renderPlans();
    }, "Cấu hình gói đã được lưu."));
    row.append(reason.label, feedback);
    root.append(row);
  }
}
function renderAdminAssets(assets, categories) {
  const root = $("#admin-assets");
  root.replaceChildren();
  if (!(assets || []).length) {
    root.append(node("p", "empty-state", "Chưa có tài nguyên trong danh mục để phân loại."));
    return;
  }
  const valueOptions = [
    { value: 1, label: "1 · Cơ bản" },
    { value: 2, label: "2 · Phổ thông" },
    { value: 3, label: "3 · Khá cao" },
    { value: 4, label: "4 · Cao" },
    { value: 5, label: "5 · Rất cao" }
  ];
  for (const asset of assets || []) {
    const item = catalogItem(asset.asset_id);
    const row = node("form", "admin-asset-row");
    row.addEventListener("submit", event => event.preventDefault());
    const name = node("div", "admin-asset-name");
    name.append(node("strong", "", item?.name || asset.catalog_name || asset.package_name || "Tài nguyên " + asset.asset_id), node("small", "", "Mã " + asset.asset_id));
    const visibility = document.createElement("label");
    visibility.className = "checkbox-label asset-visible-toggle";
    const visibilityInput = document.createElement("input");
    visibilityInput.type = "checkbox";
    visibilityInput.checked = Number(asset.catalog_visible) !== 0;
    visibility.append(visibilityInput, node("span", "", "Hiển thị trên thư viện"));
    name.append(visibility);
    const category = selectField("Loại tài nguyên", (categories || []).map(x => ({ value: x, label: x })), asset.category);
    const sourcePrice = inputField("Giá gốc tham khảo (VND)", Number(asset.source_price_vnd) || 0, "number", "0");
    sourcePrice.input.min = "0";
    sourcePrice.input.step = "1000";
    const valueRating = selectField("Giá trị sử dụng", valueOptions, Number(asset.value_rating) || 3);
    const tier = selectField("Hạng truy cập", [1,2,3,4].map(x => ({ value: x, label: "Hạng " + x })), asset.required_tier);
    const recommendation = node("button", "tier-recommendation", "");
    recommendation.type = "button";
    recommendation.setAttribute("aria-label", "Áp dụng hạng đề xuất");
    tier.label.append(recommendation);
    const refreshRecommendation = () => {
      const suggested = recommendedAssetTier(category.input.value, sourcePrice.input.value, valueRating.input.value);
      recommendation.textContent = Number(sourcePrice.input.value) > 0
        ? "Hạng gợi ý " + suggested + " · bấm để áp dụng"
        : "Hạng gợi ý " + suggested + " · chưa nhập giá";
      recommendation.setAttribute("aria-label", "Áp dụng hạng " + suggested + " được đề xuất");
      recommendation.onclick = () => {
        tier.input.value = String(suggested);
        showNotice("Đã chọn hạng " + suggested + " cho " + (item?.name || asset.catalog_name || "tài nguyên") + ". Nhấn Lưu để ghi lại.");
      };
    };
    [category.input, sourcePrice.input, valueRating.input].forEach(control => control.addEventListener("input", refreshRecommendation));
    [category.input, valueRating.input].forEach(control => control.addEventListener("change", refreshRecommendation));
    refreshRecommendation();
    const status = selectField("Tình trạng quyền", [
      { value: "unverified", label: "Chưa xác minh quyền" },
      { value: "allowed", label: "Được phép theo xác nhận" },
      { value: "blocked", label: "Không được phép" }
    ], asset.distribution_status);
    const size = inputField("Dung lượng GiB", (Number(asset.size_bytes) / 1024 ** 3).toFixed(3), "number", "0.001");
    const autoSize = document.createElement("label");
    autoSize.className = "checkbox-label asset-auto-size";
    const autoSizeInput = document.createElement("input");
    autoSizeInput.type = "checkbox";
    autoSizeInput.checked = Number(asset.size_override) !== 1;
    autoSize.append(autoSizeInput, node("span", "", "Theo danh mục"));
    size.input.disabled = autoSizeInput.checked;
    autoSizeInput.addEventListener("change", () => { size.input.disabled = autoSizeInput.checked; });
    const reason = inputField("Lý do cập nhật", "Xếp hạng theo giá và giá trị tài nguyên");
    reason.label.className = "admin-asset-reason";
    const save = node("button", "quiet-button", "Lưu");
    save.type = "button";
    const feedback = node("div", "admin-save-area");
    const saveStatus = saveStatusNode();
    feedback.append(save, saveStatus);
    save.addEventListener("click", () => saveWithFeedback(save, saveStatus, async () => {
      const sourcePriceVnd = Number(sourcePrice.input.value);
      const valueRatingNumber = Number(valueRating.input.value);
      await call("/admin/assets/" + encodeURIComponent(asset.asset_id), {
        method: "POST",
        body: JSON.stringify({
          category: category.input.value,
          requiredTier: Number(tier.input.value),
          sourcePriceVnd,
          valueRating: valueRatingNumber,
          distributionStatus: status.input.value,
          sizeBytes: Math.round(Number(size.input.value) * 1024 ** 3),
          autoSize: autoSizeInput.checked,
          catalogVisible: visibilityInput.checked,
          rightsReference: asset.rights_reference || "",
          reason: reason.input.value
        })
      });
      Object.assign(asset, {
        category: category.input.value,
        required_tier: Number(tier.input.value),
        source_price_vnd: sourcePriceVnd,
        value_rating: valueRatingNumber,
        distribution_status: status.input.value,
        catalog_visible: visibilityInput.checked
      });
    }, "Thông tin và hạng tài nguyên đã được lưu."));
    row.append(name, category.label, sourcePrice.label, valueRating.label, tier.label, status.label, size.label, autoSize, feedback, reason.label);
    root.append(row);
  }
}
function setupAdminTabs() {
  const root = $("#admin");
  if (!root) return;
  const tabs = Array.from(root.querySelectorAll("[data-admin-tab]"));
  const panels = Array.from(root.querySelectorAll("[data-admin-panel]"));
  const activate = (name, moveFocus = false) => {
    const selected = tabs.find(tab => tab.dataset.adminTab === name) || tabs[0];
    if (!selected) return;
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    for (const panel of panels) panel.hidden = panel.dataset.adminPanel !== selected.dataset.adminTab;
    if (moveFocus) selected.focus();
  };
  for (const tab of tabs) {
    tab.addEventListener("click", () => activate(tab.dataset.adminTab));
    tab.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const current = tabs.indexOf(tab);
      const next = event.key === "Home" ? 0
        : event.key === "End" ? tabs.length - 1
          : (current + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
      activate(tabs[next].dataset.adminTab, true);
    });
  }
  const activateFromHash = () => {
    let target;
    try { target = document.getElementById(decodeURIComponent(window.location.hash.slice(1))); } catch {}
    const panel = target?.closest("[data-admin-panel]");
    if (panel) activate(panel.dataset.adminPanel);
  };
  root.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#admin-"]');
    if (!link) return;
    let target;
    try { target = document.getElementById(decodeURIComponent(link.hash.slice(1))); } catch {}
    const panel = target?.closest("[data-admin-panel]");
    if (panel) activate(panel.dataset.adminPanel);
  });
  window.addEventListener("hashchange", activateFromHash);
  activate("overview");
  activateFromHash();
}
async function init() {
  setupAdminTabs();
  const themeButton = $("#theme-toggle");
  try {
    const stored = localStorage.getItem("fg-platform-theme");
    if (stored) document.documentElement.dataset.theme = stored;
  } catch {}
  function updateThemeButton() {
    themeButton.textContent = document.documentElement.dataset.theme === "dark" ? "Giao diện sáng" : "Giao diện tối";
  }
  updateThemeButton();
  themeButton.addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("fg-platform-theme", theme); } catch {}
    updateThemeButton();
  });
  const params = new URLSearchParams(window.location.search);
  const loginStatus = params.get("login");
  const loginNext = params.get("next") || window.location.href;
  $("#login").addEventListener("click", () => {
    window.location.assign(API + "/oauth/start?next=" + encodeURIComponent(loginNext));
  });
  $("#logout").addEventListener("click", async () => {
    try { await call("/logout", { method: "POST", body: "{}" }); } catch {}
    window.location.assign("/");
  });
  $("#checkout-pay").addEventListener("click", startCheckout);
  $("#checkout-close").addEventListener("click", () => $("#checkout-dialog").close());
  const adminRefresh = $("#admin-refresh");
  const adminRefreshStatus = saveStatusNode();
  adminRefresh.insertAdjacentElement("afterend", adminRefreshStatus);
  adminRefresh.addEventListener("click", () => saveWithFeedback(adminRefresh, adminRefreshStatus, loadAdmin, "Số liệu đã được cập nhật."));
  $("#refund-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector("button[type=submit]");
    let feedback = button.nextElementSibling;
    if (!feedback?.classList.contains("save-status")) {
      feedback = saveStatusNode();
      button.insertAdjacentElement("afterend", feedback);
    }
    await saveWithFeedback(button, feedback, async () => {
      await call("/admin/refunds", {
        method: "POST",
        body: JSON.stringify({
          orderCode: Number(form.get("orderCode")),
          providerReference: String(form.get("providerReference") || "").trim(),
          reason: String(form.get("reason") || "").trim()
        })
      });
      event.currentTarget.reset();
    }, "Đã ghi nhận hoàn tiền và thu hồi gói của đơn này.");
  });
  if (params.get("payment") === "return") showNotice("Đã quay lại từ cổng thanh toán. Hệ thống sẽ cập nhật gói sau khi xác minh giao dịch.");
  if (params.get("payment") === "cancel") showNotice("Bạn đã hủy tại trang thanh toán. Đơn chưa được xác nhận.");
  try {
    const catalogResponse = await fetch("/catalog.json", { cache: "no-store" });
    if (catalogResponse.ok) {
      state.catalog = catalogItems(await catalogResponse.json());
      const total = state.catalog.reduce((sum, item) => sum + Number(item.sizeBytes || 0), 0);
      $("#catalog-total").textContent = total ? bytes(total) + " · " + state.catalog.length + " tài nguyên" : "Chưa có số liệu";
    }
  } catch {}
  try {
    const [plans, me] = await Promise.all([call("/plans"), call("/me")]);
    state.plans = plans.plans || [];
    if (me.authenticated) {
      state.user = me.user;
      state.subscriptions = me.subscriptions || [];
      state.orders = me.orders || [];
      state.downloads = me.downloads || [];
    }
    if (loginStatus) {
      if (me.authenticated) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("login");
        window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      } else {
        const loginMessage = loginStatus === "setup"
          ? "Đăng nhập Google đang chờ cấu hình."
          : loginStatus === "unverified"
            ? "Google chưa xác nhận địa chỉ email này. Hãy thử tài khoản Gmail đã xác minh."
            : loginStatus === "blocked"
              ? "Tài khoản này hiện chưa thể đăng nhập. Vui lòng liên hệ hỗ trợ."
              : "Chưa thể hoàn tất đăng nhập. Hãy thử lại hoặc liên hệ hỗ trợ.";
        showNotice(loginMessage, loginStatus !== "setup");
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("login");
        window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      }
    }
    renderPlans();
    renderMembership();
    if (["/quanli", "/quanli/"].includes(window.location.pathname) && !state.user?.isAdmin) showNotice("Tài khoản này chưa được cấp quyền quản trị.", true);
    if (params.get("payment") === "return" && state.user) {
      const orderCode = params.get("orderCode");
      const refreshPaidOrder = async remaining => {
        if (!orderCode || remaining <= 0) return;
        const latest = await call("/me");
        state.subscriptions = latest.subscriptions || [];
        state.orders = latest.orders || [];
        renderMembership();
        if ((state.orders || []).some(x => String(x.order_code) === String(orderCode) && x.status === "paid")) {
          const paid = state.orders.find(x => String(x.order_code) === String(orderCode));
          if (paid?.plan_id) try { sessionStorage.removeItem("fg-platform-checkout:" + paid.plan_id); } catch {}
          showNotice("Đã xác nhận thanh toán. Gói của bạn đã được cập nhật.");
          return;
        }
        window.setTimeout(() => refreshPaidOrder(remaining - 1).catch(() => {}), 3000);
      };
      window.setTimeout(() => refreshPaidOrder(12).catch(() => {}), 1200);
    }
  } catch (error) {
    $("#plans").replaceChildren(node("div", "loading-card", error.message));
    showNotice(error.message, true);
  }
}
init();
