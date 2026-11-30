import { jakartaDateKeyFromCreatedAt } from "./dailyJobDate";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Tanggal order (YYYY-MM-DD) untuk filter & trend: pakai order_date; bila formatnya lain/kosong, pakai tanggal input (created_at).
export function orderDateKey(o: { order_date?: string; created_at?: string }): string {
  const d = String(o.order_date || "").trim();
  return ISO.test(d) ? d : jakartaDateKeyFromCreatedAt(o.created_at);
}

// Batas inklusif; parameter kosong / tidak valid diabaikan. Order tanpa tanggal hanya ikut bila tidak ada filter.
export function dateRange(from: string | null, to: string | null) {
  const clean = (v: string | null) => (v && ISO.test(v.trim()) ? v.trim() : "");
  let a = clean(from), b = clean(to);
  if (a && b && a > b) [a, b] = [b, a]; // terbalik → ditukar
  const active = !!(a || b);
  const includes = (key: string) => !active || (!!key && (!a || key >= a) && (!b || key <= b));
  return { from: a, to: b, active, includes };
}
