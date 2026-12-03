// Perhitungan report Survey Store. Murni (tanpa DB/Sheets) supaya aman diimpor klien & mudah dites.
import { parseIdDateTime } from "./idDate";

export type PeriodKey = "this_week" | "last_week" | "7d" | "this_month" | "last_month" | "custom";
export interface Range { from: string; to: string; prevFrom: string; prevTo: string }

/** traffic = pengunjung dari sheet channel_traffic; null = belum diisi (beda dengan 0). */
export interface VisitorRow { date: string; store: string; traffic: number }
export interface SurveyRow {
  id?: string; date?: string; created_at?: string; store_location?: string; customer_convert?: string;
  [key: string]: unknown;
}
export interface Day { date: string; traffic: number | null; survey: number; beli: number }
export interface Totals {
  traffic: number; survey: number; beli: number;
  /** survei pada (toko, hari) yang traffic-nya sudah diisi — pembilang rasio supaya adil */
  surveyMatched: number;
  /** jumlah (toko, hari) yang ada surveinya tetapi traffic belum diisi */
  missing: number;
}
export interface StoreStat extends Totals { store: string; days: Day[] }

const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => fromUtc(toUtc(iso) + n * 86_400_000);
export const todayWib = (now = new Date()) => fromUtc(now.getTime() + 7 * 3_600_000);

export function dayList(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
const monthEnd = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return fromUtc(Date.UTC(y, m, 0));
};

/** Rentang periode + periode pembanding. Periode berjalan dibandingkan sampai hari yang sama. */
export function periodRange(key: PeriodKey, today: string, custom?: { from: string; to: string }): Range {
  const monday = addDays(today, -((new Date(toUtc(today)).getUTCDay() + 6) % 7));
  if (key === "this_week") return { from: monday, to: addDays(monday, 6), prevFrom: addDays(monday, -7), prevTo: addDays(today, -7) };
  if (key === "last_week") return { from: addDays(monday, -7), to: addDays(monday, -1), prevFrom: addDays(monday, -14), prevTo: addDays(monday, -8) };
  if (key === "this_month") {
    const prevEnd = addDays(monthStart(today), -1);
    const sameDay = addDays(monthStart(prevEnd), Number(today.slice(8)) - 1);
    return { from: monthStart(today), to: monthEnd(today), prevFrom: monthStart(prevEnd), prevTo: sameDay < prevEnd ? sameDay : prevEnd };
  }
  if (key === "last_month") {
    const end = addDays(monthStart(today), -1);
    const prevEnd = addDays(monthStart(end), -1);
    return { from: monthStart(end), to: end, prevFrom: monthStart(prevEnd), prevTo: prevEnd };
  }
  let from = addDays(today, -6), to = today;
  if (key === "custom" && custom?.from && custom.to) [from, to] = [custom.from, custom.to].sort();
  const len = dayList(from, to).length;
  return { from, to, prevFrom: addDays(from, -len), prevTo: addDays(from, -1) };
}

/** Sheet channel_traffic: satu baris per tanggal ("1 April 2026"), satu kolom per toko. Sel kosong dilewati. */
export function parseVisitorSheet(rows: Record<string, unknown>[], from: string, to: string): { stores: string[]; rows: VisitorRow[] } {
  const stores = new Set<string>();
  const out: VisitorRow[] = [];
  for (const r of rows) {
    const t = parseIdDateTime(String(r.traffic_date ?? ""));
    if (!t) continue;
    const d = new Date(t);
    const date = fromUtc(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    for (const [col, raw] of Object.entries(r)) {
      const store = col.trim().toLowerCase();
      if (!store || store === "traffic_date" || store.startsWith("_")) continue;
      stores.add(store);
      if (date < from || date > to) continue;
      const text = String(raw ?? "").replace(/[.\s]/g, "");
      if (!/^\d+$/.test(text)) continue;
      out.push({ date, store, traffic: Number(text) });
    }
  }
  return { stores: [...stores].sort(), rows: out };
}

export const surveyDate = (r: SurveyRow) => String(r.date || r.created_at || "").slice(0, 10);
export const surveyStore = (r: SurveyRow) => String(r.store_location || "").trim().toLowerCase();

export function storeStats(surveys: SurveyRow[], visitors: VisitorRow[], stores: string[], from: string, to: string): StoreStat[] {
  const dates = dayList(from, to);
  return stores.map((store) => {
    const map = new Map<string, Day>(dates.map((date) => [date, { date, traffic: null, survey: 0, beli: 0 }]));
    for (const v of visitors) {
      const day = v.store === store ? map.get(v.date) : undefined;
      if (day) day.traffic = (day.traffic ?? 0) + v.traffic;
    }
    for (const s of surveys) {
      const day = surveyStore(s) === store ? map.get(surveyDate(s)) : undefined;
      if (!day) continue;
      day.survey++;
      if (s.customer_convert === "Beli") day.beli++;
    }
    const days = [...map.values()];
    return { store, days, ...totals(days) };
  });
}

function totals(days: Day[]): Totals {
  const t: Totals = { traffic: 0, survey: 0, beli: 0, surveyMatched: 0, missing: 0 };
  for (const d of days) {
    t.survey += d.survey;
    t.beli += d.beli;
    if (d.traffic === null) { if (d.survey) t.missing++; continue; }
    t.traffic += d.traffic;
    t.surveyMatched += d.survey;
  }
  return t;
}

export function sumStats(list: StoreStat[], from: string, to: string): Totals & { days: Day[] } {
  const days = dayList(from, to).map((date, i) => {
    const day: Day = { date, traffic: null, survey: 0, beli: 0 };
    for (const s of list) {
      const d = s.days[i];
      day.survey += d.survey;
      day.beli += d.beli;
      if (d.traffic !== null) day.traffic = (day.traffic ?? 0) + d.traffic;
    }
    return day;
  });
  const t: Totals = { traffic: 0, survey: 0, beli: 0, surveyMatched: 0, missing: 0 };
  for (const s of list) for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += s[k];
  return { ...t, days };
}

export const percent = (a: number, b: number): number | null => (b > 0 ? (a / b) * 100 : null);

export interface Group { name: string; total: number; beli: number }
/** Kelompokkan survei menurut satu kolom (baris kosong dilewati), terbanyak dulu. */
export function groupBy(rows: SurveyRow[], field: string): Group[] {
  const map = new Map<string, Group>();
  for (const r of rows) {
    const name = String(r[field] ?? "").trim();
    if (!name) continue;
    const g = map.get(name) ?? { name, total: 0, beli: 0 };
    g.total++;
    if (r.customer_convert === "Beli") g.beli++;
    map.set(name, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
