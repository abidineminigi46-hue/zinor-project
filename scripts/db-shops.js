// أداة ترقية قاعدة البيانات لتعدد المتاجر — بلا ما تمسّ القاعدة الحقيقية إلا بأمر صريح
//   npm run db:check    → يجرّب الترقية على نسخة مؤقتة ويورّي التقرير (القاعدة الحقيقية ما تتبدّلش)
//   npm run db:backup   → نسخة احتياطية متناسقة في data/backups
//   npm run db:restore -- <ملف النسخة>  → رجوع (السيرفر لازم يكون مطفي)
// القاعدة: DB_PATH من .env (ولا --db <path>). ما يطبع حتى مفتاح.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const { config } = await import('../server/config.js');
const dbFile = path.resolve(opt('--db') || config.dbPath);
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupsDir = path.join(path.dirname(dbFile), 'backups');

function snapshot(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const d = new DatabaseSync(src, { readOnly: true });
  d.exec(`VACUUM INTO '${dst.replace(/'/g, "''")}'`);
  d.close();
  return dst;
}
const counts = (d) => Object.fromEntries(['orders', 'products', 'customers', 'conversations', 'messages', 'order_items', 'shipments', 'returns', 'calls', 'store_accounts']
  .map((t) => { try { return [t, d.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n]; } catch { return [t, null]; } }));

if (!fs.existsSync(dbFile) && cmd !== 'help') { console.error(`❌ القاعدة ما كانتش: ${dbFile}`); process.exit(1); }

if (cmd === 'check') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zinor-check-'));
  const copy = snapshot(dbFile, path.join(tmp, 'zinor.db'));
  const before = counts(new DatabaseSync(copy, { readOnly: true }));
  const { openDb } = await import('../server/db.js');
  const d = openDb(copy);
  const after = counts(d.raw);
  const bad = Object.keys(before).filter((k) => before[k] !== after[k]);
  console.log(`\n📋 تجربة الترقية على نسخة مؤقتة (القاعدة الحقيقية ما تبدّلتش)\n   القاعدة: ${dbFile}`);
  console.log(`   ترقيات: ${d.migrated.length ? '\n   - ' + d.migrated.join('\n   - ') : 'ما يلزم والو (مرقّاة من قبل)'}`);
  console.log('   الأعداد قبل/بعد:', Object.entries(after).map(([k, v]) => `${k}=${before[k]}→${v}`).join('، '));
  console.log(`   integrity_check: ${d.get('PRAGMA integrity_check').integrity_check} · foreign_key_check: ${d.all('PRAGMA foreign_key_check').length} مشكل`);
  const un = d.get('SELECT (SELECT COUNT(*) FROM orders WHERE shop_id IS NULL) o, (SELECT COUNT(*) FROM products WHERE shop_id IS NULL) p, (SELECT COUNT(*) FROM customers WHERE shop_id IS NULL) c');
  console.log(`   غير منسوب بعد الترقية: ${un.o} طلب، ${un.p} منتج، ${un.c} عميل (ما يتوزّعوش وحدهم)`);
  for (const a of d.all('SELECT a.id, a.platform, a.label, a.shop_id, (SELECT COUNT(*) FROM orders o WHERE o.store_account_id=a.id) n FROM store_accounts a WHERE a.deleted_at IS NULL'))
    console.log(`   حساب #${a.id} ${a.platform} «${a.label}»: ${a.n} طلب — ${a.shop_id == null ? 'يتربط بمتجر من صفحة «المتاجر» (وطلباتو تتنقل معاه)' : `مربوط بمتجر #${a.shop_id}`}`);
  d.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(bad.length ? `\n❌ اختلاف في: ${bad.join(', ')} — ما تطبّقش الترقية` : '\n✅ الترقية سليمة على النسخة المؤقتة\n');
  process.exit(bad.length ? 1 : 0);
} else if (cmd === 'backup') {
  const out = snapshot(dbFile, path.join(backupsDir, `${path.basename(dbFile, '.db')}-manual-${stamp()}.db`));
  console.log(`✅ نسخة احتياطية: ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
} else if (cmd === 'restore') {
  const from = path.resolve(args[1] || '');
  if (!args[1] || !fs.existsSync(from)) { console.error('❌ حدّد ملف النسخة: npm run db:restore -- data/backups/<ملف>.db'); process.exit(1); }
  if (!args.includes('--yes')) { console.error(`⚠️ هاذا يرجّع القاعدة ${dbFile} للنسخة ${from}.\n   طفّي السيرفر (Ctrl+C في نافذة npm start) وعاود الأمر مع --yes`); process.exit(1); }
  const safety = snapshot(dbFile, path.join(backupsDir, `${path.basename(dbFile, '.db')}-before-restore-${stamp()}.db`));
  for (const ext of ['-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true });
  fs.copyFileSync(from, dbFile);
  console.log(`✅ رجعت القاعدة للنسخة ${path.basename(from)}\n   (الحالة اللي كانت قبل الرجوع محفوظة في ${safety})`);
} else {
  console.log('الأوامر: npm run db:check · npm run db:backup · npm run db:restore -- <ملف> --yes');
}
