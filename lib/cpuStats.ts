// Pencatat waktu CPU per API, untuk mencari pemboros Fluid Active CPU di Vercel (riwayat log Hobby cepat hilang).
// Angka dikumpulkan di memori instance lalu ditulis ringkas ke tabel Neon `api_cpu_stats` (per hari WIB per route),
// paling cepat tiap 20 panggilan / 60 detik, sesudah balasan terkirim. Laporan: `npx tsx scripts/cpu-report.ts`.
// Hanya aktif di Vercel; matikan dengan env CPU_STATS=off. Paket Neon dimuat dinamis (file ini dipakai semua route).
import { after } from "next/server";

export const BOOT_LABEL = "(awal instance)"; // CPU sebelum request pertama: menyalakan fungsi & memuat modul
const FLUSH_CALLS = 20;
const FLUSH_MS = 60_000;

export interface RouteStat { calls: number; cpu_ms: number; max_ms: number }

const enabled = () => !!process.env.VERCEL && process.env.CPU_STATS !== "off";
const cpuNow = () => {
  const u = process.cpuUsage();
  return (u.user + u.system) / 1000;
};

// CPU proses dipakai bersama oleh request yang berjalan serentak → selisihnya dibagi rata ke yang sedang aktif.
const active = new Set<{ cpu: number }>();
let last = 0;
function share() {
  const now = cpuNow();
  if (active.size) {
    const part = (now - last) / active.size;
    active.forEach((r) => { r.cpu += part; });
  }
  last = now;
}

let pending = new Map<string, RouteStat>();
let pendingCalls = 0;
let lastFlush = Date.now();
let booted = false;

function add(route: string, cpu: number) {
  const s = pending.get(route) || { calls: 0, cpu_ms: 0, max_ms: 0 };
  s.calls += 1;
  s.cpu_ms += cpu;
  s.max_ms = Math.max(s.max_ms, cpu);
  pending.set(route, s);
  pendingCalls += 1;
}

/** Ambil & kosongkan angka yang terkumpul. */
export function drainCpuStats(): [string, RouteStat][] {
  const out = Array.from(pending);
  pending = new Map();
  pendingCalls = 0;
  lastFlush = Date.now();
  return out;
}

async function flush(rows: [string, RouteStat][]) {
  try {
    const { dbMarkedDown } = await import("./usersFallback");
    if (dbMarkedDown()) return;
    const { sql, ensureOnce } = await import("./neon");
    await ensureOnce("api_cpu", "v1", async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS api_cpu_stats (
          day DATE NOT NULL,
          route TEXT NOT NULL,
          calls INTEGER NOT NULL DEFAULT 0,
          cpu_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
          max_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
          PRIMARY KEY (day, route)
        )
      `;
    });
    const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    await sql`
      INSERT INTO api_cpu_stats (day, route, calls, cpu_ms, max_ms)
      SELECT ${day}::date, * FROM unnest(
        ${rows.map((r) => r[0])}::text[], ${rows.map((r) => r[1].calls)}::int[],
        ${rows.map((r) => r[1].cpu_ms)}::float8[], ${rows.map((r) => r[1].max_ms)}::float8[]
      )
      ON CONFLICT (day, route) DO UPDATE SET
        calls = api_cpu_stats.calls + EXCLUDED.calls,
        cpu_ms = api_cpu_stats.cpu_ms + EXCLUDED.cpu_ms,
        max_ms = GREATEST(api_cpu_stats.max_ms, EXCLUDED.max_ms)
    `;
  } catch (e) {
    console.warn("cpuStats: gagal menyimpan", (e as Error).message); // pencatat tidak boleh mengganggu aplikasi
  }
}

function maybeFlush() {
  if (!pendingCalls || (pendingCalls < FLUSH_CALLS && Date.now() - lastFlush < FLUSH_MS)) return;
  const rows = drainCpuStats();
  try {
    after(() => flush(rows)); // dijalankan setelah balasan terkirim
  } catch {
    void flush(rows);
  }
}

/** Bungkus route handler / proxy supaya waktu CPU-nya tercatat dengan label `route`. */
export function timed<A extends unknown[], R>(route: string, handler: (...args: A) => R) {
  return async (...args: A): Promise<Awaited<R>> => {
    if (!enabled()) return await handler(...args);
    if (!booted) {
      booted = true;
      add(BOOT_LABEL, cpuNow());
    }
    share();
    const req = { cpu: 0 };
    active.add(req);
    try {
      return await handler(...args);
    } finally {
      share();
      active.delete(req);
      add(route, req.cpu);
      maybeFlush();
    }
  };
}
