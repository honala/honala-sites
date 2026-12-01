"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#workspace");
const drawer = $("#drawer");
const modal = $("#modal");
const overlay = $("#overlay");
const topPopover = $("#topPopover");
const names = { all: "全部平台", amazon: "Amazon", ozon: "Ozon" };
const sections = {
  overview: ["运营总览", "grid"],
  orders: ["订单管理", "clipboard"],
  products: ["商品管理", "package"],
  inventory: ["库存管理", "boxes"],
  stores: ["店铺管理", "store"],
};
const orderStatuses = { all: "全部订单", pending: "待发货", shipped: "已发货", complete: "已完成", refund: "已退款" };
const productIcons = ["headphones", "coffee", "keyboard", "lightbulb", "battery", "briefcase"];
const productsById = new Map(ERP_DATA.products.map(product => [product.id, product]));
const platforms = ["amazon", "ozon"];
const pageSize = 8;
const number = new Intl.NumberFormat("zh-CN");
const money = (amount, currency = "CNY", digits = currency === "CNY" || currency === "RUB" ? 0 : 2) => new Intl.NumberFormat("zh-CN", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount).replaceAll("CN¥", "¥");
const endDate = new Date(Date.UTC(2026, 10, 23));
const sum = values => values.reduce((total, value) => total + value, 0);
const storageKey = "honala-erp-demo-v1";
let saved = {};
try { saved = JSON.parse(localStorage.getItem(storageKey) || "{}") || {}; } catch {}
const state = {
  view: "overview", platform: "all", days: 7, metric: "sales", hidden: [], status: "all",
  query: "", store: "all", orderSort: "newest", orderPage: 1, lowOnly: false,
  stock: { ...saved.stock }, dispatched: { ...saved.dispatched }, sync: "14:36",
  unread: true, popover: "", activeDialog: "", dialogID: null,
};
let toastTimer;
let previousFocus;
let syncing = false;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify({ stock: state.stock, dispatched: state.dispatched })); } catch {}
}
function shortDate(daysAgo) {
  const date = new Date(endDate.getTime() - daysAgo * 86400000);
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}
function storesInScope() {
  return ERP_DATA.stores.filter(store => state.platform === "all" || store.platform === state.platform);
}
function stockOf(product, platform) {
  const base = platform === "amazon" ? product.amazonStock : product.ozonStock;
  return base + (Number(state.stock[`${product.id}-${platform}`]) || 0);
}
function stockTotal(product) {
  return state.platform === "all" ? sum(platforms.map(platform => stockOf(product, platform))) : stockOf(product, state.platform);
}
function stockStatus(product) {
  const amount = state.platform === "all" ? Math.min(...platforms.map(platform => stockOf(product, platform))) : stockTotal(product);
  if (amount === 0) return "out";
  return amount < 15 ? "low" : "ok";
}
function scopedOrders() {
  return ERP_DATA.orders.filter(order => state.platform === "all" || order.platform === state.platform);
}
function statusOf(order) {
  return state.dispatched[order.id] && order.status === "pending" ? "shipped" : order.status;
}
function revenue(platform, days = state.days) {
  return sum(ERP_DATA.trends[platform].slice(-days));
}
function purchaseSeries(platform) {
  const divisor = platform === "amazon" ? 133 : 118;
  return ERP_DATA.trends[platform].map((amount, index) => Math.round(amount / divisor + (index % 4) - 1));
}
function selectedPlatforms() {
  return state.platform === "all" ? platforms : [state.platform];
}
function labelValue(value) {
  return number.format(value);
}
function statusPill(status, label = orderStatuses[status]) {
  return `<span class="status ${status}"><i></i>${label}</span>`;
}
function control(label, glyph, data, main = false) {
  return `<button type="button" class="control${main ? " primary" : ""}" ${data}>${icon(glyph, 16)}<span>${label}</span></button>`;
}
function selectControl(id, accessibleLabel, entries, selected, glyph = "") {
  return `<label class="select-wrap${glyph ? " with-icon" : ""}">
    ${glyph ? `<span class="select-icon">${icon(glyph, 15)}</span>` : ""}
    <select id="${id}" aria-label="${accessibleLabel}">${entries.map(([value, label]) => `<option value="${value}"${String(value) === String(selected) ? " selected" : ""}>${label}</option>`).join("")}</select>
    <span class="select-caret">${icon("chevronDown", 15)}</span>
  </label>`;
}
function searchInput(id, placeholder) {
  return `<label class="field-search">${icon("search", 16)}<input id="${id}" type="search" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off"></label>`;
}
function picture(product, size = "", extra = "") {
  return `<span class="thumb ${size} ${extra}" style="background:${product.color}">${icon(productIcons[product.id - 1], size === "large" ? 45 : 17)}<img src="${product.image}" alt="" draggable="false" decoding="async"></span>`;
}
function empty(iconName, heading, message) {
  return `<div class="empty">${icon(iconName, 27)}<strong>${heading}</strong><span>${message}</span></div>`;
}
function cardHead(title, subtitle, action = "") {
  return `<header class="card-head"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ""}</div>${action}</header>`;
}
function pageHead(title, description, actions = "") {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${description}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ""}</div>`;
}
function platformSelect() {
  return selectControl("platformFilter", "筛选平台", Object.entries(names), state.platform, "globe");
}
function nav() {
  $("#breadcrumb").textContent = sections[state.view][0];
  $("#navPrimary").innerHTML = Object.entries(sections).map(([key, [label, glyph]]) => {
    const active = state.view === key;
    return `<button class="nav-link${active ? " on" : ""}" data-view="${key}" ${active ? 'aria-current="page"' : ""}><span>${icon(glyph, 18)}</span><span>${label}</span></button>`;
  }).join("");
  $("#navPlatforms").innerHTML = platforms.map(platform => {
    const active = state.platform === platform;
    return `<button class="nav-link platform-nav${active ? " on" : ""}" data-platform="${platform}" data-from="sidebar" aria-pressed="${active}"><span>${platformIcon(platform, 24)}</span><span>${names[platform]}</span><span class="nav-tail">${icon("chevronRight", 13)}</span></button>`;
  }).join("");
}
function comparison(current, previous) {
  if (!previous || state.days === 30) return `<span>${shortDate(state.days - 1)} – ${shortDate(0)}</span>`;
  const change = (current - previous) * 100 / previous;
  const negative = change < 0;
  return `<span class="delta${negative ? " negative" : ""}">${icon(negative ? "trendDown" : "trend", 13)}${negative ? "−" : "+"}${Math.abs(change).toFixed(1)}%</span><span>较上一周期</span>`;
}
function kpi(label, value, glyph, tone, footer, action) {
  return `<button class="kpi" ${action}>
    <span class="kpi-top"><span class="kpi-icon tone-${tone}">${icon(glyph, 17)}</span>${label}</span>
    <span class="kpi-value" style="display:block">${value}</span>
    <span class="kpi-bottom">${footer}</span>
  </button>`;
}
function dashboard() {
  const available = selectedPlatforms();
  const currentRevenue = sum(available.map(platform => revenue(platform)));
  const previousRevenue = sum(available.map(platform => sum(ERP_DATA.trends[platform].slice(-2 * state.days, -state.days))));
  const currentUnits = sum(available.map(platform => sum(purchaseSeries(platform).slice(-state.days))));
  const previousUnits = sum(available.map(platform => sum(purchaseSeries(platform).slice(-2 * state.days, -state.days))));
  const orders = scopedOrders();
  const pending = orders.filter(order => statusOf(order) === "pending");
  const low = ERP_DATA.products.filter(product => stockStatus(product) !== "ok");
  const art = `<div class="hero-art" aria-hidden="true"><span class="art-grid"></span><span class="orbit"></span><span class="orbit second"></span><span class="orbit third"></span><span class="orbit-point p1"></span><span class="orbit-point p2"></span><span class="orbit-point p3"></span><span class="hero-prism"></span><span class="hero-orb"></span><span class="hero-orb small"></span><span class="art-star star-a">✦</span><span class="art-star star-b">✧</span><span class="art-star star-c">✦</span></div>`;
  const date = selectControl("dateRange", "统计日期范围", [[7, "近 7 天"], [14, "近 14 天"], [30, "近 30 天"]], state.days, "calendar");
  const ref = syncing ? `<button type="button" class="control primary spinning" disabled>${icon("rotate", 16)}同步中</button>` : control("同步数据", "rotate", "data-sync", true);
  return `
    ${pageHead("运营总览", "2026 年 11 月 23 日，星期一", date + ref)}
    <section class="hero" aria-label="切换经营范围">${art}<div class="hero-content">
      <div class="hero-caption">${icon("globe", 15)}销售渠道 · ${storesInScope().length} 家店铺</div>
      <h2>${state.platform === "all" ? "Amazon 与 Ozon 经营看板" : `${names[state.platform]} 经营看板`}</h2>
      <div class="hero-tabs">${Object.entries(names).map(([platform, label]) => `<button type="button" class="hero-tab${state.platform === platform ? " selected" : ""}" data-platform="${platform}" aria-pressed="${state.platform === platform}">${platform === "all" ? icon("layers", 15) : platformIcon(platform, 17)}${label}</button>`).join("")}</div>
    </div></section>
    <section class="kpi-grid" aria-label="经营数据">
      ${kpi("销售额", money(currentRevenue), "wallet", "violet", comparison(currentRevenue, previousRevenue), 'data-view="overview" data-sales-kpi')}
      ${kpi("订单量", labelValue(currentUnits), "cart", "blue", comparison(currentUnits, previousUnits), 'data-view="orders"')}
      ${kpi("待发货", labelValue(pending.length), "clock", "amber", `<span class="delta neutral">${pending.length ? "待处理" : "已清空"}</span><span>演示订单</span>`, 'data-view="orders" data-set-status="pending"')}
      ${kpi("库存预警", labelValue(low.length), "boxes", "green", `<span class="delta${low.length ? " neutral" : ""}">${low.length ? "需补货" : "库存正常"}</span><span>低于 15 件</span>`, 'data-view="inventory" data-low="true"')}
    </section>
    <div class="dashboard-grid">
      <section class="card trend-card" id="trendCard">
        ${cardHead(state.metric === "sales" ? "销售趋势" : "订单趋势", `统计区间 · ${shortDate(state.days - 1)} – ${shortDate(0)} · ${state.metric === "sales" ? "人民币 CNY" : "笔"}`, `<div class="segment" aria-label="趋势指标">
          <button type="button" data-metric="sales" class="${state.metric === "sales" ? "on" : ""}" aria-pressed="${state.metric === "sales"}">销售额</button>
          <button type="button" data-metric="orders" class="${state.metric === "orders" ? "on" : ""}" aria-pressed="${state.metric === "orders"}">订单量</button>
        </div>`)}
        <div class="chart-legend" aria-label="显示渠道">${available.map(platform => `<button class="legend-button" data-series="${platform}" aria-pressed="${!state.hidden.includes(platform)}"><span class="legend-dot ${platform}"></span>${names[platform]}</button>`).join("")}</div>
        <div class="chart-canvas" id="chartCanvas"></div>
      </section>
      ${channelCard()}
    </div>
    <div class="dashboard-grid lower">
      <section class="card table-card">
        ${cardHead("最近订单", "保留各站点的原币金额", '<button class="text-button" data-view="orders">查看全部</button>')}
        ${orderTable(orders.slice(0, 6), true)}
      </section>
      ${inventoryPreview()}
    </div>
  `;
}
function channelCard() {
  const amounts = Object.fromEntries(platforms.map(platform => [platform, revenue(platform)]));
  const total = sum(Object.values(amounts));
  return `<section class="card channel-card">
    ${cardHead("渠道表现", "各平台销售额与占比")}
    <div class="channel-content">${platforms.map(platform => {
      const share = Math.round(100 * amounts[platform] / total);
      const count = ERP_DATA.stores.filter(store => store.platform === platform).length;
      return `<button type="button" data-platform="${platform}" class="channel-item ${platform}" aria-pressed="${state.platform === platform}">
        <span class="channel-top">${platformIcon(platform, 26)}<span class="channel-name">${names[platform]}</span><strong class="channel-number">${money(amounts[platform])}</strong></span>
        <span class="channel-bot"><span>${count} 家店铺</span><strong>${share}%</strong></span>
        <span class="progress"><span style="width:${share}%"></span></span>
      </button>`;
    }).join("")}</div>
    <div class="channel-foot"><span><i></i>上次同步 ${state.sync}</span><button class="text-button" data-view="stores">店铺详情</button></div>
  </section>`;
}
function orderTable(orders, preview = false) {
  if (!orders.length) return empty("inbox", "没有匹配的订单", "试试调整搜索词或筛选条件。");
  return `<div class="table-shell"><table class="data-table${preview ? " order-preview" : " full-orders"}">
    <thead><tr><th scope="col">订单编号</th><th scope="col">商品</th><th scope="col">平台</th><th scope="col">实付金额</th><th scope="col">下单时间</th><th scope="col">状态</th><th scope="col"><span class="sr-only">操作</span></th></tr></thead>
    <tbody>${orders.map(order => {
      const product = productsById.get(order.product);
      return `<tr>
        <td><button class="order-id cell-button" data-order="${order.id}">${order.id}</button><small class="cell-sub order-meta" ${preview ? 'style="display:none"' : ""}>${order.store}</small></td>
        <td><span class="product-inline">${picture(product)}<span><strong>${product.name}</strong><small class="cell-sub">${product.sku}</small></span></span></td>
        <td><span class="platform-inline">${platformIcon(order.platform, 19)}<span>${names[order.platform]}</span></span></td>
        <td><strong class="money-cell">${money(order.amount, order.currency)}</strong>${preview ? "" : `<small class="cell-sub">≈ ${money(order.cny, "CNY", 2)}</small>`}</td>
        <td><span class="money-cell">${order.time.slice(5,10).replace("-", "/")}</span><small class="cell-sub">${order.time.slice(11)}</small></td>
        <td>${statusPill(statusOf(order))}</td>
        <td><button class="icon-button row-detail" data-order="${order.id}" aria-label="查看订单 ${order.id}">${icon("chevronRight", 16)}</button></td>
      </tr>`;
    }).join("")}</tbody>
  </table></div>`;
}
function inventoryPreview() {
  const products = [...ERP_DATA.products].sort((a, b) => stockTotal(a) - stockTotal(b));
  const warnings = products.filter(product => stockStatus(product) !== "ok");
  return `<section class="card inventory-card">
    ${cardHead("库存监控", "优先展示库存较少的商品", '<button class="text-button" data-view="inventory">查看库存</button>')}
    ${warnings.length ? `<button class="low-stock" data-view="inventory" data-low="true">${icon("alert", 16)}<strong>${warnings.length} 个商品需要补货</strong><small>去查看</small></button>` : ""}
    <div class="inventory-list">${products.slice(0, 4).map(product => `<button class="stock-item" data-product="${product.id}">${picture(product)}
      <span class="stock-info"><strong>${product.name}</strong><small>${product.sku}</small></span>
      <span class="stock-count${stockStatus(product) !== "ok" ? " warn" : ""}">${labelValue(stockTotal(product))} 件</span>
    </button>`).join("")}</div>
  </section>`;
}
function filteredOrders() {
  const query = state.query.trim().toLowerCase();
  const orders = scopedOrders().filter(order => {
    if (state.status !== "all" && statusOf(order) !== state.status) return false;
    if (state.store !== "all" && ERP_DATA.stores.find(store => store.id === state.store)?.name !== order.store) return false;
    const product = productsById.get(order.product);
    return !query || [order.id, order.store, product.name, product.sku, order.city].some(value => value.toLowerCase().includes(query));
  });
  return state.orderSort === "oldest" ? orders.reverse() : orders;
}
function ordersBody() {
  const orders = filteredOrders();
  const pages = Math.max(1, Math.ceil(orders.length / pageSize));
  state.orderPage = Math.min(state.orderPage, pages);
  const start = (state.orderPage - 1) * pageSize;
  return `${orderTable(orders.slice(start, start + pageSize))}
    <footer class="pagination"><span>共 ${orders.length} 条订单${orders.length ? ` · 显示 ${start + 1}–${Math.min(start + pageSize, orders.length)}` : ""}</span>
      <div class="pager" aria-label="订单分页">
        <button type="button" data-page="${state.orderPage - 1}" aria-label="上一页" ${state.orderPage === 1 ? "disabled" : ""}>${icon("chevronLeft", 16)}</button>
        ${Array.from({ length: pages }, (_, index) => index + 1).map(page => `<button type="button" data-page="${page}" ${page === state.orderPage ? 'aria-current="page"' : ""}>${page}</button>`).join("")}
        <button type="button" data-page="${state.orderPage + 1}" aria-label="下一页" ${state.orderPage === pages ? "disabled" : ""}>${icon("chevronRight", 16)}</button>
      </div>
    </footer>`;
}
function ordersPage() {
  const eligible = scopedOrders();
  const storeList = [["all", "全部店铺"], ...storesInScope().map(store => [store.id, store.name])];
  return `
    ${pageHead("订单管理", "查找 Amazon 和 Ozon 的订单，查看履约与原币金额。", control("导出订单", "download", "data-export", true))}
    <section class="card table-card">
      <div class="filter-area">
        <div class="status-tabs" aria-label="筛选订单状态">${Object.entries(orderStatuses).map(([status, label]) => `<button class="filter-tab" data-status="${status}" aria-pressed="${status === state.status}">${label}<span class="tab-count">${status === "all" ? eligible.length : eligible.filter(order => statusOf(order) === status).length}</span></button>`).join("")}</div>
        <div class="filter-row">
          ${searchInput("orderSearch", "订单号、SKU、商品或城市")}
          ${platformSelect()}
          ${selectControl("storeFilter", "筛选店铺", storeList, state.store)}
          ${selectControl("orderSort", "排序方式", [["newest", "最新下单"], ["oldest", "最早下单"]], state.orderSort)}
        </div>
      </div>
      <div id="orderResults">${ordersBody()}</div>
    </section>`;
}
function productsPage() {
  return `
    ${pageHead("商品管理", "查看两平台共用的 SKU 和可售库存。", platformSelect())}
    <div class="collection">${ERP_DATA.products.map(product => `<article class="card product-card">
      ${picture(product, "large", "product-picture")}
      <div class="product-details"><h2>${product.name}</h2><small>${product.sku}</small>
        <div class="stock-bar">${selectedPlatforms().map(platform => `<span class="platform-inline">${platformIcon(platform, 17)}<span>${stockOf(product, platform)} 件</span></span>`).join("")}</div>
        <div class="product-summary"><strong>${money(product.price)}</strong><button type="button" class="text-button" data-product="${product.id}">商品详情</button></div>
      </div>
    </article>`).join("")}</div>`;
}
function inventoryPage() {
  const products = [...ERP_DATA.products].sort((a, b) => stockTotal(a) - stockTotal(b)).filter(product => !state.lowOnly || stockStatus(product) !== "ok");
  const visible = selectedPlatforms();
  return `
    ${pageHead("库存管理", "低于 15 件的渠道库存会触发补货提示。", platformSelect())}
    <section class="card table-card">
      <div class="filter-area"><div class="filter-row"><div class="segment" aria-label="库存范围"><button type="button" data-stock-filter="all" class="${!state.lowOnly ? "on" : ""}" aria-pressed="${!state.lowOnly}">全部库存</button><button type="button" data-stock-filter="low" class="${state.lowOnly ? "on" : ""}" aria-pressed="${state.lowOnly}">仅看预警</button></div></div></div>
      ${products.length ? `<div class="table-shell"><table class="data-table">
        <thead><tr><th scope="col">商品 / SKU</th>${visible.map(platform => `<th scope="col">${names[platform]} 库存</th>`).join("")}<th scope="col">可售合计</th><th scope="col">状态</th><th scope="col"><span class="sr-only">操作</span></th></tr></thead>
        <tbody>${products.map(product => {
          const status = stockStatus(product);
          return `<tr><td><span class="product-inline">${picture(product)}<span><strong>${product.name}</strong><small class="cell-sub">${product.sku}</small></span></span></td>
          ${visible.map(platform => `<td><strong class="stock-count${stockOf(product, platform) < 15 ? " warn" : ""}">${stockOf(product, platform)} 件</strong></td>`).join("")}
          <td class="money-cell">${stockTotal(product)} 件</td><td>${statusPill(status, { ok: "库存正常", low: "库存偏低", out: "缺货" }[status])}</td><td><button class="text-button" data-product="${product.id}">查看库存</button></td></tr>`;
        }).join("")}</tbody>
      </table></div>` : empty("checkCircle", "库存充足", "当前渠道没有需要补货的商品。")}
    </section>`;
}
function storesPage() {
  return `
    ${pageHead("店铺管理", "查看店铺站点、结算币种和履约方式。", platformSelect())}
    <div class="collection">${storesInScope().map(store => {
      const orders = ERP_DATA.orders.filter(order => order.store === store.name);
      const pending = orders.filter(order => statusOf(order) === "pending").length;
      return `<article class="card store-card">
        <header class="store-top">${platformIcon(store.platform, 43)}<div><h2>${store.name}</h2><small>${store.region} · ${store.currency} · ${store.model}</small></div></header>
        <div class="store-metrics"><span>演示订单<strong>${orders.length} 笔</strong></span><span>待发货<strong>${pending} 笔</strong></span><span>状态${statusPill("ok", "演示启用")}</span></div>
        <button class="text-button" data-store-orders="${store.id}">查看该店订单</button>
      </article>`;
    }).join("")}</div>`;
}
const pages = { overview: dashboard, orders: ordersPage, products: productsPage, inventory: inventoryPage, stores: storesPage };
function plot() {
  const count = state.days;
  const series = platform => state.metric === "sales" ? ERP_DATA.trends[platform] : purchaseSeries(platform);
  const labels = Array.from({ length: count }, (_, index) => shortDate(count - index - 1));
  drawSalesChart({
    amazon: series("amazon").slice(-count), ozon: series("ozon").slice(-count),
    labels, recent: String(count), metric: state.metric,
    hidden: platforms.filter(platform => state.hidden.includes(platform) || !selectedPlatforms().includes(platform)),
  });
}
function render(animate = false) {
  nav();
  app.innerHTML = `<div class="${animate ? "page-enter" : ""}">${pages[state.view]()}</div>`;
  if (state.view === "overview") plot();
  if (state.view === "orders") $("#orderSearch").value = state.query;
}

function setView(view, options = {}) {
  state.view = view;
  state.status = options.status || "all";
  state.store = options.store || "all";
  state.query = "";
  state.orderPage = 1;
  state.lowOnly = !!options.lowOnly;
  render(true);
  if (options.focus) app.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "instant" });
  toggleMobile(false);
}
function setPlatform(platform, fromSidebar = false) {
  if (platform === state.platform && fromSidebar) platform = "all";
  state.platform = platform;
  state.hidden = [];
  state.store = "all";
  state.orderPage = 1;
  if (fromSidebar) {
    setView("overview", { focus: true });
    return;
  }
  render();
}
function toggleMobile(open) {
  $("#sidebar").classList.toggle("open", open);
  $("#mobileShade").hidden = !open;
  $("#mobileToggle").setAttribute("aria-expanded", String(open));
}
function toast(message) {
  $("#toastMessage").textContent = message;
  const element = $("#toast");
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 3250);
}
function openOverlay(kind, id = null) {
  if (!state.activeDialog) previousFocus = document.activeElement;
  closePopover();
  state.activeDialog = kind;
  state.dialogID = id;
  overlay.hidden = false;
  drawer.hidden = kind === "search" || kind === "guide";
  modal.hidden = !drawer.hidden;
  $(".shell").inert = true;
  $("#sidebar").inert = true;
  document.body.style.overflow = "hidden";
}
function closeOverlay(restoreFocus = true) {
  if (!state.activeDialog) return;
  overlay.hidden = drawer.hidden = modal.hidden = true;
  state.activeDialog = "";
  state.dialogID = null;
  $(".shell").inert = false;
  $("#sidebar").inert = false;
  document.body.style.overflow = "";
  if (restoreFocus) {
    const target = previousFocus?.isConnected ? previousFocus : app;
    target.focus({ preventScroll: true });
  }
  previousFocus = null;
}
function dialogHeader(title, subtitle) {
  return `<header class="drawer-head"><div><h2 id="drawerTitle">${title}</h2><p>${subtitle}</p></div><button class="icon-button" data-close-dialog aria-label="关闭详情">${icon("x", 20)}</button></header>`;
}
function details(rows) {
  return `<dl class="detail-list">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>`;
}
function showOrder(id, focus = true) {
  const order = ERP_DATA.orders.find(item => item.id === id);
  if (!order) return;
  const product = productsById.get(order.product);
  const status = statusOf(order);
  openOverlay("order", id);
  drawer.innerHTML = `
    ${dialogHeader("订单详情", order.store)}
    <div class="drawer-main">
      <section class="drawer-section">
        <h3>订单信息</h3>
        ${details([
          ["订单编号", `${order.id}<button class="icon-button copy-button" data-copy="${order.id}" aria-label="复制订单编号">${icon("copy", 15)}</button>`],
          ["当前状态", statusPill(status)],
          ["下单时间", order.time],
          ["配送城市", order.city],
          ["履约方式", order.shipping],
        ])}
      </section>
      <section class="drawer-section">
        <h3>商品与金额</h3>
        <div class="product-inline">${picture(product, "big")}<span><h3>${product.name}</h3><small class="cell-sub">${product.sku} · ${order.quantity} 件</small></span></div>
        ${details([["买家实付", money(order.amount, order.currency)], ["折合人民币", money(order.cny, "CNY", 2)]])}
      </section>
      <section class="drawer-section"><h3>履约进度</h3><span class="delivery-status">${icon(status === "pending" ? "clock" : status === "shipped" ? "truck" : status === "refund" ? "rotate" : "checkCircle", 17)}${{pending:"等待发货", shipped:"商品已交付承运商", complete:"订单已完成", refund:"退款已处理"}[status]}</span></section>
    </div>
    <footer class="drawer-foot">${status === "pending" ? `<small>仅更新演示订单</small>${control("模拟发货", "truck", `data-dispatch="${id}"`, true)}` : control("关闭详情", "x", "data-close-dialog")}</footer>`;
  if (focus) $("[data-close-dialog]", drawer).focus();
}
function showProduct(id, focus = true) {
  const product = productsById.get(Number(id));
  if (!product) return;
  const status = stockStatus(product);
  openOverlay("product", product.id);
  drawer.innerHTML = `
    ${dialogHeader(state.view === "inventory" ? "库存详情" : "商品详情", product.sku)}
    <div class="drawer-main">
      <section class="drawer-section"><div class="product-inline">${picture(product, "big")}<span><h3>${product.name}</h3><small class="cell-sub">参考售价 ${money(product.price)}</small></span>${statusPill(status, {ok:"库存正常", low:"库存偏低", out:"缺货"}[status])}</div></section>
      <section class="drawer-section"><h3>各平台可售库存</h3>${details(platforms.map(platform => [
        `<span class="platform-inline">${platformIcon(platform, 22)}<span>${names[platform]}</span></span>`,
        `<span class="stock-count${stockOf(product, platform) < 15 ? " warn" : ""}">${stockOf(product, platform)} 件</span>`,
      ]))}
      </section>
      <section class="drawer-section"><h3>模拟补货</h3><div class="row-actions">${platforms.map(platform => control(`${names[platform]} +20 件`, "plus", `data-restock="${platform}" data-product-id="${id}"`)).join("")}</div></section>
    </div>
    <footer class="drawer-foot"><small>补货记录保存在当前浏览器</small>${control("完成", "check", "data-close-dialog", true)}</footer>`;
  if (focus) $("[data-close-dialog]", drawer).focus();
}
function openGuide() {
  openOverlay("guide");
  modal.innerHTML = `<header class="modal-header"><h2>使用指南</h2><button class="icon-button" aria-label="关闭指南" data-close-dialog>${icon("x", 19)}</button></header>
  <ul class="guide-list">
    <li>在运营总览切换 Amazon 或 Ozon，点击趋势图查看每日数据。</li>
    <li>按 Ctrl K 或 ⌘ K 搜索订单、商品名称或 SKU。</li>
    <li>打开待发货订单可以模拟发货，打开库存详情可以模拟补货。</li>
    <li>订单列表支持按平台、店铺和状态筛选，并导出当前结果为 CSV。</li>
    <li>页面使用模拟数据。发货和补货只保存在当前浏览器。</li>
  </ul>`;
  $("[data-close-dialog]", modal).focus();
}
function searchMatches(query) {
  const term = query.trim().toLowerCase();
  const matchesProduct = product => [product.name, product.sku].some(value => value.toLowerCase().includes(term));
  const matchesOrder = order => [order.id, order.store, order.city].some(value => value.toLowerCase().includes(term));
  const products = term ? ERP_DATA.products.filter(matchesProduct).slice(0, 4) : [];
  const orders = term ? ERP_DATA.orders.filter(order => matchesOrder(order) || matchesProduct(productsById.get(order.product))).slice(0, 5) : ERP_DATA.orders.slice(0, 3);
  return `${products.length ? `<div class="results-header">商品</div>${products.map(product =>
    `<button class="search-result" data-product="${product.id}">${picture(product)}<span><strong>${product.name}</strong><small>${product.sku}</small></span>${icon("chevronRight",16)}</button>`).join("")}` : ""}
    ${orders.length ? `<div class="results-header">${term ? "订单" : "最近订单"}</div>${orders.map(order =>
      `<button class="search-result" data-order="${order.id}">${platformIcon(order.platform, 25)}<span><strong>${order.id}</strong><small>${order.store} · ${productsById.get(order.product).name}</small></span>${icon("chevronRight",16)}</button>`).join("")}` : ""}
    ${!products.length && !orders.length ? empty("search", "没有匹配的结果", "试试订单号、商品名称或 SKU。") : ""}`;
}
function openSearch() {
  if (state.activeDialog === "search") { $("#globalQuery").focus(); return; }
  openOverlay("search");
  modal.innerHTML = `<header class="modal-header"><h2>搜索工作台</h2><button class="icon-button" aria-label="关闭搜索" data-close-dialog>${icon("x", 19)}</button></header>
    ${searchInput("globalQuery", "搜索订单、商品、SKU")}
    <div id="globalResults">${searchMatches("")}</div>`;
  $("#globalQuery").focus();
}
function closePopover() {
  state.popover = "";
  topPopover.hidden = true;
  $("#notificationButton").setAttribute("aria-expanded", "false");
  $("#profileButton").setAttribute("aria-expanded", "false");
}
function openPopover(kind) {
  if (state.popover === kind) { closePopover(); return; }
  closePopover();
  state.popover = kind;
  topPopover.hidden = false;
  if (kind === "notifications") {
    $("#notificationButton").setAttribute("aria-expanded", "true");
    $("#notifyDot").hidden = !state.unread;
    const low = ERP_DATA.products.filter(product => platforms.some(platform => stockOf(product, platform) < 15)).length;
    const awaiting = ERP_DATA.orders.filter(order => statusOf(order) === "pending").length;
    topPopover.innerHTML = `<div class="menu-title"><strong>通知</strong>${state.unread ? '<button class="text-button" data-read>标记已读</button>' : ""}</div>
      <button class="menu-item" data-view="inventory" data-low="true">${icon("alert", 18)}<span><strong>库存预警</strong><small>${low ? `${low} 个商品需要补货` : "当前库存充足"}</small></span></button>
      <button class="menu-item" data-view="orders" data-set-status="pending">${icon("clock", 18)}<span><strong>待发货订单</strong><small>${awaiting} 笔演示订单待处理</small></span></button>`;
  } else {
    $("#profileButton").setAttribute("aria-expanded", "true");
    topPopover.innerHTML = `<div class="menu-title"><strong>Honala 演示工作区</strong></div>
      <button class="menu-item" data-guide>${icon("help",18)}<span><strong>使用指南</strong><small>查看支持的模拟操作</small></span></button>
      <button class="menu-item" data-reset>${icon("rotate",18)}<span><strong>重置演示</strong><small>恢复初始订单状态和库存</small></span></button>`;
  }
}
function exportOrders() {
  const orders = filteredOrders();
  if (!orders.length) { toast("当前筛选结果没有订单"); return; }
  const lines = [["订单编号", "平台", "店铺", "商品", "SKU", "数量", "原币金额", "币种", "折合人民币", "订单状态", "下单时间", "履约方式"]];
  orders.forEach(order => {
    const product = productsById.get(order.product);
    lines.push([order.id, names[order.platform], order.store, product.name, product.sku, order.quantity, order.amount, order.currency, order.cny, orderStatuses[statusOf(order)], order.time, order.shipping]);
  });
  const csv = lines.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "Honala-ERP-订单.csv";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
  toast(`已导出 ${orders.length} 笔订单`);
}
function syncDemo() {
  if (syncing) return;
  syncing = true;
  render();
  setTimeout(() => {
    syncing = false;
    state.sync = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    if (state.view === "overview") render();
    toast("模拟同步完成 · Amazon 与 Ozon");
  }, 620);
}
function toggleSeries(platform) {
  const hide = !state.hidden.includes(platform);
  state.hidden = hide ? [...state.hidden, platform] : state.hidden.filter(item => item !== platform);
  $(`[data-series="${platform}"]`).setAttribute("aria-pressed", String(!hide));
  plot();
}
function focusReplacement(attribute, value) {
  const target = $(`#workspace [${attribute}="${value}"]`);
  if (target) target.focus({ preventScroll: true });
}

