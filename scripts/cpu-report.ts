/**
 * Laporan pemakaian CPU per API (dari tabel `api_cpu_stats`, lihat lib/cpuStats.ts). Hanya membaca.
 * Pakai: npx tsx scripts/cpu-report.ts [jumlah_hari=2]   (butuh DATABASE_URL di .env.local)
 */
import { readFileSync } from "fs";
import { neon } from "@neondatabase/serverless";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) process.env[m[1]] ??= m[2].trim().replace(/^(['"])(.*)\1$/, "$2");
}

async function main() {
  const days = Math.max(1, Number(process.argv[2]) || 2);
  const sql = neon(process.env.DATABASE_URL!);
  const rows = await sql`
    SELECT route, SUM(calls)::int AS calls, SUM(cpu_ms) AS cpu_ms, MAX(max_ms) AS max_ms
    FROM api_cpu_stats
    WHERE day > (now() AT TIME ZONE 'Asia/Jakarta')::date - ${days}::int
    GROUP BY route ORDER BY SUM(cpu_ms) DESC
  `;
  const total = rows.reduce((a, r) => a + Number(r.cpu_ms), 0);
  console.log(`CPU tercatat ${days} hari terakhir: ${(total / 60000).toFixed(1)} menit`);
  console.table(rows.slice(0, 25).map((r) => ({
    route: r.route,
    panggilan: r.calls,
    "total (dtk)": +(Number(r.cpu_ms) / 1000).toFixed(1),
    "rata-rata (ms)": Math.round(Number(r.cpu_ms) / r.calls),
    "maks (ms)": Math.round(Number(r.max_ms)),
    porsi: `${total ? ((Number(r.cpu_ms) / total) * 100).toFixed(1) : 0}%`,
  })));
}

main();
