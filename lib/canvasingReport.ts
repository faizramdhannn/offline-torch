import type { Canvasing } from "@/types";

// Analisis laporan Canvasing (murni, tanpa DB) — dipakai ReportView untuk grafik & kalimat insight.
// Status dikelompokkan jadi 3 supaya cerita mudah dibaca: Deal (berhasil), Pipeline (masih jalan), Gugur (Reject/Cancel).
export const PIPELINE_STATUSES = ["Interested", "Document Submitted", "Waiting Approval", "Follow Up"];
export const LOST_STATUSES = ["Reject", "Cancel"];

export interface Tally { total: number; deal: number; pipeline: number; lost: number; rate: number }
export interface WeekPoint extends Tally { weekStart: string; label: string }
export interface NamedTally extends Tally { name: string }

export function tally(rows: Canvasing[]): Tally {
  let deal = 0, pipeline = 0, lost = 0;
  for (const r of rows) {
    if (r.result_status === "Deal") deal++;
    else if (PIPELINE_STATUSES.includes(r.result_status)) pipeline++;
    else if (LOST_STATUSES.includes(r.result_status)) lost++;
  }
  const total = rows.length;
  return { total, deal, pipeline, lost, rate: total ? Math.round((deal / total) * 1000) / 10 : 0 };
}

/** Tanggal kunjungan sebagai YYYY-MM-DD (kolom visit_at dari <input type="date">), atau null bila tak terbaca. */
export function visitDate(v: string | undefined | null): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Senin pada minggu tanggal itu (minggu bisnis Senin–Minggu). */
export function weekStartISO(iso: string): string {
  const dow = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7; // Senin = 0
  return addDays(iso, -dow);
}

const fmtShort = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));

/** Tren mingguan; minggu tanpa kunjungan di antara minggu pertama dan terakhir tetap muncul (nol) supaya garis tidak "melompat". */
export function buildWeekly(rows: Canvasing[]): WeekPoint[] {
  const byWeek = new Map<string, Canvasing[]>();
  for (const r of rows) {
    const d = visitDate(r.visit_at);
    if (!d) continue;
    const w = weekStartISO(d);
    (byWeek.get(w) ?? byWeek.set(w, []).get(w)!).push(r);
  }
  if (byWeek.size === 0) return [];
  const keys = [...byWeek.keys()].sort();
  const out: WeekPoint[] = [];
  for (let w = keys[0]; w <= keys[keys.length - 1]; w = addDays(w, 7)) {
    out.push({ weekStart: w, label: fmtShort(w), ...tally(byWeek.get(w) ?? []) });
  }
  return out;
}

export function groupBy(rows: Canvasing[], key: keyof Canvasing, label: (s: string) => string = (s) => s, topN = 0): NamedTally[] {
  const m = new Map<string, Canvasing[]>();
  for (const r of rows) {
    const k = String(r[key] ?? "").trim();
    if (!k) continue;
    (m.get(k) ?? m.set(k, []).get(k)!).push(r);
  }
  const list = [...m.entries()].map(([k, v]) => ({ name: label(k), ...tally(v) })).sort((a, b) => b.total - a.total || b.deal - a.deal);
  return topN ? list.slice(0, topN) : list;
}

const pct = (n: number) => `${String(n).replace(".", ",")}%`;

/** Kalimat insight otomatis (maks 5) — urut dari yang paling penting. `minSample` = syarat minimal kunjungan agar win rate dibandingkan. */
export function buildInsights(rows: Canvasing[], opts: { weekly: WeekPoint[]; stores: NamedTally[]; categories: NamedTally[]; canvassers: NamedTally[]; minSample?: number }): string[] {
  const { weekly, stores, categories, canvassers, minSample = 3 } = opts;
  const t = tally(rows);
  if (!t.total) return [];
  const out: string[] = [];
  out.push(`Dari ${t.total} kunjungan, ${t.deal} berhasil Deal (win rate ${pct(t.rate)}).`);
  if (weekly.length >= 2) {
    const last = weekly[weekly.length - 1], prev = weekly[weekly.length - 2];
    if (prev.total > 0) {
      const ch = Math.round(((last.total - prev.total) / prev.total) * 100);
      const dir = ch > 0 ? `naik ${ch}%` : ch < 0 ? `turun ${Math.abs(ch)}%` : "sama";
      out.push(`Minggu ${last.label}: ${last.total} kunjungan, ${dir} dibanding minggu sebelumnya (${prev.total}).`);
    }
  }
  const bestStore = [...stores].filter((s) => s.total >= minSample).sort((a, b) => b.rate - a.rate || b.deal - a.deal)[0];
  if (bestStore && bestStore.deal > 0 && stores.length > 1) out.push(`${bestStore.name} paling efektif: ${bestStore.deal} Deal dari ${bestStore.total} kunjungan (${pct(bestStore.rate)}).`);
  const bestCat = [...categories].filter((c) => c.total >= minSample).sort((a, b) => b.rate - a.rate || b.deal - a.deal)[0];
  if (bestCat && bestCat.deal > 0 && categories.length > 1) out.push(`Kategori ${bestCat.name} paling mudah ditutup: ${pct(bestCat.rate)} jadi Deal (${bestCat.deal}/${bestCat.total}).`);
  if (t.pipeline > 0) out.push(`${t.pipeline} prospek masih berjalan (Interested sampai Follow Up) dan perlu ditindaklanjuti.`);
  else if (canvassers[0]) out.push(`${canvassers[0].name} paling aktif dengan ${canvassers[0].total} kunjungan.`);
  return out.slice(0, 5);
}
