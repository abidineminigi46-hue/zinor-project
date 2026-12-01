// تعدد المتاجر: العزل، توجيه الطلبات الآلية، الإعدادات لكل متجر، وترقية قاعدة قديمة — كل شي ببيانات وهمية
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinor-shops-'));
const SECRET = 'shops-calls-secret';
const n8nHits = [];
const fakeN8n = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; n8nHits.push(JSON.parse(b)); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ provider_call_id: 'CA-' + n8nHits.length })); }).listen(0);
await new Promise((r) => fakeN8n.once('listening', r));
Object.assign(process.env, {
  ZINOR_SKIP_ENV_FILE: '1', NODE_ENV: 'test', DB_PATH: path.join(dir, 'z.db'), APP_SECRET_KEY: 'd'.repeat(64), POLL_INTERVAL_MIN: '0', CALLS_SCHEDULER_SECONDS: '0',
  CALLS_WEBHOOK_SECRET: SECRET, N8N_CALL_START_URL: `http://127.0.0.1:${fakeN8n.address().port}/start`, N8N_CALL_TURN_URL: 'https://n8n.example/webhook/zinor-turn', PUBLIC_URL: 'https://zinor.example',
});
for (const k of ['WA_ACCESS_TOKEN', 'WA_PHONE_NUMBER_ID', 'WA_APP_SECRET', 'ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY', 'SPYBOX_API_KEY']) delete process.env[k];
const { start } = await import('../server/index.js');
const dbm = await import('../server/db.js');
const { setClock } = await import('../server/calls/clock.js');
let srv, base, admin, agent, db, B; // B = المتجر الثاني

