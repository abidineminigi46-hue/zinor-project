import { state, esc, $, $$, api, act, toast, modal, dzd, fmtDate, orderBadge, shipBadge, retBadge, sourceBadge, carrierName, wilayaName, wilayaOptions, options, isAdmin, icon, activeShop, setActiveShop, skeleton, emptyState, errorState, initials, shopHue } from './core.js';
import { shopsPage, customersPage, assignSelect } from './pages-shops.js';
import { inboxPage, shippingPage, simulatorPage } from './pages-ops.js';
import { productsPage, ratesPage, integrationsPage, settingsPage, usersPage, auditPage } from './pages-admin.js';
import { callsSettingsPage, callSimPage, orderCallsCard } from './pages-calls.js';

const NAV = [
  ['الرئيسية', '#/', 'home'], ['الطلبات', '#/orders', 'orders'], ['العملاء', '#/customers', 'people'], ['صندوق واتساب', '#/inbox', 'chat', 'human'], ['الشحن والروتور', '#/shipping', 'truck', 'dispatch'], ['واتساب والمكالمات', '#/calls', 'call', 'calls'],
  ['sec', 'الكتالوج'], ['المنتجات', '#/products', 'box'], ['أسعار التوصيل', '#/rates', 'map'],
  ['sec', 'الربط', true], ['المتاجر والربط', '#/stores', 'store', null, true], ['شركات التوصيل', '#/carriers', 'plug', null, true],
  ['sec', 'الإدارة'], ['المتاجر', '#/shops', 'shops', 'unrouted', true], ['الإعدادات', '#/settings', 'gear', null, true], ['المستخدمين', '#/users', 'users', null, true], ['سجلّ الإجراءات', '#/audit', 'log', null, true],
  ['sec', 'التجربة'], ['محاكي واتساب', '#/simulator', 'phone'], ['محاكي المكالمات', '#/call-sim', 'call'],
];
const ROUTES = [
  [/^#\/?$/, homePage], [/^#\/orders$/, ordersPage], [/^#\/orders\/(\d+)$/, orderPage], [/^#\/inbox(?:\/(\d+))?$/, inboxPage],
  [/^#\/shipping$/, shippingPage], [/^#\/products$/, productsPage], [/^#\/rates$/, ratesPage], [/^#\/stores$/, () => integrationsPage('store')],
  [/^#\/carriers$/, () => integrationsPage('carrier')], [/^#\/settings$/, settingsPage], [/^#\/users$/, usersPage], [/^#\/audit$/, auditPage], [/^#\/simulator$/, simulatorPage], [/^#\/calls$/, callsSettingsPage], [/^#\/call-sim$/, callSimPage], [/^#\/shops$/, shopsPage], [/^#\/customers$/, customersPage],
];
let attention = {};
export let cleanup = null;
export const setCleanup = (fn) => { cleanup = fn; };

async function boot() {
  try { state.user = (await api('GET', '/api/me')).user; } catch { state.user = null; }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-retry]')) route();
    if (e.target.closest('[data-skip]')) $('#main')?.focus();
    if (!e.target.closest('.shopsw')) $('.shopsw')?.classList.remove('open');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('.shopsw')?.classList.remove('open'); closeSide(); } });
  route();
}

