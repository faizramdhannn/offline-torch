import { buildJastiperCatalog, type JastiperData, type JProduct } from "./jastiperCatalog";

// Katalog Shipper — sheet `shipper_catalog` (spreadsheet katalog yang sama), kolom IDENTIK dengan `jastiper_catalog`,
// jadi penyusunnya dipakai ulang (stok ≤ 0 tidak ditulis, product_tampil = FALSE dibuang).
// Beda: produk diurutkan dari HARGA TERMURAH, dan pembatas bagian = rentang harga (bukan kategori produk).
// Refresh harian sama seperti Jastiper (GitHub Actions + cadangan cron Vercel) dan tombol Refresh di menu Catalog.
export const SHIPPER_KEY = "shipper";
export const SHIPPER_SHEET = "shipper_catalog";

// Batas atas tiap rentang (rupiah, tidak termasuk). Rentang tanpa produk tidak ditampilkan.
const BANDS = [100_000, 250_000, 500_000, 1_000_000];
const NO_PRICE = "Harga belum diatur";

const rb = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} jt` : `${n / 1000} rb`);

export function priceBandIndex(price: number): number {
  if (!(price > 0)) return BANDS.length + 1;
  const i = BANDS.findIndex((b) => price < b);
  return i === -1 ? BANDS.length : i;
}

export function priceBandLabel(i: number): string {
  if (i > BANDS.length) return NO_PRICE;
  if (i === 0) return `Di bawah Rp${rb(BANDS[0])}`;
  if (i === BANDS.length) return `Rp${rb(BANDS[i - 1])} ke atas`;
  return `Rp${rb(BANDS[i - 1])} – Rp${rb(BANDS[i])}`;
}

// Harga produk = harga tampil termurah di antara warna yang ready.
export function productPrice(p: JProduct): number {
  const prices = p.colors.filter((c) => !c.soldOut && (c.price ?? 0) > 0).map((c) => c.price as number);
  return prices.length ? Math.min(...prices) : 0;
}

export function buildShipperCatalog(rows: any[], now: Date = new Date()): JastiperData {
  const base = buildJastiperCatalog(rows, now);
  const priced = base.products.map((p) => ({ p, price: productPrice(p) }));
  priced.sort((a, b) => {
    const ax = a.price > 0 ? a.price : Infinity, bx = b.price > 0 ? b.price : Infinity; // tanpa harga di akhir
    return (ax === bx ? 0 : ax < bx ? -1 : 1) || a.p.name.localeCompare(b.p.name, "id", { sensitivity: "base" });
  });
  const products = priced.map(({ p, price }) => ({ ...p, group: priceBandLabel(priceBandIndex(price)) }));
  return { updated: base.updated, groups: [...new Set(products.map((p) => p.group))], products };
}

// null = tidak ada produk (sheet kosong/gagal terbaca) → jangan menimpa data yang sudah tayang.
// Dipakai juga Katalog Bulk (lib/bulkCatalog.ts): susunan sama, hanya beda sheet.
export async function loadPriceCatalog(sheet: string): Promise<JastiperData | null> {
  const { getSheetData } = await import("./sheets");
  let data = buildShipperCatalog((await getSheetData(sheet)) as any[]);
  if (data.products.length === 0) data = buildShipperCatalog((await getSheetData(sheet, { skipCache: true })) as any[]);
  return data.products.length ? data : null;
}

export const loadShipperCatalog = () => loadPriceCatalog(SHIPPER_SHEET);
