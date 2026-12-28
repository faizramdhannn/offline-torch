import { getCatalogState } from "./catalogVersion";

// Alamat PDF katalog untuk halaman publik. Normalnya dari Neon; bila Neon mati, ambil PDF terbaru langsung dari Blob.
export async function catalogPdfUrl(key: "online" | "clearance"): Promise<string> {
  try {
    const state = await getCatalogState(key);
    // PDF sudah di Blob → langsung ke sana, tanpa function Vercel.
    return state.blob_url || `/${key}-catalog/pdf?v=${state.version}`;
  } catch (e) {
    console.warn("catalog pdf: Neon tidak tersedia, ambil dari Blob", (e as Error).message);
    const { list } = await import("@vercel/blob");
    const { blobs } = await list({ prefix: `catalog/${key}-` });
    const latest = blobs.filter((b) => b.pathname.endsWith(".pdf")).sort((a, b) => b.pathname.localeCompare(a.pathname))[0];
    if (!latest) throw e;
    return latest.url;
  }
}
