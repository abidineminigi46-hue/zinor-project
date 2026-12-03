import { state, esc, $, $$, api, act, toast, modal, dzd, fmtDate, isAdmin, icon, setActiveShop, emptyState, initials, shopHue } from './core.js';
import { loadMeta, syncShopBanner } from './app.js';

// قائمة «انقل لمتجر» للبيانات غير المنسوبة (طلب / منتج)
export function assignSelect(kind, id) {
  const shops = state.meta.shops;
  if (!shops.length) return '<span class="small">زيد متجر أولاً من صفحة «المتاجر».</span>';
  return `<span class="row" style="gap:6px"><select data-assign-kind="${kind}" data-assign-id="${id}"><option value="">انقل لمتجر…</option>${shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></span>`;
}
document.addEventListener('change', async (e) => {
  const sel = e.target.closest?.('[data-assign-kind]');
  if (!sel || !sel.value) return;
  const shop = state.meta.shops.find((s) => String(s.id) === sel.value);
  const what = sel.dataset.assignKind === 'order' ? 'الطلب' : 'المنتج';
  if (!confirm(`تنقل ${what} لمتجر «${shop.name}»؟`)) { sel.value = ''; return; }
  try {
    const r = await api('POST', `/api/${sel.dataset.assignKind === 'order' ? 'orders' : 'products'}/${sel.dataset.assignId}/assign`, { shop_id: Number(sel.value) });
    toast(r.moved ? `تنقل — عملاء: ${r.moved.customers || 0}، منتجات: ${r.moved.products || 0}` : 'تنقل');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch (err) { toast(err.message, 'err'); sel.value = ''; }
});

// ───────────── المتاجر ─────────────
export async function shopsPage(main) {
  const [d, accs] = await Promise.all([api('GET', '/api/shops'), isAdmin() ? fetchUnassignedAccounts() : []]);
  const un = d.unassigned;
  const unrouted = isAdmin() ? (await api('GET', '/api/unrouted')).events : [];
  main.innerHTML = `<div class="page-head"><div><h1>المتاجر</h1><div class="muted small">كل متجر عندو منتجاتو، طلباتو، عملاؤو، محادثاتو وإعدادات واتساب والمكالمات تاعو</div></div>
      ${isAdmin() ? `<button class="btn primary" id="newshop">${icon('plus')} متجر جديد</button>` : ''}</div>
    <div class="integ">${d.shops.map((s) => `<div class="card stack ${String(s.id) === String(d.current) ? 'cur-shop' : ''}">
        <div class="row between"><div class="row" style="gap:12px;flex-wrap:nowrap;min-width:0"><span class="shop-av" style="--h:${shopHue(s.id)}">${esc(initials(s.name))}</span><div style="min-width:0"><h2>${esc(s.name)}</h2><div class="small muted">${esc(s.niche || 'بلا مجال')} · <span class="mono">${esc(s.slug)}</span></div></div></div>
          ${s.active ? '<span class="badge b-green">مفعّل</span>' : '<span class="badge b-gray">موقّف</span>'}</div>
        <div class="row small"><span class="badge plain b-blue">${s.counts.products} منتج</span><span class="badge plain b-violet">${s.counts.orders} طلب</span><span class="badge plain b-gold">${s.counts.customers} عميل</span><span class="badge plain b-gray">${s.counts.accounts} حساب خارجي</span></div>
        <dl class="kv small stacked"><dt>رقم واتساب (phone_number_id)</dt><dd>${s.wa_phone_number_id ? `<span class="mono">${esc(s.wa_phone_number_id)}</span>` : '<span class="muted">غير مربوط — الرسائل الواردة ما تتوجّهش لهاذ المتجر</span>'}</dd>
          <dt>رقم الهاتف (مكالمات)</dt><dd>${s.call_number ? `<span class="mono">${esc(s.call_number)}</span>` : '<span class="muted">غير مربوط — المكالمات الواردة ما تتوجّهش</span>'}</dd></dl>
        <div class="row">${String(s.id) === String(d.current) ? '<span class="badge b-green plain">مفتوح دابا</span>' : `<button class="btn sm primary" data-open="${s.id}">افتح هاذ المتجر</button>`}${isAdmin() ? `<button class="btn sm" data-edit="${s.id}">تعديل</button>` : ''}</div></div>`).join('') || emptyState('shops', 'ما كانش متجر بعد', 'زيد أول متجر (مثلاً «General Products»)، وكل متجر يكون عندو منتجاتو وطلباتو وعملاؤو.')}</div>
    ${isAdmin() && un && Object.values(un).some(Boolean) ? `<div class="card stack" style="margin-top:14px"><h2>البيانات القديمة غير المنسوبة</h2>
        <div class="small muted">من قبل تعدد المتاجر: ${un.orders} طلب، ${un.products} منتج، ${un.customers} عميل، ${un.conversations} محادثة. ما تتوزّعش وحدها — تنتقل غير كي يكون الربط معروف.</div>
        <div class="row"><button class="btn sm" id="openun">افتح «غير منسوب»</button></div>
        ${accs.length ? `<h3>حسابات خارجية غير مربوطة</h3>${accs.map((a) => `<div class="acc row between"><span><b>${esc(a.label)}</b> <span class="muted small">${esc(a.code)} · ${a.orders} طلب قديم</span></span>
          <span class="row"><select data-acc="${a.id}"><option value="">اربط بمتجر…</option>${d.shops.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
          <label class="switch small"><input type="checkbox" data-move="${a.id}" checked> انقل طلباتو القديمة</label><button class="btn sm primary" data-link="${a.id}">اربط</button></span></div>`).join('')}` : ''}</div>` : ''}
    ${isAdmin() ? `<div class="card stack" style="margin-top:14px"><div class="row between"><h2>أحداث بلا متجر (للمراجعة)</h2><span class="small muted">طلبات ورسائل ومكالمات جات من حساب/رقم ماهوش مربوط — ما تعالجتش</span></div>
      ${unrouted.filter((e) => !e.resolved).map((e) => `<div class="acc row between small"><span><span class="badge plain b-amber">${esc({ store: 'متجر', whatsapp: 'واتساب', call: 'مكالمة' }[e.source] || e.source)}</span> ${esc(e.reason)} <span class="muted">${fmtDate(e.created_at)}</span></span><button class="btn sm" data-resolve="${e.id}">تمّت المراجعة</button></div>`).join('') || '<div class="muted small">ما كانش 👌</div>'}</div>` : ''}`;

  const reload = async () => { await loadMeta(); syncShopBanner(); shopsPage(main); };
  $$('[data-open]').forEach((b) => b.onclick = async () => { setActiveShop(b.dataset.open); await loadMeta(); syncShopBanner(); location.hash = '#/'; });
  $('#openun') && ($('#openun').onclick = async () => { setActiveShop('unassigned'); await loadMeta(); syncShopBanner(); location.hash = '#/orders'; });
  $('#newshop') && ($('#newshop').onclick = () => shopModal(null, reload));
  $$('[data-edit]').forEach((b) => b.onclick = () => shopModal(d.shops.find((s) => String(s.id) === b.dataset.edit), reload));
  $$('[data-link]').forEach((b) => b.onclick = async () => {
    const shop = $(`[data-acc="${b.dataset.link}"]`).value;
    if (!shop) return toast('اختار المتجر', 'err');
    const r = await act(() => api('POST', `/api/integrations/store/${b.dataset.link}/assign`, { shop_id: Number(shop), move_orders: $(`[data-move="${b.dataset.link}"]`).checked }));
    toast(`تربط ✅ طلبات: ${r.moved.orders || 0}، عملاء: ${r.moved.customers || 0}، منتجات: ${r.moved.products || 0}`);
    reload();
  });
  $$('[data-resolve]').forEach((b) => b.onclick = () => act(() => api('POST', `/api/unrouted/${b.dataset.resolve}/resolve`)).then(reload));
}

async function fetchUnassignedAccounts() {
  // الحسابات غير المربوطة تبانو في سياق «غير منسوب»
  const r = await fetch('/api/integrations/store', { headers: { 'X-Zinor-Shop': 'unassigned' }, credentials: 'same-origin' });
  if (!r.ok) return [];
  const accounts = (await r.json()).accounts;
  const r2 = await fetch('/api/orders?limit=500', { headers: { 'X-Zinor-Shop': 'unassigned' }, credentials: 'same-origin' });
  const orders = r2.ok ? (await r2.json()).orders : [];
  return accounts.map((a) => ({ ...a, orders: orders.filter((o) => o.store_account_id === a.id).length }));
}

function shopModal(s, done) {
  modal(s ? `تعديل ${s.name}` : 'متجر جديد', `
    <label class="f">اسم المتجر<input name="name" required value="${esc(s?.name || '')}" placeholder="مثلاً: General Products"></label>
    <label class="f">المجال (النيش)<input name="niche" value="${esc(s?.niche || '')}" placeholder="منتجات متنوعة، مستحضرات التجميل، الساعات…"></label>
    <label class="f">رقم واتساب تاع هاذ المتجر (phone_number_id من Meta)<input name="wa_phone_number_id" class="mono" value="${esc(s?.wa_phone_number_id || '')}" placeholder="مثلاً 123456789012345"></label>
    <label class="f">رقم الهاتف تاع المكالمات (Twilio)<input name="call_number" class="mono" inputmode="tel" value="${esc(s?.call_number || '')}" placeholder="+213…"></label>
    <div class="note small">الرسائل والمكالمات الواردة تتوجّه للمتجر حسب الرقم اللي استقبلها. رقم ماهوش مربوط → للمراجعة، بلا تخمين.</div>
    ${s ? `<label class="switch"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> مفعّل</label>` : ''}`, {
    submitLabel: s ? 'حفظ' : 'زيد المتجر',
    onSubmit: async (fd) => {
      const body = { name: fd.name, niche: fd.niche, wa_phone_number_id: fd.wa_phone_number_id, call_number: fd.call_number, ...(s ? { active: fd.active === 'on' } : {}) };
      const r = s ? await api('PUT', `/api/shops/${s.id}`, body) : await api('POST', '/api/shops', body);
      toast(s ? 'تحفظ' : `تزاد «${r.shop.name}»`);
      if (!s && !state.meta.shops.length) setActiveShop(r.shop.id);
      done();
    },
  });
}

// ───────────── العملاء ─────────────
export async function customersPage(main) {
  main.innerHTML = `<div class="page-head"><div><h1>العملاء</h1><div class="muted small">عملاء المتجر الحالي — نفس الرقم في متجر آخر سجلّ مستقل</div></div></div><div class="toolbar" style="flex-direction:row"><div class="search-xl">${icon('search')}<input id="cq" type="search" placeholder="ابحث برقم الهاتف ولا الاسم" aria-label="ابحث في العملاء"></div></div><div id="clist"></div>`;
  const load = async () => {
    const { customers } = await api('GET', `/api/customers?q=${encodeURIComponent($('#cq').value)}`);
    $('#clist').innerHTML = customers.length ? `<div class="table-wrap"><table><thead><tr><th>الاسم</th><th>واتساب</th><th>هاتف التوصيل</th><th>الطلبات</th><th>المسلّم</th><th>منذ</th><th></th></tr></thead><tbody>
      ${customers.map((c) => `<tr><td>${esc(c.name || '—')}</td><td class="mono">${esc(c.wa_phone ? '+' + c.wa_phone : '—')}</td><td class="mono">${esc(c.phone || '—')}</td><td>${c.orders_count}</td><td>${dzd(c.delivered_total)}</td>
        <td class="small muted">${fmtDate(c.created_at)}</td><td>${c.conversation_id ? `<a class="btn sm" href="#/inbox/${c.conversation_id}">المحادثة</a>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ($('#cq').value ? emptyState('search', 'حتى عميل ما يطابق البحث', 'جرّب رقم آخر.') : emptyState('people', 'ما كانش عملاء في هاذ المتجر بعد', 'العملاء يتزادو وحدهم كي يجي طلب ولا رسالة واتساب.'));
  };
  let t; $('#cq').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  await load();
}