export async function loadMeta() {
  state.meta = await api('GET', '/api/meta');
  // المتجر المحفوظ ما بقاش موجود → نرجعو للافتراضي
  const saved = activeShop();
  if (saved && saved !== 'unassigned' && !state.meta.shops.some((s) => String(s.id) === saved)) { setActiveShop(''); state.meta = await api('GET', '/api/meta'); }
}
const curKey = () => (state.meta.currentShop == null ? 'unassigned' : String(state.meta.currentShop));
const currentShop = () => state.meta.shops.find((s) => String(s.id) === curKey());
// مبدّل المتاجر: بطاقة في القائمة الجانبية + أزرار سريعة في الشريط العلوي
function shopSwitcherHtml() {
  const m = state.meta, cur = currentShop(), key = curKey();
  const name = cur ? cur.name : key === 'unassigned' ? 'غير منسوب' : 'ما كانش متجر';
  const opt = (id, nm, sub, h) => `<button type="button" class="shop-opt" data-shop="${id}" role="menuitemradio" aria-checked="${id === key}" aria-current="${id === key}">
      <span class="shop-av sm" style="--h:${h}">${esc(initials(nm))}</span><span class="t"><b>${esc(nm)}</b><span>${esc(sub)}</span></span>${id === key ? icon('check') : ''}</button>`;
  return `<div class="shopsw"><button type="button" class="shopsw-btn" aria-haspopup="menu" aria-label="بدّل المتجر — الحالي: ${esc(name)}">
      <span class="shop-av" style="--h:${cur ? shopHue(cur.id) : 40}">${esc(initials(name))}</span><span class="grow"><span class="lbl">المتجر الحالي</span><b>${esc(name)}</b></span>${icon('chevron')}</button>
    <div class="shopsw-menu" role="menu">${m.shops.map((s) => opt(String(s.id), s.name, s.niche || (s.active ? 'مفعّل' : 'موقّف'), shopHue(s.id))).join('')}
      ${isAdmin() ? `${opt('unassigned', 'غير منسوب', 'بيانات قبل تعدد المتاجر', 40)}<div class="sep"></div><a class="shop-opt" href="#/shops">${icon('plus')}<span class="t"><b>إدارة المتاجر</b></span></a>` : ''}</div></div>`;
}
function quickShopsHtml() {
  const key = curKey(), list = state.meta.shops.filter((s) => s.active || String(s.id) === key);
  if (!list.length) return '';
  const cur = currentShop();
  const mBtn = `<button type="button" class="m-shop" id="mshop" aria-haspopup="dialog" aria-label="بدّل المتجر — الحالي: ${esc(cur ? cur.name : 'غير منسوب')}"><span class="shop-av sm" style="--h:${cur ? shopHue(cur.id) : 40}">${esc(initials(cur ? cur.name : 'غير منسوب'))}</span><span class="nm">${esc(cur ? cur.name : 'غير منسوب')}</span>${icon('swap')}</button>`;
  return mBtn + `<span class="cap-l">المتجر:</span><div class="quick-shops" role="group" aria-label="تبديل سريع بين المتاجر">${list.map((s) => `<button type="button" data-shop="${s.id}" aria-pressed="${String(s.id) === key}"><span class="dot" style="--h:${shopHue(s.id)}"></span><span>${esc(s.name)}</span></button>`).join('')}${key === 'unassigned' ? '<button type="button" aria-pressed="true" data-shop="unassigned">غير منسوب</button>' : ''}</div>`;
}
async function switchShop(id) {
  if (id === curKey()) return;
  setActiveShop(id); state.meta = null; await loadMeta(); syncShopBanner();
  const sh = currentShop(); toast(sh ? `راك في متجر «${sh.name}»` : 'راك في البيانات غير المنسوبة');
  // صفحة تفاصيل طلب ولا محادثة تابعة للمتجر القديم → نرجعو للقائمة
  if (/^#\/(orders|inbox)\/\d+/.test(location.hash)) location.hash = location.hash.startsWith('#/orders') ? '#/orders' : '#/inbox'; else route();
}
export function syncShopBanner() {
  const m = state.meta;
  if ($('#shopsw-slot')) $('#shopsw-slot').innerHTML = shopSwitcherHtml();
  if ($('#quick-slot')) $('#quick-slot').innerHTML = quickShopsHtml();
  $('#shopbanner')?.remove();
  const msg = !m.shops.length ? `ما كانش متجر بعد. ${isAdmin() ? '<a href="#/shops">زيد أول متجر ←</a>' : 'المشرف لازم يزيد متجر.'}`
    : m.currentShop == null ? 'راك تشوف <b>البيانات غير المنسوبة</b> (قبل تعدد المتاجر) — للقراءة والنقل لمتجر من صفحة «المتاجر».' : '';
  if (msg) $('#main')?.insertAdjacentHTML('afterbegin', `<div id="shopbanner" class="alert warn" style="margin-bottom:16px">${msg}</div>`);
}
const openSide = () => { $('.side')?.classList.add('open'); $('.scrim')?.classList.add('on'); };
const closeSide = () => { $('.side')?.classList.remove('open'); $('.scrim')?.classList.remove('on'); };

async function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  if (!state.user) return loginPage();
  if (!state.meta) { try { await loadMeta(); } catch (e) { $('#app').innerHTML = `<div class="content">${errorState(e.message)}</div>`; return; } }
  if (!$('.shell')) layout();
  const h = location.hash || '#/';
  const isActive = (href) => href === h || (h.startsWith(href + '/') && href !== '#/');
  $$('.nav a, .bottom-nav a').forEach((a) => a.classList.toggle('active', isActive(a.getAttribute('href'))));
  $$('.nav a, .bottom-nav a').forEach((a) => a.classList.contains('active') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  closeSide();
  const main = $('#main');
  for (const [re, fn] of ROUTES) {
    const m = h.match(re);
    if (m) {
      main.innerHTML = skeleton();
      try { await fn(main, ...m.slice(1)); } catch (e) { main.innerHTML = errorState(e.message); }
      syncShopBanner(); window.scrollTo({ top: 0 }); return;
    }
  }
  main.innerHTML = emptyState('alert', 'الصفحة غير موجودة', 'الرابط هاذا ما يوصل لحتى صفحة.', '<a class="btn primary" href="#/">ارجع للرئيسية</a>');
}

const BOTTOM = [['الرئيسية', '#/', 'home'], ['الطلبات', '#/orders', 'orders'], ['واتساب', '#/inbox', 'chat', 'human'], ['المنتجات', '#/products', 'box']];
function layout() {
  const e = state.meta.engine, u = state.user;
  $('#app').innerHTML = `<div class="shell">
    <aside class="side" aria-label="القائمة الرئيسية"><a class="brand" href="#/"><div class="logo" aria-hidden="true">AB</div><div><div class="wordmark">AB ZINOR</div><small>متاجر · واتساب · توصيل</small></div></a>
      <div id="shopsw-slot"></div>
      <nav class="nav">${NAV.filter((n) => !(n[0] === 'sec' ? n[2] && !isAdmin() : n[4] && !isAdmin())).map((n) => n[0] === 'sec' ? `<div class="nav-sec">${n[1]}</div>` : `<a href="${n[1]}">${icon(n[2])}<span>${n[0]}</span>${n[3] ? `<span class="count" data-count="${n[3]}" hidden></span>` : ''}</a>`).join('')}</nav>
      <div class="foot"><div class="user-card"><span class="avatar">${esc(initials(u.name))}</span><span class="who"><b>${esc(u.name)}</b><span>${u.role === 'admin' ? 'مشرف' : 'موظف'}</span></span>
        <button class="logout" id="logout" title="خروج" aria-label="خروج">${icon('logout')}</button></div></div></aside>
    <div class="scrim"></div>
    <div class="main"><header class="top"><button class="btn ghost icon-btn menu" id="menu" aria-label="افتح القائمة">${icon('menu')}</button>
      <a class="m-brand" href="#/" aria-label="AB ZINOR"><span class="logo">AB</span><span class="wordmark" style="font-size:15px;color:var(--ink)">AB ZINOR</span></a>
      <div class="top-shop" id="quick-slot"></div>
      <div class="grow"></div>
      <form class="top-search" id="tsearch" role="search">${icon('search')}<input id="tq" type="search" placeholder="ابحث عن طلب: هاتف، ZN1001، تتبع" aria-label="ابحث عن طلب"></form>
      <div class="status-pills">
      ${state.meta.reviewMode ? '<span class="badge b-red" title="ZINOR_REVIEW_MODE=1">وضع المراجعة</span>' : ''}
      <span class="badge ${e.whatsapp === 'live' ? 'b-green' : 'b-violet'}" title="WhatsApp Cloud API">واتساب: ${e.whatsapp === 'live' ? 'مربوط' : 'محاكاة'}</span>
      <span class="badge ${e.ai === 'claude' ? 'b-green' : 'b-violet'}" title="${esc(e.model)}">الذكاء: ${e.ai === 'claude' ? 'Claude' : 'محلي'}</span></div>
    </header><main class="content" id="main" tabindex="-1"></main></div>
    <nav class="bottom-nav" aria-label="تنقّل سريع">${BOTTOM.map(([l, h, ic, c]) => `<a href="${h}">${icon(ic)}<span>${l}</span>${c ? `<span class="count" data-count="${c}" hidden></span>` : ''}</a>`).join('')}<button type="button" id="more">${icon('more')}<span>المزيد</span></button></nav></div>`;
  $('#menu').onclick = openSide; $('#more').onclick = openSide; $('.scrim').onclick = closeSide;
  $('.side').addEventListener('click', (ev) => {
    if (ev.target.closest('.shopsw-btn')) { ev.currentTarget.querySelector('.shopsw').classList.toggle('open'); }
  });
  document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-shop]'); if (b) { $('.shopsw')?.classList.remove('open'); switchShop(b.dataset.shop); } });
  $('.top').addEventListener('click', (ev) => {
    if (!ev.target.closest('#mshop')) return;
    const key = curKey();
    const opts = state.meta.shops.map((sh) => `<button type="button" class="shop-opt" data-shop="${sh.id}" data-x aria-current="${String(sh.id) === key}"><span class="shop-av sm" style="--h:${shopHue(sh.id)}">${esc(initials(sh.name))}</span><span class="t"><b>${esc(sh.name)}</b><span>${esc(sh.niche || '')}${sh.active ? '' : ' · موقّف'}</span></span>${String(sh.id) === key ? icon('check') : ''}</button>`).join('');
    modal('بدّل المتجر', `<div class="stack" style="gap:4px">${opts}${isAdmin() ? `<button type="button" class="shop-opt" data-shop="unassigned" data-x aria-current="${key === 'unassigned'}"><span class="shop-av sm" style="--h:40">غم</span><span class="t"><b>غير منسوب</b><span>بيانات قبل تعدد المتاجر</span></span></button>` : ''}</div>`);
  });
  $('#tsearch').onsubmit = (ev) => { ev.preventDefault(); sessionStorage.setItem('orders-f', JSON.stringify({ q: $('#tq').value })); $('#tq').value = ''; location.hash === '#/orders' ? route() : (location.hash = '#/orders'); };
  syncShopBanner();
  $('#logout').onclick = async (ev) => { ev.preventDefault(); await api('POST', '/api/logout'); state.user = null; state.meta = null; location.hash = '#/login'; location.reload(); };
  refreshCounts();
  setInterval(refreshCounts, 20000);
}

