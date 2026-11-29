// المتجر الحالي (Zinor متعدد المتاجر). كل قراءة/كتابة على المنتجات، الطلبات، العملاء، المحادثات والمكالمات تتفلتر بيه.
//   shopId = رقم → متجر · null → «غير منسوب» (بيانات قديمة، للمشرف) · undefined → كود نظام بلا سياق
import { AsyncLocalStorage } from 'node:async_hooks';
import { db } from './db.js';

const als = new AsyncLocalStorage();
export const runInShop = (shopId, fn) => als.run({ shopId: shopId ?? null }, fn);
export const currentShopId = () => als.getStore()?.shopId;
export const hasShopContext = () => als.getStore() !== undefined;

export function requireShop() {
  const id = currentShopId();
  if (id == null) { const e = new Error('لازم تختار متجر (البيانات غير المنسوبة للقراءة والنقل برك)'); e.status = 400; throw e; }
  return id;
}
// شرط SQL: "col IS ?" يخدم مع رقم ومع NULL (غير منسوب). بلا سياق → بلا فلترة (كود النظام)
export function shopWhere(col = 'shop_id') {
  if (!hasShopContext()) return { sql: '1=1', params: [] };
  return { sql: `${col} IS ?`, params: [currentShopId()] };
}
export const inCurrentShop = (row) => !hasShopContext() || (row && (row.shop_id ?? null) === currentShopId());

export const listShops = (all = false) => db.all(`SELECT * FROM shops ${all ? '' : 'WHERE active=1'} ORDER BY id`);
export const getShop = (id) => (id == null ? null : db.get('SELECT * FROM shops WHERE id=?', Number(id)));
export const shopByWaNumber = (pnid) => (pnid ? db.get('SELECT * FROM shops WHERE wa_phone_number_id=? AND active=1', String(pnid)) : null);
export function shopByCallNumber(num) {
  const d = String(num || '').replace(/\D/g, '');
  if (!d) return null;
  return db.all('SELECT * FROM shops WHERE call_number IS NOT NULL AND active=1').find((s) => String(s.call_number).replace(/\D/g, '') === d) || null;
}
export const defaultShop = () => db.get('SELECT * FROM shops WHERE active=1 ORDER BY id LIMIT 1');

// حدث خارجي ما عرفناش متجرو → للمراجعة، بلا تخمين
export function recordUnrouted(source, reason, payload, ref = null) {
  db.run('INSERT INTO unrouted_events(source, reason, ref, payload) VALUES(?,?,?,?)', source, reason, ref, JSON.stringify(payload ?? null).slice(0, 20000));
}
