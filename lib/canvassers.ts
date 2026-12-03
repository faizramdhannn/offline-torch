// Nama canvasser: daftar Taft resmi (sheet Master_All_Taft) + penyeragaman isian lama yang diketik manual.
// Murni (aman diimpor klien). Nama yang tidak bisa dipastikan TIDAK ditebak — dibiarkan apa adanya.
import type { Canvasing } from "@/types";
import { tally, visitDate, type Tally } from "./canvasingReport";

export interface Taft { store: string; name: string }
export const MAX_CANVASSERS = 4;

// Salah ketik / panggilan yang pasti, yang tidak tertangkap oleh kecocokan awalan kata.
const ALIASES: Record<string, string> = { banu: "syubbanu", syubanu: "syubbanu", dzullka: "dzulka" };

// Panggilan yang hanya berlaku di satu toko (dikonfirmasi pemilik).
const STORE_ALIASES: Record<string, Record<string, string>> = { surabaya: { ocha: "bernicha" }, lampung: { nia: "kurnia" } };

export const cleanName = (s: string) => s.replace(/(\s+\.)+\s*$/, "").replace(/\s+/g, " ").trim();
export const taftStore = (s: string) => s.trim().toLowerCase().replace(/^torch\s+/, "");
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const wordsOf = (s: string) => s.toLowerCase().replace(/\./g, " ").split(/\s+/).filter(Boolean);

export const splitNames = (raw: string) => raw.split(/\s*(?:&|,|\+|\/|\bdan\b)\s*/i).map((s) => s.trim()).filter(Boolean);

function matchOne(words: string[], list: Taft[]): string | null {
  if (!words.some((w) => w.length >= 3)) return null;
  const hit = (pool: Taft[]) => {
    const names = new Set(pool.filter((t) => {
      const parts = wordsOf(t.name);
      return words.every((w) => {
        const q = ALIASES[w] ?? w;
        const i = parts.findIndex((p) => p.startsWith(q) || (q === "syubbanu" && p === q));
        if (i < 0) return false;
        parts.splice(i, 1);
        return true;
      });
    }).map((t) => t.name));
    return names.size === 1 ? [...names][0] : null;
  };
  return hit(list);
}

/** Satu isian kolom canvasser → daftar nama. Toko sendiri didahulukan, lalu seluruh toko (bantuan lintas toko). */
export function resolveCanvassers(raw: string, store: string, tafts: Taft[]): { name: string; known: boolean }[] {
  const own = tafts.filter((t) => t.store === taftStore(store));
  const local = STORE_ALIASES[taftStore(store)] ?? {};
  const find = (raw: string[]) => {
    const words = raw.map((w) => local[w] ?? w);
    return matchOne(words, own) ?? matchOne(words, tafts);
  };
  const out: { name: string; known: boolean }[] = [];
  for (const token of splitNames(raw || "")) {
    const words = wordsOf(token);
    const whole = find(words);
    // "NAIYA RIFAN" tanpa pemisah: dipecah hanya bila SETIAP kata menunjuk orang yang berbeda.
    const each = !whole && words.length > 1 ? words.map((w) => find([w])) : [];
    if (whole) out.push({ name: whole, known: true });
    else if (each.length && each.every(Boolean) && new Set(each).size === each.length) out.push(...each.map((n) => ({ name: n!, known: true })));
    else out.push({ name: titleCase(token), known: false });
  }
  return out.filter((x, i) => out.findIndex((y) => y.name === x.name) === i);
}

export const joinNames = (names: string[]) => names.join(" & ");
export const normalizeCanvasser = (raw: string, store: string, tafts: Taft[]) =>
  tafts.length ? joinNames(resolveCanvassers(raw, store, tafts).map((x) => x.name)) : raw;

export interface PersonStat extends Tally { name: string; stores: string[]; days: number; solo: number; team: number; known: boolean }

/** Peringkat per orang: kunjungan tim dihitung untuk SETIAP anggotanya. */
export function canvasserStats(rows: Canvasing[], tafts: Taft[]): PersonStat[] {
  const map = new Map<string, { rows: Canvasing[]; solo: number; known: boolean }>();
  for (const r of rows) {
    const people = resolveCanvassers(r.canvasser, r.store, tafts);
    for (const p of people) {
      const e = map.get(p.name) ?? { rows: [], solo: 0, known: p.known };
      e.rows.push(r);
      if (people.length === 1) e.solo++;
      map.set(p.name, e);
    }
  }
  return [...map.entries()].map(([name, e]) => ({
    name,
    known: e.known,
    stores: [...new Set(e.rows.map((r) => r.store))],
    days: new Set(e.rows.map((r) => visitDate(r.visit_at)).filter(Boolean)).size,
    solo: e.solo,
    team: e.rows.length - e.solo,
    ...tally(e.rows),
  })).sort((a, b) => b.total - a.total || b.deal - a.deal || b.days - a.days || a.name.localeCompare(b.name));
}

export interface StoreCanvassers extends Tally { store: string; people: PersonStat[] }

/** Per toko: total kunjungan toko (tiap kunjungan sekali) + jumlah per Taft. Taft toko tanpa kunjungan tetap muncul (0). */
export function storeCanvassers(rows: Canvasing[], tafts: Taft[]): StoreCanvassers[] {
  const byStore = new Map<string, Canvasing[]>();
  for (const r of rows) {
    const key = taftStore(r.store || "");
    if (key) (byStore.get(key) ?? byStore.set(key, []).get(key)!).push(r);
  }
  return [...byStore].map(([store, list]) => {
    const people = canvasserStats(list, tafts);
    for (const t of tafts) {
      if (t.store === store && !people.some((p) => p.name === t.name)) {
        people.push({ name: t.name, known: true, stores: [store], days: 0, solo: 0, team: 0, ...tally([]) });
      }
    }
    return { store, people, ...tally(list) };
  }).sort((a, b) => b.total - a.total || a.store.localeCompare(b.store));
}
