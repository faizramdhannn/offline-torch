// Kapan cron Vercel boleh MELEWATI pembuatan katalog (pembuatan PDF di Vercel memakan CPU).
// Jadwal utama ada di GitHub Actions dan sering tertunda berjam-jam, jadi batasnya longgar: cron Vercel baru turun
// tangan bila tidak ada pembaruan (GitHub atau tombol Refresh) selama lebih dari 36 jam.
export const CATALOG_FRESH_MS = 36 * 3600_000;

export function isCatalogFresh(meta: { updated_at: string; updated_by: string } | undefined, now = Date.now()): boolean {
  // Hasil cron sendiri tidak dihitung: selama GitHub belum pulih, cron tetap memperbarui tiap hari.
  if (!meta || meta.updated_by === "cron") return false;
  const at = Date.parse(meta.updated_at.replace(" ", "T").replace(/\+00$/, "Z"));
  return now - at < CATALOG_FRESH_MS;
}