document.querySelectorAll("[data-icon]").forEach(element => {
  element.innerHTML = icon(element.dataset.icon, element.classList.contains("crumb-divider") ? 13 : 17);
});
$("#brandMark").innerHTML = brandLogo();
$("#searchShortcut").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
$("#searchButton").setAttribute("aria-label", "搜索订单、商品");
$("#searchButton").addEventListener("click", openSearch);
$("#helpButton").addEventListener("click", () => { toggleMobile(false); openGuide(); });
$("#notificationButton").addEventListener("click", () => openPopover("notifications"));
$("#profileButton").addEventListener("click", () => openPopover("profile"));
$("#mobileToggle").addEventListener("click", () => toggleMobile(!$("#sidebar").classList.contains("open")));
$("#mobileShade").addEventListener("click", () => toggleMobile(false));
$("#toastClose").addEventListener("click", () => { $("#toast").hidden = true; });
overlay.addEventListener("click", () => closeOverlay());

document.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement) event.target.hidden = true;
}, true);
document.addEventListener("click", async event => {
  if (!event.target.closest(".topbar") && !topPopover.hidden) closePopover();
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  const data = button.dataset;
  if ("closeDialog" in data) { closeOverlay(); return; }
  if ("salesKpi" in data) {
    if (state.metric !== "sales") { state.metric = "sales"; render(); }
    $("#trendCard").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest" });
    $('[data-metric="sales"]').focus({ preventScroll: true });
  } else if (data.view) {
    if (button.classList.contains("wordmark")) { state.platform = "all"; state.hidden = []; }
    closePopover();
    setView(data.view, { status: data.setStatus, lowOnly: data.low === "true", focus: true });
  } else if (data.platform) {
    setPlatform(data.platform, data.from === "sidebar");
    if (data.from !== "sidebar") focusReplacement("data-platform", data.platform);
  } else if ("sync" in data) {
    syncDemo();
  } else if (data.metric) {
    state.metric = data.metric;
    render();
    focusReplacement("data-metric", data.metric);
  } else if (data.series) {
    toggleSeries(data.series);
  } else if (data.order) {
    showOrder(data.order);
  } else if (data.product) {
    showProduct(data.product);
  } else if (data.status) {
    state.status = data.status;
    state.orderPage = 1;
    render();
    focusReplacement("data-status", data.status);
  } else if (data.page) {
    state.orderPage = Math.max(1, Number(data.page));
    $("#orderResults").innerHTML = ordersBody();
    focusReplacement("data-page", state.orderPage);
  } else if (data.stockFilter) {
    state.lowOnly = data.stockFilter === "low";
    render();
    focusReplacement("data-stock-filter", data.stockFilter);
  } else if (data.storeOrders) {
    const store = ERP_DATA.stores.find(item => item.id === data.storeOrders);
    state.platform = store.platform;
    setView("orders", { store: store.id, focus: true });
  } else if ("export" in data) {
    exportOrders();
  } else if (data.copy) {
    try { await navigator.clipboard.writeText(data.copy); toast("已复制订单编号"); }
    catch { toast("复制不可用，可在详情中选中订单编号"); }
  } else if (data.dispatch) {
    state.dispatched[data.dispatch] = true;
    persist();
    render();
    showOrder(data.dispatch);
    toast("模拟发货完成，订单已更新");
  } else if (data.restock) {
    const key = `${data.productId}-${data.restock}`;
    state.stock[key] = (Number(state.stock[key]) || 0) + 20;
    persist();
    render();
    showProduct(data.productId, false);
    $(`[data-restock="${data.restock}"]`, drawer)?.focus();
    toast(`${names[data.restock]} 可售库存已增加 20 件`);
  } else if ("read" in data) {
    state.unread = false;
    closePopover();
    openPopover("notifications");
    $("#notificationButton").focus();
  } else if ("guide" in data) {
    openGuide();
  } else if ("reset" in data) {
    state.dispatched = {};
    state.stock = {};
    state.unread = true;
    $("#notifyDot").hidden = false;
    persist();
    closePopover();
    render();
    $("#profileButton").focus();
    toast("已恢复初始演示数据");
  }
});
document.addEventListener("input", event => {
  if (event.target.id === "orderSearch") {
    state.query = event.target.value;
    state.orderPage = 1;
    $("#orderResults").innerHTML = ordersBody();
  } else if (event.target.id === "globalQuery") {
    $("#globalResults").innerHTML = searchMatches(event.target.value);
  }
});
document.addEventListener("change", event => {
  const { id, value } = event.target;
  if (!["dateRange", "platformFilter", "storeFilter", "orderSort"].includes(id)) return;
  if (id === "dateRange") {
    state.days = Number(value);
    render();
  } else if (id === "platformFilter") {
    setPlatform(value);
  } else {
    if (id === "storeFilter") state.store = value;
    if (id === "orderSort") state.orderSort = value;
    state.orderPage = 1;
    $("#orderResults").innerHTML = ordersBody();
  }
  $(`#${id}`)?.focus({ preventScroll: true });
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearch();
    return;
  }
  if (event.key === "Escape") {
    if (state.activeDialog) closeOverlay();
    else if (state.popover) closePopover();
    else toggleMobile(false);
    return;
  }
  if (event.key === "Tab" && state.activeDialog) {
    const scope = drawer.hidden ? modal : drawer;
    const focusable = [...scope.querySelectorAll("button:not([disabled]), input, [tabindex='0']")];
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  if (event.target.id === "globalQuery" && event.key === "Enter") {
    $("#globalResults button")?.click();
  }
});

render();