async function refreshCounts() {
  try {
    attention = (await api('GET', '/api/dashboard')).attention;
    for (const el of $$('[data-count]')) { const n = attention[el.dataset.count]; el.textContent = n; el.hidden = !n; }
  } catch {}
}

function loginPage() {
  $('#app').innerHTML = `<div class="login">
    <section class="login-art" aria-hidden="true"><div class="row" style="gap:12px"><div class="logo lg">AB</div><div class="wordmark">AB ZINOR</div></div>
      <div><h2>كل متاجرك في لوحة وحدة.</h2><ul>
        <li>${icon('check')} الطلبات من Shopify وYouCan وWooCommerce وغيرهم</li>
        <li>${icon('check')} تأكيد بالواتساب والهاتف بالدارجة</li>
        <li>${icon('check')} شحن تلقائي مع ZR Express وYalidine</li>
        <li>${icon('check')} كل متجر معزول ببياناتو</li></ul></div>
      <div class="small" style="color:#86a296">© AB ZINOR</div></section>
    <section class="login-form"><form id="lf" novalidate>
      <div class="m-head"><div class="logo lg">AB</div><div class="wordmark" style="font-size:22px">AB ZINOR</div></div>
      <div><h1>مرحبا بيك</h1><p class="muted" style="margin-top:4px">ادخل لحسابك باش تسيّر متاجرك</p></div>
      <label class="f">الإيميل<input name="email" type="email" required autocomplete="username" inputmode="email" value="admin@zinor.local"></label>
      <label class="f">كلمة السر<input name="password" type="password" required autocomplete="current-password"></label>
      <div id="lerr" role="alert"></div><button class="btn primary lg block" id="lbtn">دخول</button>
      <p class="muted small">حسابات التجربة: <span class="mono">admin@zinor.local / admin12345</span> — <span class="mono">agent@zinor.local / agent12345</span></p></form></section></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const b = $('#lbtn'); b.classList.add('busy'); b.disabled = true;
    try {
      const fd = Object.fromEntries(new FormData(e.target));
      state.user = (await api('POST', '/api/login', fd)).user;
      location.hash = '#/'; route();
    } catch (err) { $('#lerr').innerHTML = `<div class="alert err">${esc(err.message)}</div>`; b.classList.remove('busy'); b.disabled = false; }
  };
}

// ───────────── الرئيسية ─────────────
const KPI_DEF = [['جديدة', 'new', 'var(--info)', 'var(--info-soft)', 'inbox'], ['مؤكدة', 'confirmed', 'var(--violet)', 'var(--violet-soft)', 'check'], ['مرسلة', 'shipped', 'var(--gold)', 'var(--gold-soft)', 'truck'], ['مسلّمة', 'delivered', 'var(--brand)', 'var(--brand-soft)', 'box'], ['راجعة', 'returned', 'var(--danger)', 'var(--danger-soft)', 'swap']];
async function homePage(main) {
  const today = new Date().toISOString().slice(0, 10);
  const q = JSON.parse(sessionStorage.getItem('dash') || '{}');
  const shop = currentShop();
  main.innerHTML = `<div class="page-head"><div>${shop ? `<div class="eyebrow"><span class="dot"></span>${esc(shop.name)}</div>` : ''}<h1>الرئيسية</h1><div class="sub">ملخّص الطلبات والتوصيل${shop ? ' لهاذ المتجر' : ''}</div></div>
    <div class="seg-dates"><div class="chips" role="group" aria-label="الفترة">${[['اليوم', 0], ['7 أيام', 7], ['30 يوم', 30], ['الكل', -1]].map(([l, d]) => `<button type="button" class="chip" data-d="${d}" aria-pressed="false">${l}</button>`).join('')}</div>
    <input type="date" id="from" aria-label="من" value="${q.from || ''}"><span class="muted">←</span><input type="date" id="to" aria-label="إلى" value="${q.to || ''}"></div></div><div id="dash">${skeleton(3)}</div>`;
  const markChip = () => { const f = $('#from').value, t = $('#to').value; $$('.chip[data-d]').forEach((b) => { const d = Number(b.dataset.d); const on = d < 0 ? !f && !t : t === today && f === new Date(Date.now() - d * 86400000).toISOString().slice(0, 10); b.setAttribute('aria-pressed', on); }); };
  const load = async () => {
    const from = $('#from').value, to = $('#to').value;
    markChip();
    try { sessionStorage.setItem('dash', JSON.stringify({ from, to })); } catch {}
    let d;
    try { d = await api('GET', `/api/dashboard?from=${from}&to=${to}`); } catch (e) { $('#dash').innerHTML = errorState(e.message); return; }
    const k = d.kpis;
    const maxRate = Math.max(30, ...d.retour.map((r) => r.rate));
    const att = [['طلبات فشل إرسالها / تحتاج مراجعة', d.attention.dispatch, '#/shipping', 'alert'], ['محادثات تستنى موظف', d.attention.human, '#/inbox', 'chat'], ['روتور يستنى قرار', d.attention.returns, '#/shipping', 'swap'], ['فشل التوصيل', d.attention.failed, '#/shipping', 'truck']];
    const totalAtt = att.reduce((a, x) => a + (x[1] || 0), 0);
    $('#dash').innerHTML = `
      <div class="kpis">${KPI_DEF.map(([l, s, c, soft, ic]) => `<a class="kpi" style="--c:${c};--soft:${soft}" href="#/orders" data-status="${s}"><div class="top-l"><span class="l">${l}</span><span class="ic">${icon(ic)}</span></div><div class="v">${k[s] ?? 0}</div><span class="go">شوف الطلبات ←</span></a>`).join('')}</div>
      <div class="hero" style="margin-top:16px">
        <div class="card revenue"><div class="l">مداخيل الطلبات المسلّمة</div><div class="v">${dzd(d.revenue)}</div>
          <div class="src">${d.bySource.length ? d.bySource.map((s) => `<span>${esc({ whatsapp: 'واتساب', store: 'المتاجر', manual: 'يدوي' }[s.source] || s.source)} · <b>${s.n}</b></span>`).join('') : '<span>ما كانش طلبات في هاذ الفترة</span>'}</div></div>
        <div class="card"><div class="card-head"><h2>يحتاج تدخّل</h2>${totalAtt ? `<span class="badge b-red">${totalAtt}</span>` : '<span class="badge b-green">كلش مليح</span>'}</div>
          <div class="attn">${att.map(([l, n, href, ic]) => `<a href="${href}" class="${n ? 'hot' : ''}"><span class="ic">${icon(ic)}</span><span class="grow">${l}</span><span class="badge ${n ? 'b-red' : 'b-gray'} plain">${n}</span></a>`).join('')}</div></div>
      </div>
      <div class="grid g3">
        <div class="card" style="grid-column:span 2"><div class="card-head"><div><h2>نسبة الروتور حسب الولاية</h2><div class="sub">% من الطرود المسلّمة والراجعة</div></div>
          <div class="legend"><span><i style="background:#0a7f55"></i>عادي</span><span><i style="background:#b42318"></i>12% وأكثر</span></div></div>
          ${d.retour.length ? `<div class="bars" role="img" aria-label="نسبة الروتور حسب الولاية">${d.retour.map((r) => `<div class="bar ${r.rate >= 12 ? 'high' : ''}" title="${esc(r.wilaya)}: ${r.returned}/${r.total}"><div class="pct">${r.rate}%</div><div class="track"><div class="fill" style="height:${Math.max(6, (r.rate / maxRate) * 100)}%"></div></div><div class="name">${esc(r.wilaya)}</div></div>`).join('')}</div>`
            : emptyState('map', 'ما كانش بيانات توصيل بعد', 'كي تتسلّم ولا ترجع الطرود، تبان النسبة هنا.')}</div>
        <div class="card stack"><h2>اختصارات</h2>
          <button class="btn primary block" id="h-new">${icon('plus')} طلب جديد</button>
          <a class="btn block" href="#/inbox">${icon('chat')} صندوق واتساب</a>
          <a class="btn block" href="#/shipping">${icon('truck')} الشحن والروتور</a>
          ${isAdmin() ? `<a class="btn block" href="#/products">${icon('box')} المنتجات</a>` : ''}</div>
      </div>
      <div class="card" style="margin-top:16px"><div class="card-head"><h2>آخر الطلبات</h2><a href="#/orders">كل الطلبات ←</a></div>${ordersList(d.recent, { empty: emptyState('orders', 'ما كانش طلبات بعد', 'الطلبات اللي تجي من المتاجر وواتساب تبان هنا.') })}</div>`;
    $$('.kpi').forEach((a) => a.onclick = () => sessionStorage.setItem('orders-f', JSON.stringify({ group: a.dataset.status })));
    $('#h-new').onclick = newOrderModal;
    bindRows();
  };
  $$('.chip[data-d]').forEach((b) => b.onclick = () => {
    const d = Number(b.dataset.d);
    $('#to').value = d < 0 ? '' : today;
    $('#from').value = d < 0 ? '' : new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
    load();
  });
  $('#from').onchange = load; $('#to').onchange = load;
  await load();
}

// قائمة الطلبات: جدول على الكمبيوتر وبطاقات على الهاتف
function ordersList(rows, { empty } = {}) {
  if (!rows.length) return empty || emptyState('orders', 'ما كانش طلبات');
  const table = `<div class="table-wrap otable"><table><thead><tr><th>الطلب</th><th>الزبون</th><th>الولاية</th><th>المبلغ</th><th>الحالة</th><th>المصدر</th><th>التوصيل</th><th>التاريخ</th></tr></thead><tbody>
    ${rows.map((o) => `<tr class="click" tabindex="0" data-href="#/orders/${o.id}"><td><span class="num mono">${esc(o.number)}</span></td>
      <td class="cell-2">${esc(o.customer_name || '—')}<small class="mono">${esc(o.phone || '—')}</small></td><td>${esc(wilayaName(o.wilaya_code))}</td>
      <td class="amount">${dzd(o.total)}</td><td>${orderBadge(o.status)}</td><td>${sourceBadge(o.source, o.store_platform)}</td>
      <td class="cell-2">${esc(o.carrier_code ? carrierName(o.carrier_code) : '—')}${o.tracking ? `<small class="mono">${esc(o.tracking)}</small>` : ''}</td><td class="small muted">${fmtDate(o.created_at)}</td></tr>`).join('')}
    </tbody></table></div>`;
  const cards = `<div class="ocards">${rows.map((o) => `<a class="ocard" href="#/orders/${o.id}"><div class="r1"><b class="mono">${esc(o.number)}</b>${orderBadge(o.status)}</div>
      <div class="r2"><span>${esc(o.customer_name || '—')} · ${esc(wilayaName(o.wilaya_code))}</span><span class="amount">${dzd(o.total)}</span></div>
      <div class="r3">${sourceBadge(o.source, o.store_platform)}<span class="mono">${esc(o.phone || '')}</span><span>${fmtDate(o.created_at)}</span></div></a>`).join('')}</div>`;
  return table + cards;
}
export function bindRows(root = document) {
  $$('tr[data-href]', root).forEach((tr) => { tr.onclick = () => (location.hash = tr.dataset.href); tr.onkeydown = (e) => { if (e.key === 'Enter') location.hash = tr.dataset.href; }; });
}

// ───────────── الطلبات ─────────────
const GROUPS = { new: 'new', confirmed: 'confirmed', shipped: 'shipped', delivered: 'delivered', returned: 'returned' };
const QUICK = [['', 'الكل', 'var(--gray)'], ['new', null, 'var(--info)'], ['awaiting_confirmation', null, 'var(--warn)'], ['needs_review', null, 'var(--danger)'], ['confirmed', null, 'var(--violet)'], ['shipped', null, 'var(--info)'], ['out_for_delivery', null, 'var(--gold)'], ['delivered', null, 'var(--brand)'], ['returned', null, 'var(--gray)']];
async function ordersPage(main) {
  const saved = JSON.parse(sessionStorage.getItem('orders-f') || '{}');
  sessionStorage.removeItem('orders-f');
  const m = state.meta;
  const shop = currentShop();
  main.innerHTML = `<div class="page-head"><div>${shop ? `<div class="eyebrow"><span class="dot"></span>${esc(shop.name)}</div>` : ''}<h1>الطلبات</h1><div class="sub">ابحث بالهاتف، رقم الطلب، رقم التتبع ولا الاسم</div></div>
      <button class="btn primary lg" id="new">${icon('plus')} طلب جديد</button></div>
    <div class="toolbar">
      <div class="row" style="gap:8px"><div class="search-xl">${icon('search')}<input id="q" type="search" placeholder="هاتف، ZN1001، رقم التتبع، اسم…" aria-label="ابحث في الطلبات" value="${esc(saved.q || '')}"><button type="button" class="clear" id="qclear" aria-label="امسح البحث">${icon('x')}</button></div><button type="button" class="btn filters-toggle" id="ftog" aria-expanded="false">${icon('filter')} الفلاتر</button></div>
      <div class="status-tabs" role="group" aria-label="الحالة">${QUICK.map(([k, l, c]) => `<button type="button" data-st="${k}" style="--c:${c}" aria-pressed="false"><span class="d"></span>${esc(l || m.orderStatus[k] || k)}</button>`).join('')}</div>
      <div class="filters-row">
        <select id="source" aria-label="المصدر">${options({ whatsapp: 'واتساب', store: 'كل المتاجر المربوطة', ...Object.fromEntries(m.storeAccounts.map((s) => [`account:${s.id}`, `متجر: ${s.label}`])), manual: 'يدوي' }, '', 'كل المصادر')}</select>
        <select id="wilaya" aria-label="الولاية"><option value="">كل الولايات</option>${wilayaOptions().replace('<option value="">—</option>', '')}</select>
        <select id="carrier" aria-label="شركة التوصيل">${options(Object.fromEntries(m.carrierAccounts.map((a) => [a.id, a.label])), '', 'كل الشركات')}</select>
        <select id="status" aria-label="كل الحالات">${options(m.orderStatus, GROUPS[saved.group] || '', 'كل الحالات')}</select>
        <button type="button" class="btn ghost" id="reset">${icon('x')} مسح الفلاتر</button>
      </div></div><div id="list">${skeleton(4)}</div>`;
  const syncTabs = () => { const v = $('#status').value; $$('[data-st]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.st === v)); $('.search-xl').classList.toggle('has', !!$('#q').value); };
  let seq = 0;
  const load = async () => {
    syncTabs();
    const my = ++seq;
    const p = new URLSearchParams({ q: $('#q').value, source: $('#source').value, wilaya: $('#wilaya').value, carrier: $('#carrier').value, status: $('#status').value });
    let d;
    try { d = await api('GET', '/api/orders?' + p); } catch (e) { $('#list').innerHTML = errorState(e.message); return; }
    if (my !== seq) return;
    const filtered = [...p.values()].some(Boolean);
    $('#list').innerHTML = `<div class="list-meta"><span><b style="color:var(--ink)">${d.orders.length}</b> طلب${filtered ? ' حسب الفلاتر' : ''}</span></div>` + ordersList(d.orders, {
      empty: filtered ? emptyState('search', 'حتى طلب ما يطابق البحث', 'جرّب رقم آخر ولا امسح الفلاتر.', '<button class="btn" type="button" data-reset>مسح الفلاتر</button>')
        : emptyState('orders', 'ما كانش طلبات في هاذ المتجر بعد', 'الطلبات تجي وحدها من المتاجر المربوطة وواتساب، ولا زيد طلب يدوي.', '<button class="btn primary" type="button" data-newo>طلب جديد</button>'),
    });
    bindRows($('#list'));
    $('[data-reset]') && ($('[data-reset]').onclick = reset);
    $('[data-newo]') && ($('[data-newo]').onclick = newOrderModal);
  };
  const reset = () => { $('#q').value = ''; $$('.filters-row select', main).forEach((s) => s.value = ''); load(); };
  let t; $('#q').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  $('#qclear').onclick = () => { $('#q').value = ''; $('#q').focus(); load(); };
  $$('select', main).forEach((s) => s.onchange = load);
  $$('[data-st]').forEach((b) => b.onclick = () => { $('#status').value = b.dataset.st; load(); });
  $('#reset').onclick = reset;
  $('#ftog').onclick = () => { const on = $('.toolbar').classList.toggle('show-filters'); $('#ftog').setAttribute('aria-expanded', on); };
  $('#new').onclick = newOrderModal;
  await load();
}

async function newOrderModal() {
  const { products } = await api('GET', '/api/products');
  const m = state.meta;
  const shop = currentShop();
  const active = products.filter((p) => p.active);
  if (!active.length) { modal('طلب جديد', emptyState('box', 'ما كانش منتجات مفعّلة', 'لازم منتج واحد على الأقل في هاذ المتجر قبل ما تزيد طلب.', isAdmin() ? '<a class="btn primary" href="#/products" data-x>روح للمنتجات</a>' : '')); return; }
  modal(`طلب جديد${shop ? ` — ${shop.name}` : ''}`, `
    <div class="grid g2"><label class="f">الاسم واللقب<input name="customer_name" required autocomplete="name"></label><label class="f">الهاتف<input name="phone" required placeholder="05XXXXXXXX" inputmode="tel" autocomplete="tel"></label></div>
    <div class="grid g2"><label class="f">المنتج<select name="product_id" required>${active.map((p) => `<option value="${p.id}">${esc(p.name)} — ${dzd(p.price)} (مخزون ${p.stock})</option>`).join('')}</select></label>
      <label class="f">الكمية<input name="qty" type="number" min="1" value="1" inputmode="numeric"></label></div>
    <div class="grid g2"><label class="f">الولاية<select name="wilaya_code" required>${wilayaOptions()}</select></label><label class="f">البلدية<input name="commune" required></label></div>
    <div class="grid g2"><label class="f">التوصيل<select name="delivery_method"><option value="home">للدار</option><option value="desk">للمكتب (Stop desk)</option></select></label>
      <label class="f">شركة التوصيل<select name="carrier_account_id">${options(Object.fromEntries(m.carrierAccounts.filter((a) => a.enabled && !a.removed).map((a) => [a.id, a.label])), '', 'تلقائي (القواعد / الافتراضية)')}</select></label></div>
    <label class="f">العنوان<input name="address" autocomplete="street-address"></label>
    <label class="switch"><input type="checkbox" name="confirmed" checked> الزبون أكّد (يتبعث مباشرة لشركة التوصيل)</label>`, {
    submitLabel: 'إنشاء الطلب',
    onSubmit: async (fd) => {
      const r = await api('POST', '/api/orders', { ...fd, confirmed: fd.confirmed === 'on', items: [{ product_id: fd.product_id, qty: fd.qty }] });
      if (fd.confirmed === 'on') await api('POST', `/api/orders/${r.order.id}/dispatch`, {});
      toast(`تم إنشاء ${r.order.number}`);
      location.hash = `#/orders/${r.order.id}`;
    },
  });
}

