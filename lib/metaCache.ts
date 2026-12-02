// Cache memori di browser untuk data master absensi (daftar toko, roster TAFT, jadwal waktu) yang jarang berubah.
// Satu URL = satu permintaan per TTL (juga bila dipanggil bersamaan oleh beberapa komponen), sehingga membuka
// halaman absen/dashboard tidak menembak /api/*/meta berulang. Server sendiri sudah men-cache sheet 5 menit.
const TTL_MS = 300_000;
const store = new Map<string, { ts: number; p: Promise<unknown> }>();

/** GET JSON dengan cache + dedupe. Gagal (non-2xx / jaringan) tidak disimpan. Hasil disalin agar aman diubah pemanggil. */
export async function cachedJson<T = any>(url: string, ttl = TTL_MS): Promise<T> {
  const hit = store.get(url);
  if (hit && Date.now() - hit.ts < ttl) return structuredClone(await (hit.p as Promise<T>));
  const p = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  store.set(url, { ts: Date.now(), p });
  p.catch(() => { if (store.get(url)?.p === p) store.delete(url); });
  return structuredClone(await p);
}

/** Buang cache (mis. setelah mengubah data master). Tanpa argumen = semua. */
export function clearMetaCache(prefix?: string) {
  for (const k of [...store.keys()]) if (!prefix || k.startsWith(prefix)) store.delete(k);
}