before(async () => {
  srv = await start({ port: 0, quiet: true });
  db = dbm.db;
  base = `http://127.0.0.1:${srv.server.address().port}`;
  const login = async (email, pw) => (await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) })).headers.get('set-cookie').split(';')[0];
  admin = await login('admin@zinor.local', 'admin12345');
  agent = await login('agent@zinor.local', 'agent12345');
});
after(async () => { setClock(null); await srv.close(); fakeN8n.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function req(method, url, { body, shop, ck = admin } = {}) {
  const r = await fetch(base + url, { method, headers: { cookie: ck, 'content-type': 'application/json', ...(shop != null ? { 'x-zinor-shop': String(shop) } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text();
  return { status: r.status, data };
}
const ok = async (...a) => { const r = await req(...a); if (r.status >= 400) throw new Error(`${a[0]} ${a[1]} → ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
const signedTurn = async (payload) => {
  const body = JSON.stringify(payload), ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
  return (await fetch(base + '/webhooks/calls/turn', { method: 'POST', headers: { 'content-type': 'application/json', 'x-zinor-timestamp': String(ts), 'x-zinor-signature': sig }, body })).json();
};

test('إدارة المتاجر: General Products + متجر متخصّص، والموظف ما يقدرش يزيد متجر', async () => {
  const list = await ok('GET', '/api/shops');
  assert.equal(list.shops[0].name, 'General Products');
  const r = await ok('POST', '/api/shops', { body: { name: 'Beauty Corner', niche: 'مستحضرات التجميل', call_number: '+21321000002', wa_phone_number_id: 'PN-BEAUTY' } });
  B = r.shop.id;
  assert.equal(r.shop.slug, 'beauty-corner');
  assert.equal((await req('POST', '/api/shops', { body: { name: 'X' }, ck: agent })).status, 403);
  assert.equal((await req('POST', '/api/shops', { body: { name: 'Y', wa_phone_number_id: 'PN-BEAUTY' } })).status, 409, 'رقم واتساب ما يتربطش بجوج متاجر');
  await ok('PUT', '/api/shops/1', { body: { call_number: '+21321000001', wa_phone_number_id: 'PN-GENERAL' } });
});

test('المنتجات: نفس SKU في متجرين بلا دمج، وكل متجر يشوف منتجاتو برك', async () => {
  const p = (await ok('POST', '/api/products', { shop: B, body: { sku: 'ZN-OUD-01', name: 'سيروم فيتامين C', price: 2500, stock: 10 } })).product;
  assert.equal(p.shop_id, B);
  assert.equal((await req('POST', '/api/products', { shop: B, body: { sku: 'ZN-OUD-01', name: 'dup', price: 1 } })).status, 409);
  const a = (await ok('GET', '/api/products', { shop: 1 })).products, b = (await ok('GET', '/api/products', { shop: B })).products;
  assert.equal(a.length, 5);
  assert.deepEqual(b.map((x) => x.name), ['سيروم فيتامين C']);
  assert.equal(a.find((x) => x.sku === 'ZN-OUD-01').price, 3200, 'منتج المتجر الأول ما تبدّلش');
  // تبديل id المنتج في الطلب ما يخلّيش نعدّلو منتج متجر آخر
  const foreign = a[0].id;
  assert.equal((await req('PUT', `/api/products/${foreign}`, { shop: B, body: { price: 1 } })).status, 404);
  assert.equal(db.get('SELECT price FROM products WHERE id=?', foreign).price, a[0].price);
});

test('طلب مستورد وقت اللوحة مفتوحة على المتجر الآخر يوصل لمتجرو الصحيح (حسب الحساب)', async () => {
  const acc = (await ok('POST', '/api/integrations/store', { shop: B, body: { code: 'woocommerce', label: 'Beauty Woo', mode: 'simulation', credentials: { webhook_secret: 'wsec' } } })).account;
  assert.equal(acc.shop_id, B);
  // الحساب ما يبانش في المتجر الأول، وما يقدرش يتعدّل منو
  assert.ok(!(await ok('GET', '/api/integrations/store', { shop: 1 })).accounts.some((x) => x.id === acc.id));
  assert.equal((await req('POST', `/api/integrations/store/${acc.id}/disable`, { shop: 1 })).status, 404);
  // webhook WooCommerce حقيقي (موقّع) — مع رأس متجر 1 كأن اللوحة مفتوحة عليه: يتجاهَل
  const payload = { id: 99001, number: '99001', total: '2500', billing: { first_name: 'Sara', last_name: 'B', phone: '0661999001', address_1: 'Cité 1', city: 'Kouba', state: 'DZ-16' }, shipping: {}, line_items: [{ sku: 'ZN-OUD-01', name: 'x', quantity: 1, price: 2500 }], shipping_lines: [{ method_title: 'Domicile', total: '0' }], payment_method: 'cod' };
  const raw = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', 'wsec').update(raw).digest('base64');
  const r = await fetch(`${base}/webhooks/stores/${acc.id}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-wc-webhook-signature': sig, 'x-zinor-shop': '1', cookie: admin }, body: raw });
  assert.equal(r.status, 200);
  const o = db.get("SELECT * FROM orders WHERE external_id='99001'");
  assert.equal(o.shop_id, B, 'الطلب في متجر الحساب');
  const items = db.all('SELECT * FROM order_items WHERE order_id=?', o.id);
  assert.equal(db.get('SELECT shop_id FROM products WHERE id=?', items[0].product_id).shop_id, B, 'SKU تربط بمنتج نفس المتجر (ماشي المتجر الأول)');
  assert.equal(o.total, 2500 + 500);
  assert.ok((await ok('GET', '/api/orders', { shop: B })).orders.some((x) => x.id === o.id));
  assert.ok(!(await ok('GET', '/api/orders', { shop: 1 })).orders.some((x) => x.id === o.id));
  // فلتر المصدر حسب الحساب الخارجي الفعلي
  const byAcc = (await ok('GET', `/api/orders?source=account:${acc.id}`, { shop: B })).orders;
  assert.deepEqual(byAcc.map((x) => x.id), [o.id]);
  // المحاكي ما يقدرش يستعمل حساب متجر آخر
  assert.equal((await req('POST', '/api/sim/store-order', { shop: 1, body: { account_id: acc.id, external_id: '5' } })).status, 404);
  globalThis.__orderB = o;
});

test('تبديل id الطلب في الرابط ولا في طلب API من المتجر الآخر: 404 والطلب ما يتبدّلش', async () => {
  const o = globalThis.__orderB;
  const before = JSON.stringify(db.get('SELECT * FROM orders WHERE id=?', o.id));
  for (const [m, u, body] of [
    ['GET', `/api/orders/${o.id}`], ['PUT', `/api/orders/${o.id}`, { customer_name: 'HACK' }], ['POST', `/api/orders/${o.id}/confirm`], ['POST', `/api/orders/${o.id}/cancel`, {}],
    ['POST', `/api/orders/${o.id}/dispatch`, {}], ['POST', `/api/orders/${o.id}/retry`, {}], ['POST', `/api/orders/${o.id}/call-now`], ['POST', `/api/orders/${o.id}/stop-calls`],
    ['POST', `/api/orders/${o.id}/handoff`], ['POST', `/api/orders/${o.id}/send-confirmation`],
  ]) {
    const r = await req(m, u, { shop: 1, body });
    assert.ok([404, 400, 409].includes(r.status) && r.status !== 200, `${m} ${u} → ${r.status}`);
  }
  assert.equal(JSON.stringify(db.get('SELECT * FROM orders WHERE id=?', o.id)), before, 'الطلب كيما هو');
  assert.equal((await ok('GET', `/api/orders/${o.id}`, { shop: B })).order.id, o.id);
});

test('العملاء والمحادثات: نفس الرقم في متجرين = سجلات مستقلة، والمحادثة ما تتقراش من متجر آخر', async () => {
  const wa = '0550777001';
  await ok('POST', '/api/sim/whatsapp', { shop: 1, body: { from: wa, text: 'salam ch7al livraison l Blida' } });
  await ok('POST', '/api/sim/whatsapp', { shop: B, body: { from: wa, text: 'salam ch7al livraison l Oran' } });
  const cs = db.all("SELECT * FROM customers WHERE wa_phone='213550777001' ORDER BY shop_id");
  assert.deepEqual(cs.map((c) => c.shop_id), [1, B]);
  const c1 = (await ok('GET', '/api/customers', { shop: 1 })).customers.filter((c) => c.wa_phone === '213550777001');
  assert.equal(c1.length, 1);
  assert.equal(c1[0].shop_id, 1);
  const convB = db.get("SELECT * FROM conversations WHERE wa_phone='213550777001' AND shop_id=?", B);
  assert.equal((await req('GET', `/api/conversations/${convB.id}`, { shop: 1 })).status, 404);
  assert.equal((await req('POST', `/api/conversations/${convB.id}/takeover`, { shop: 1 })).status, 404);
  assert.notEqual((await req('POST', `/api/conversations/${convB.id}/reply`, { shop: 1, body: { text: 'x' } })).status, 200);
  assert.ok(!(await ok('GET', '/api/conversations', { shop: 1 })).conversations.some((c) => c.id === convB.id));
  // الذكاء الاصطناعي ما يبيعش منتج متجر آخر: في Beauty يلقى السيروم، ماشي العطر
  const r = await ok('POST', '/api/sim/whatsapp', { shop: B, body: { from: wa, text: 'ch7al parfum oud?' } });
  assert.doesNotMatch(r.messages.at(-1).body, /3200|Oud Royal/);
});

test('واتساب الحقيقي يتوجّه بـ phone_number_id؛ رقم غير مربوط → للمراجعة بلا تخمين', async () => {
  const hook = (pnid, from) => fetch(`${base}/webhooks/whatsapp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: pnid }, contacts: [{ wa_id: from }], messages: [{ from, id: `w-${pnid}-${from}`, type: 'text', text: { body: 'salam' } }] } }] }] }) });
  await hook('PN-BEAUTY', '213550888001');
  assert.equal(db.get("SELECT shop_id FROM conversations WHERE wa_phone='213550888001'").shop_id, B);
  await hook('PN-UNKNOWN', '213550888002');
  assert.equal(db.get("SELECT COUNT(*) n FROM conversations WHERE wa_phone='213550888002'").n, 0, 'ما تخلقت حتى محادثة');
  const un = (await ok('GET', '/api/unrouted')).events;
  assert.ok(un.some((e) => e.source === 'whatsapp' && /PN-UNKNOWN/.test(e.reason)));
});

test('حساب خارجي ماهوش مربوط بمتجر: رفض برسالة واضحة + للمراجعة، بلا طلب', async () => {
  const id = db.insert('store_accounts', { platform: 'shopify', label: 'Shopify يتيم', mode: 'simulation', status: 'simulation', credentials: null });
  const r = await fetch(`${base}/webhooks/stores/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 55501, line_items: [] }) });
  const d = await r.json();
  assert.equal(r.status, 409);
  assert.match(d.error, /ماهوش مربوط بحتى متجر/);
  assert.equal(db.get("SELECT COUNT(*) n FROM orders WHERE external_id='55501'").n, 0);
  assert.ok(db.get("SELECT 1 FROM unrouted_events WHERE ref=?", `store_account:${id}`));
});

test('إعدادات واتساب والمكالمات لكل متجر: Puck و n8n يستعملو إعدادات المتجر صاحب الطلب', async () => {
  const s1 = (await ok('GET', '/api/calls/config', { shop: 1 })).settings;
  const sB = (await ok('GET', '/api/calls/config', { shop: B })).settings;
  await ok('PUT', '/api/settings/calls', { shop: B, body: { ...sB, real_calls_enabled: true, test_only_owner: true, owner_phone: '0661999002', modes: { ...sB.modes, woocommerce: 'call' },
    voice: { ...sB.voice, outbound: 'sb:Puck', inbound: 'sb:Puck' }, scripts: { outbound_opening: 'سلام، معاك Beauty Corner. عيّطنالك على الكوموند.', inbound_opening: 'سلام، Beauty Corner معاك.' } } });
  assert.equal((await ok('GET', '/api/calls/config', { shop: 1 })).settings.voice.outbound, s1.voice.outbound, 'المتجر الأول ما تبدّلش');
  assert.equal((await ok('GET', '/api/calls/config', { shop: 1 })).settings.real_calls_enabled, false);
  // طلب Beauty → مكالمة حقيقية عبر n8n (رقم صاحب المتجر في وضع التجربة) بإعدادات Beauty
  setClock(new Date('2026-11-26T11:00:00+01:00'));
  const acc = (await ok('GET', '/api/integrations/store', { shop: B })).accounts[0];
  const o = (await ok('POST', '/api/sim/store-order', { shop: B, body: { account_id: acc.id, product_id: (await ok('GET', '/api/products', { shop: B })).products[0].id, wilaya_code: 16, commune: 'Kouba', phone: '0661999002', external_id: '99002' } })).order;
  assert.equal(o.shop_id, B);
  await ok('POST', '/api/sim/calls/run-due', { shop: 1, body: { now: '2026-11-26T11:00:00+01:00' } }); // حتى من المتجر الآخر، المحاولة تخدم بإعدادات متجرها
  const hit = n8nHits.at(-1);
  assert.equal(hit.shop_id, B, 'n8n يعرف المتجر');
  assert.equal(hit.from, '+21321000002', 'يعيّط من رقم Beauty');
  assert.equal(hit.to, '+213661999002');
  const call = db.get('SELECT * FROM calls WHERE order_id=?', o.id);
  assert.equal(call.shop_id, B);
  const tw = await signedTurn({ call_id: call.id, answered_by: 'human' });
  assert.match(tw.twiml, /بوتي كورنر/, 'افتتاحية Beauty بالنص المخصّص للصوت (Puck بلا مفتاح SpyBox → يرجع لـ <Say> بنفس النص)');
  // المكالمة ما تتقراش من المتجر الأول
  assert.equal((await req('GET', `/api/calls/${call.id}`, { shop: 1 })).status, 404);
  assert.notEqual((await req('POST', `/api/sim/calls/${call.id}/say`, { shop: 1, body: { text: 'ايه' } })).status, 200);
  // المكالمة الواردة لرقم Beauty → Beauty، ولرقم غير مربوط → للمراجعة
  const inB = await signedTurn({ direction: 'inbound', from: '+213661999002', to: '+21321000002', provider_call_id: 'CA-in-b' });
  assert.equal(inB.shop_id, B);
  assert.match(inB.twiml, /بوتي كورنر معاك/);
  const inX = await signedTurn({ direction: 'inbound', from: '+213661999003', to: '+21329999999', provider_call_id: 'CA-in-x' });
  assert.equal(inX.unrouted, true);
  await ok('PUT', '/api/settings/calls', { shop: B, body: { ...(await ok('GET', '/api/calls/config', { shop: B })).settings, real_calls_enabled: false } });
});

test('الشحن والروتور والرئيسية مفلترين بالمتجر', async () => {
  const o = globalThis.__orderB;
  await ok('POST', `/api/orders/${o.id}/confirm`, { shop: B });
  const d = await ok('POST', `/api/orders/${o.id}/dispatch`, { shop: B, body: {} });
  assert.ok(d.ok);
  const ship = db.get("SELECT * FROM shipments WHERE order_id=? AND kind='outbound'", o.id);
  assert.equal((await req('POST', `/api/shipments/${ship.id}/simulate`, { shop: 1, body: { status: 'delivered' } })).status, 404);
  assert.ok(!(await ok('GET', '/api/shipments?filter=all', { shop: 1 })).shipments.some((s) => s.id === ship.id));
  assert.ok((await ok('GET', '/api/shipments?filter=all', { shop: B })).shipments.some((s) => s.id === ship.id));
  const k1 = (await ok('GET', '/api/dashboard', { shop: 1 })).kpis, kB = (await ok('GET', '/api/dashboard', { shop: B })).kpis;
  assert.equal(kB.shipped, 1);
  assert.ok(k1.delivered >= 1 && kB.delivered === 0);
  // الموظف ما يشوفش البيانات غير المنسوبة
  assert.equal((await req('GET', '/api/orders', { shop: 'unassigned', ck: agent })).status, 403);
});

test('ترقية قاعدة قديمة (1b794f5): نسخة احتياطية، بلا ضياع، البيانات القديمة غير منسوبة، والنقل غير بالربط المعروف', async () => {
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'zinor-mig-'));
  const file = path.join(d2, 'zinor.db');
  fs.copyFileSync(new URL('./fixtures/pre-shops-1b794f5.db', import.meta.url), file);
  const { DatabaseSync } = await import('node:sqlite');
  const old = new DatabaseSync(file, { readOnly: true });
  const count = (t) => old.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
  const beforeCounts = Object.fromEntries(['orders', 'products', 'customers', 'conversations', 'messages', 'order_items', 'shipments'].map((t) => [t, count(t)]));
  old.close();
  const { openDb } = dbm;
  const mdb = openDb(file); // ⚠️ يبدّل db العام مؤقتاً
  try {
    assert.ok(mdb.lastBackup && fs.existsSync(mdb.lastBackup), 'نسخة احتياطية قبل الترقية');
    assert.equal(mdb.migrated.length, 3);
    for (const [t, n] of Object.entries(beforeCounts)) assert.equal(mdb.get(`SELECT COUNT(*) n FROM ${t}`).n, n, `${t} ما ضاعش`);
    assert.equal(mdb.get('SELECT COUNT(*) n FROM orders WHERE shop_id IS NOT NULL').n, 0, 'ما توزّع حتى طلب عشوائياً');
    assert.equal(mdb.get('PRAGMA integrity_check').integrity_check, 'ok');
    // المشرف يزيد متجر ويربط حساب WooCommerce القديم (#2): طلباتو برك تتنقل
    const shopId = mdb.insert('shops', { name: 'General Products', slug: 'gp' });
    const out = mdb.tx(() => {
      mdb.run('UPDATE store_accounts SET shop_id=? WHERE id=2', shopId);
      return mdb.run('UPDATE orders SET shop_id=? WHERE store_account_id=2 AND shop_id IS NULL', shopId).changes;
    });
    assert.equal(out, 2);
    assert.equal(mdb.get('SELECT COUNT(*) n FROM orders WHERE shop_id IS NULL').n, beforeCounts.orders - 2, 'طلبات Shopify وواتساب والقديمة يبقاو غير منسوبين');
  } finally { mdb.close(); openDb(process.env.DB_PATH); db = dbm.db; fs.rmSync(d2, { recursive: true, force: true }); }
});

test('ترقية + لوحة التحكم: «غير منسوب» يبيّن القديم، وربط الحساب ينقل طلباتو وعملاؤو غير إذا الربط واضح', async () => {
  // نخدمو على نسخة من الـfixture عبر خادم ثاني
  const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'zinor-mig2-'));
  fs.copyFileSync(new URL('./fixtures/pre-shops-1b794f5.db', import.meta.url), path.join(d3, 'zinor.db'));
  const { spawn } = await import('node:child_process');
  const port = 30000 + Math.floor(Math.random() * 20000);
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', new URL('../server/index.js', import.meta.url).pathname], {
    env: { ...process.env, PORT: String(port), DB_PATH: path.join(d3, 'zinor.db'), APP_SECRET_KEY: 'e'.repeat(64) }, stdio: 'ignore',
  });
  try {
    const b2 = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 50; i++) { try { if ((await fetch(b2 + '/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
    const ck = (await fetch(b2 + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@zinor.local', password: 'admin12345' }) })).headers.get('set-cookie').split(';')[0];
    const call = async (m, u, body, shop) => (await fetch(b2 + u, { method: m, headers: { cookie: ck, 'content-type': 'application/json', ...(shop != null ? { 'x-zinor-shop': String(shop) } : {}) }, body: body ? JSON.stringify(body) : undefined })).json();
    const shops = await call('GET', '/api/shops');
    assert.equal(shops.shops.length, 0, 'ما تخلق حتى متجر وحدو');
    assert.equal(shops.unassigned.orders, 16);
    assert.equal((await call('GET', '/api/orders', null, 'unassigned')).orders.length, 16, 'القديم ظاهر في «غير منسوب»');
    const gp = (await call('POST', '/api/shops', { name: 'General Products', niche: 'منتجات متنوعة' })).shop;
    // طلب Woo جديد قبل الربط → مرفوض للمراجعة
    const rej = await fetch(`${b2}/webhooks/stores/2`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 7100, line_items: [] }) });
    assert.equal(rej.status, 409);
    const moved = (await call('POST', '/api/integrations/store/2/assign', { shop_id: gp.id })).moved;
    assert.equal(moved.orders, 2, 'طلبات WooCommerce القديمة تتنقل');
    assert.equal(moved.customers, 1, 'الزبون اللي كل طلباتو Woo يتنقل');
    const gpOrders = (await call('GET', '/api/orders', null, gp.id)).orders;
    assert.deepEqual(gpOrders.map((o) => o.external_id).sort(), ['7002', '7003']);
    const un = await call('GET', '/api/shops');
    assert.equal(un.unassigned.orders, 14, 'Shopify وواتساب والقديمة يبقاو غير منسوبين');
    assert.ok(un.unassigned.products >= 1, 'منتج مستعمل في طلبات غير منسوبة ما يتنقلش وحدو');
  } finally { child.kill(); fs.rmSync(d3, { recursive: true, force: true }); }
});

test('وضع المراجعة (ZINOR_REVIEW_MODE=1): نسخة من القاعدة بلا حتى إرسال حقيقي، و DB_PATH يغلب على .env', async () => {
  const d4 = fs.mkdtempSync(path.join(os.tmpdir(), 'zinor-review-'));
  fs.copyFileSync(new URL('./fixtures/pre-shops-1b794f5.db', import.meta.url), path.join(d4, 'review.db'));
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(path.join(d4, 'review.db')); raw.exec("UPDATE carrier_accounts SET mode='live'; UPDATE store_accounts SET mode='live'"); raw.close();
  const { spawn } = await import('node:child_process');
  const port = 30000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, ZINOR_REVIEW_MODE: '1', PORT: String(port), DB_PATH: path.join(d4, 'review.db'), APP_SECRET_KEY: 'e'.repeat(64),
    WA_ACCESS_TOKEN: 'real-token', WA_PHONE_NUMBER_ID: '123', SPYBOX_API_KEY: 'sbx_live_real', ANTHROPIC_API_KEY: 'sk-real', N8N_CALL_START_URL: 'https://n8n.example/x', N8N_CALL_TURN_URL: 'https://n8n.example/t' };
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', new URL('../server/index.js', import.meta.url).pathname], { env, stdio: 'ignore' });
  try {
    const b2 = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 50; i++) { try { if ((await fetch(b2 + '/health')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
    const ck = (await fetch(b2 + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@zinor.local', password: 'admin12345' }) })).headers.get('set-cookie').split(';')[0];
    const get = async (u, shop) => (await fetch(b2 + u, { headers: { cookie: ck, ...(shop ? { 'x-zinor-shop': shop } : {}) } })).json();
    const m = await get('/api/meta');
    assert.equal(m.reviewMode, true);
    assert.equal(m.engine.whatsapp, 'simulation', 'واتساب ما يبعثش حقيقي');
    assert.equal(m.engine.ai, 'mock', 'Claude ما يتخلّصش');
    assert.equal((await get('/api/voices/spybox')).configured, false, 'SpyBox مطفي');
    assert.ok((await get('/api/integrations/carrier', 'unassigned')).accounts.every((a) => a.mode === 'simulation'), 'شركات التوصيل بالمحاكاة');
    assert.ok((await get('/api/integrations/store', 'unassigned')).accounts.every((a) => a.mode === 'simulation'), 'المتاجر بالمحاكاة');
    assert.ok(fs.readdirSync(path.join(d4, 'backups')).some((f) => f.includes('pre-shops')), 'النسخة تاع المراجعة عندها نسخة احتياطية');
  } finally { child.kill(); fs.rmSync(d4, { recursive: true, force: true }); }
});