// ───────────── صفحة الطلب ─────────────
const FLOW = [['new', 'جديد'], ['confirmed', 'مؤكد'], ['shipped', 'تبعث'], ['out_for_delivery', 'خرج للتوصيل'], ['delivered', 'تسلّم']];
const FLOW_POS = { new: 0, awaiting_confirmation: 0, needs_review: 0, confirmed: 1, dispatching: 1, dispatch_failed: 1, dispatch_unknown: 1, shipped: 2, out_for_delivery: 3, delivery_failed: 3, delivered: 4, returning: 3, returned: 3, cancelled: 0 };
const BAD = { needs_review: 'يحتاج مراجعة', dispatch_failed: 'فشل الإرسال', dispatch_unknown: 'نتيجة غير واضحة', delivery_failed: 'فشل التوصيل', returning: 'راجع', returned: 'رجع', cancelled: 'ملغى' };
function stepsHtml(status) {
  const pos = FLOW_POS[status] ?? 0, bad = BAD[status];
  return `<ol class="steps" aria-label="مسار الطلب">${FLOW.map(([k, l], i) => {
    const cls = bad && i === pos ? 'bad' : i < pos || (i === pos && status === 'delivered') ? 'done' : i === pos ? 'cur' : '';
    return `<li class="step ${cls}" ${i === pos ? 'aria-current="step"' : ''}><span class="n">${cls === 'done' ? icon('check') : cls === 'bad' ? icon('x') : i + 1}</span>${esc(bad && i === pos ? bad : l)}</li>`;
  }).join('')}</ol>`;
}
async function orderPage(main, id) {
  const d = await api('GET', `/api/orders/${id}`).catch((e) => { throw new Error(/404|غير موجود/.test(e.message) ? 'الطلب غير موجود في هاذ المتجر. تأكّد من المتجر المختار فوق.' : e.message); });
  const o = d.order, m = state.meta;
  const locked = ['shipped', 'out_for_delivery', 'delivered', 'returning', 'returned', 'cancelled'].includes(o.status);
  const canDispatch = ['confirmed', 'dispatch_failed', 'dispatch_unknown', 'needs_review'].includes(o.status);
  const canConfirm = ['new', 'awaiting_confirmation', 'needs_review'].includes(o.status);
  const canWa = o.wa_phone && ['new', 'awaiting_confirmation'].includes(o.status);
  const lastShip = d.shipments.filter((s) => s.kind === 'outbound').at(-1);
  const unassigned = o.shop_id == null;
  const shop = m.shops.find((s) => s.id === o.shop_id);
  const dispatchLabel = o.status === 'dispatch_unknown' ? 'تحقق وعاود المحاولة' : o.status === 'dispatch_failed' ? 'عاود الإرسال' : 'ابعث لشركة التوصيل';
  const method = { home: 'للدار', desk: 'للمكتب' }[o.delivery_method] || '—';
  const anyAction = canConfirm || canWa || canDispatch || !locked;
  main.innerHTML = `${unassigned && isAdmin() ? `<div class="alert warn row" style="margin-bottom:12px">هاذ الطلب غير منسوب لحتى متجر. ${assignSelect('order', o.id)}</div>` : ''}
    <div class="ohead"><div><a href="#/orders" class="btn sm ghost" style="margin-inline-start:-8px;margin-bottom:6px">${icon('back')} الطلبات</a>
      <div class="t"><h1>${esc(o.number)}</h1>${orderBadge(o.status).replace('class="badge', 'class="badge lg')}${sourceBadge(o.source, o.store_platform)}${o.external_id ? `<span class="muted small mono">#${esc(o.external_id)}</span>` : ''}</div>
      <div class="sub muted small" style="margin-top:4px">${shop ? `${esc(shop.name)} · ` : ''}تخلق ${fmtDate(o.created_at)}</div></div></div>
    ${stepsHtml(o.status)}
    ${o.last_error && !locked ? `<div class="alert err" style="margin-bottom:12px"><b>آخر خطأ:</b> ${esc(o.last_error)}${o.status === 'dispatch_unknown' ? '<br>النتيجة غير واضحة: قبل أي إرسال جديد نتحققو عند الشركة بنفس المرجع باش ما يتخلقش طرد ثاني.' : ''}</div>` : ''}
    ${!locked && !d.validation.ok ? `<div class="alert warn" style="margin-bottom:12px"><b>ناقص قبل الإرسال:</b> ${d.validation.errors.map(esc).join(' · ')}</div>` : ''}
    ${d.validation.warnings.length ? `<div class="alert info" style="margin-bottom:12px">${d.validation.warnings.map(esc).join(' · ')}</div>` : ''}
    <div class="osum">
      <div class="otile money"><div class="l">${icon('money')} المبلغ عند الاستلام</div><div class="v">${dzd(o.total)}</div><div class="s">منها التوصيل ${dzd(o.delivery_fee)}</div></div>
      <div class="otile"><div class="l">${icon('people')} الزبون</div><div class="v">${esc(o.customer_name || '—')}</div><div class="s">${o.phone ? `<a class="tel mono" href="tel:${esc(o.phone)}">${icon('tel').replace('<svg', '<svg width="14" height="14"')}${esc(o.phone)}</a>` : '—'}</div></div>
      <div class="otile"><div class="l">${icon('pin')} التوصيل</div><div class="v">${esc(wilayaName(o.wilaya_code))}${o.commune ? ` · ${esc(o.commune)}` : ''}</div><div class="s">${method}${o.address ? ` — ${esc(o.address)}` : ''}</div></div>
      <div class="otile"><div class="l">${icon('truck')} الشحن</div><div class="v">${esc(lastShip ? carrierName(lastShip.carrier_code) : o.carrier_code ? carrierName(o.carrier_code) : 'ما تبعثش بعد')}</div><div class="s">${lastShip ? `<span class="mono">${esc(lastShip.tracking || lastShip.dispatch_ref)}</span> ${shipBadge(lastShip.status)}` : ''}</div></div>
    </div>
    <div class="olayout ${anyAction ? 'has-cta' : ''}">
      <div class="stack" style="gap:16px">
        <div class="card"><div class="card-head"><h2>المنتجات والمبلغ</h2><span class="sub">${d.items.length} منتج</span></div>
          <div class="table-wrap"><table class="items-table"><thead><tr><th>المنتج</th><th>الكمية</th><th>السعر</th><th>المجموع</th></tr></thead><tbody>
          ${d.items.map((i) => `<tr><td class="cell-2">${esc(i.name)}<small class="mono">${esc(i.sku || '')}</small></td><td>× ${i.qty}</td><td>${dzd(i.unit_price)}</td><td class="amount">${dzd(i.unit_price * i.qty)}</td></tr>`).join('')}
          <tr><td colspan="3" class="muted">التوصيل</td><td>${dzd(o.delivery_fee)}</td></tr><tr class="total"><td colspan="3"><b>المجموع عند الاستلام</b></td><td class="amount">${dzd(o.total)}</td></tr></tbody></table></div></div>
        <div class="card"><div class="card-head"><h2>بيانات التوصيل</h2>${locked ? '<span class="badge plain b-gray">الطلب تبعث — التعديل مقفول</span>' : '<button class="btn sm primary" id="save">حفظ التعديلات</button>'}</div>
          <form id="df" class="grid g2">
            <label class="f">الاسم<input name="customer_name" value="${esc(o.customer_name || '')}" ${locked ? 'disabled' : ''}></label>
            <label class="f">الهاتف<input name="phone" inputmode="tel" value="${esc(o.phone || '')}" ${locked ? 'disabled' : ''}></label>
            <label class="f">الولاية<select name="wilaya_code" ${locked ? 'disabled' : ''}>${wilayaOptions(o.wilaya_code)}</select></label>
            <label class="f">البلدية<input name="commune" value="${esc(o.commune || '')}" ${locked ? 'disabled' : ''}></label>
            <label class="f">طريقة التوصيل<select name="delivery_method" ${locked ? 'disabled' : ''}><option value="">—</option><option value="home" ${o.delivery_method === 'home' ? 'selected' : ''}>للدار</option><option value="desk" ${o.delivery_method === 'desk' ? 'selected' : ''}>للمكتب</option></select></label>
            <label class="f">مكتب الاستلام<select name="stopdesk_id" ${locked ? 'disabled' : ''} id="desks"><option value="">—</option></select></label>
            <label class="f" style="grid-column:1/-1">العنوان<input name="address" value="${esc(o.address || '')}" ${locked ? 'disabled' : ''}></label>
            <label class="f" style="grid-column:1/-1">ملاحظات<input name="notes" value="${esc(o.notes || '')}"></label>
          </form>
          <dl class="kv" style="margin-top:14px"><dt>واتساب</dt><dd class="mono">${esc(o.wa_phone || '—')}</dd><dt>التأكيد</dt><dd>${o.confirmed_via ? esc({ whatsapp_chat: 'موافقة في المحادثة', whatsapp_button: 'زر واتساب', staff: 'الموظف' }[o.confirmed_via] || o.confirmed_via) + ' · ' + fmtDate(o.confirmed_at) : '—'}${o.consent_text ? ` — «${esc(o.consent_text)}»` : ''}</dd></dl>
        </div>
        <div class="card"><div class="card-head"><h2>الشحن</h2></div>${d.shipments.length ? d.shipments.map((s) => shipmentBlock(s)).join('') : emptyState('truck', 'ما تبعثش بعد', canDispatch ? 'الطلب مؤكد — ابعثو لشركة التوصيل من «الإجراءات».' : 'يتبعث بعد التأكيد.')}</div>
        ${d.returns.length ? `<div class="card"><h2>الروتور</h2>${d.returns.map((r) => `<div class="row" style="margin-top:8px">${retBadge(r.status)}<b>${r.type === 'rto' ? 'طرد راجع (ما تسلّمش)' : 'روتور من الزبون'}</b><span class="muted">${esc(r.reason || '')}</span>${r.pickup_tracking ? `<span class="mono small">${esc(r.pickup_tracking)}</span>` : ''}</div>`).join('')}</div>` : ''}
        <div class="card"><div class="card-head"><h2>المحادثة</h2>${d.conversation ? `<a href="#/inbox/${d.conversation.id}">فتح في الصندوق ←</a>` : ''}</div>
          ${d.conversation ? `<div class="stack" id="convbox" style="max-height:420px;overflow:auto;background:#eef2ee;border-radius:12px;padding:10px;gap:8px">${d.conversation.messages.slice(-14).map(msgHtml).join('')}</div>` : '<div class="muted small">ما كانش محادثة واتساب لهاذ الطلب</div>'}</div>
      </div>
      <div class="stack" style="gap:16px">
        <div class="card actions-card"><h2>الإجراءات</h2>
          <div class="hint">${canConfirm ? 'الطلب يستنى التأكيد.' : canDispatch ? 'الطلب مؤكد — جاهز للشحن.' : locked ? 'الطلب عند شركة التوصيل ولا تسكّر.' : ''}</div>
          ${anyAction ? `<div class="grp">
            ${canDispatch ? `<label class="f">شركة التوصيل<select id="carrier">${options(Object.fromEntries(m.carrierAccounts.filter((a) => a.enabled && !a.removed).map((a) => [a.id, a.label])), o.carrier_account_id || '', 'تلقائي (حسب القواعد)')}</select></label>
              <button class="btn primary lg block" id="dispatch">${icon('truck')} ${dispatchLabel}</button>` : ''}
            ${canConfirm ? `<button class="btn ${canDispatch ? '' : 'primary lg'} block" id="confirm">${icon('check')} تأكيد يدوي</button>` : ''}
            ${canWa ? `<button class="btn block" id="sendconf">${icon('chat')} ابعث طلب التأكيد في واتساب</button>` : ''}
          </div>
          ${!locked ? `<div class="danger-zone"><button class="btn danger block" id="cancel">${icon('x')} إلغاء الطلب</button></div>` : ''}` : `<div class="row">${orderBadge(o.status)}<span class="muted small">ما كانش إجراء مطلوب</span></div>`}
        </div>
        ${d.calls ? orderCallsCard(d.calls, o.id) : ''}
        <div class="card"><h2 style="margin-bottom:14px">تاريخ الحالات</h2><ul class="timeline">${[...d.events].reverse().map((e) => `<li>${orderBadge(e.status)}<div class="small" style="margin-top:4px">${esc(e.note || '')}</div><div class="muted small">${fmtDate(e.created_at)} · ${esc(e.actor || '')}</div></li>`).join('')}</ul></div>
      </div></div>
    ${anyAction && (canDispatch || canConfirm) ? `<div class="mobile-cta">${canDispatch ? `<button class="btn primary lg" data-proxy="dispatch">${icon('truck')} ${dispatchLabel}</button>` : `<button class="btn primary lg" data-proxy="confirm">${icon('check')} تأكيد يدوي</button>`}</div>` : ''}`;

  if ($('#convbox')) $('#convbox').scrollTop = $('#convbox').scrollHeight;
  $$('[data-proxy]', main).forEach((b) => b.onclick = () => $('#' + b.dataset.proxy)?.click());
  // مكاتب الاستلام
  const rates = await api('GET', '/api/rates');
  const fillDesks = () => {
    const w = Number($('[name=wilaya_code]').value);
    $('#desks').innerHTML = '<option value="">—</option>' + rates.stopdesks.filter((s) => s.wilaya_code === w).map((s) => `<option value="${s.id}" ${o.stopdesk_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
  };
  fillDesks(); $('[name=wilaya_code]').onchange = fillDesks;
  const reload = () => orderPage(main, id);
  const busy = (b, on) => { if (!b) return; b.disabled = on; b.classList.toggle('busy', on); };
  $('#save') && ($('#save').onclick = () => act(() => api('PUT', `/api/orders/${id}`, Object.fromEntries(new FormData($('#df')))), 'تم الحفظ').then(reload));
  $('#confirm') && ($('#confirm').onclick = () => { busy($('#confirm'), true); act(() => api('POST', `/api/orders/${id}/confirm`), 'تم التأكيد').then(reload, () => busy($('#confirm'), false)); });
  $('#sendconf') && ($('#sendconf').onclick = () => act(() => api('POST', `/api/orders/${id}/send-confirmation`), 'تبعث طلب التأكيد').then(reload));
  $('#cancel') && ($('#cancel').onclick = () => confirm(`تلغي الطلب ${o.number}؟ هاذ الإجراء ما يترجعش.`) && act(() => api('POST', `/api/orders/${id}/cancel`, {}), 'تلغى').then(reload));
  $('#dispatch') && ($('#dispatch').onclick = async () => {
    busy($('#dispatch'), true);
    try {
      const r = await act(() => api('POST', `/api/orders/${id}/${o.status === 'confirmed' ? 'dispatch' : 'retry'}`, { carrier_account_id: $('#carrier').value }));
      toast(r.ok ? `تبعث ✓ ${r.shipment?.tracking || ''}` : (r.errors || [r.error]).join(' · '), r.ok ? 'ok' : 'err');
    } catch {}
    reload();
  });
  bindShipmentActions(main, reload);
  $$('[data-callact]', main).forEach((b) => b.onclick = async () => {
    b.disabled = true;
    const labels = { 'call-now': 'بدات المكالمة — شوف محاكي المكالمات إذا الوضع تجريبي', 'stop-calls': 'توقفت المحاولات', handoff: 'تحوّل الطلب ليك' };
    await act(() => api('POST', `/api/orders/${id}/${b.dataset.callact}`), labels[b.dataset.callact]).finally(() => { b.disabled = false; });
    reload();
  });
}

export function shipmentBlock(s) {
  const sim = s.carrier_label && state.meta.carrierAccounts.find((a) => a.id === s.carrier_account_id);
  return `<div class="acc" style="margin-bottom:10px"><div class="row between"><div class="row"><b>${esc(carrierName(s.carrier_code))}</b>${s.kind === 'return_pickup' ? '<span class="badge plain b-amber">جمع روتور</span>' : ''}
      <span class="badge plain ${s.state === 'created' ? 'b-green' : s.state === 'unknown' ? 'b-red' : s.state === 'failed' ? 'b-red' : 'b-gray'}">${{ created: 'مقبولة', creating: 'قيد الإنشاء', failed: 'فشلت', unknown: 'غير واضحة' }[s.state]}</span>${shipBadge(s.status)}</div>
      <div class="row"><span class="mono">${esc(s.tracking || s.dispatch_ref)}</span>${s.state === 'created' ? `<button class="btn sm" data-refresh="${s.id}">${icon('refresh')}</button>` : ''}</div></div>
    ${s.last_error ? `<div class="small" style="color:var(--danger)">${esc(s.last_error)}</div>` : ''}${s.failure_reason ? `<div class="small">السبب: ${esc(s.failure_reason)}</div>` : ''}
    ${s.events?.length ? `<div class="small muted">${s.events.slice(-6).map((e) => `${fmtDate(e.occurred_at || e.created_at)} — ${esc(e.external_status)}${e.applied ? '' : ' (متجاهَل)'}${e.note ? ' · ' + esc(e.note) : ''}`).join('<br>')}</div>` : ''}
    ${s.state === 'created' && s.kind === 'outbound' ? `<div class="row small"><span class="muted">محاكاة حالة الشركة (حسابات تجريبي):</span><select data-simsel="${s.id}">${Object.entries(state.meta.shipStatus).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><button class="btn sm" data-sim="${s.id}">طبّق</button></div>` : ''}
  </div>`;
}
export function bindShipmentActions(root, reload) {
  $$('[data-refresh]', root).forEach((b) => b.onclick = async () => { const r = await act(() => api('POST', `/api/shipments/${b.dataset.refresh}/refresh`)); toast(r.ok ? `تحديث: ${r.applied || 0} حالة جديدة` : r.error, r.ok ? 'ok' : 'err'); reload(); });
  $$('[data-sim]', root).forEach((b) => b.onclick = async () => {
    const status = $(`[data-simsel="${b.dataset.sim}"]`, root).value;
    const note = ['delivery_failed', 'returning'].includes(status) ? prompt('السبب (اختياري)', status === 'returning' ? 'رفض الاستلام' : 'الزبون ما ردّش') : null;
    const r = await act(() => api('POST', `/api/shipments/${b.dataset.sim}/simulate`, { status, note }));
    toast(r.applied ? 'تطبّقت الحالة' : `متجاهَلة: ${r.reason}`, r.applied ? 'ok' : 'err');
    reload();
  });
}

export function msgHtml(m) {
  const who = m.direction === 'in' ? 'الزبون' : m.author === 'ai' ? 'المساعد 🤖' : m.author === 'agent' ? `موظف: ${m.agent_name || ''}` : 'رسالة تلقائية';
  const st = m.status === 'simulated' ? 'محاكاة' : m.status === 'failed' ? '⚠️ فشل' : m.status || '';
  return `<div class="msg ${m.direction} ${m.author}"><div class="who">${esc(who)}${m.template_name ? ` · قالب ${esc(m.template_name)}` : ''}</div><div class="body">${esc(m.body)}</div>
    ${m.buttons ? `<div class="btns">${m.buttons.map((b) => `<button type="button" data-btn="${esc(b.id)}" data-title="${esc(b.title)}">${esc(b.title)}</button>`).join('')}</div>` : ''}
    <div class="meta"><span>${fmtDate(m.created_at)}</span><span>${esc(st)}${m.error ? ' ' + esc(m.error) : ''}</span></div></div>`;
}

boot();
