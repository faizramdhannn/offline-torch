// Tipe pengiriman Request Shipment: aturan isian wajib & tautan dokumen. Murni (dipakai form, tabel, dan server).
// Kolom sheet `sales_order` menyimpan nomor order untuk tipe ber-nomor, dan jawaban "Kirim apa?" untuk Sending Document.
export const TYPE_REASONS = ["Order", "Retur", "Request Product", "Free Gift", "Sending Document"];
export const ORDER_TYPES = ["Order", "Retur", "Request Product", "Free Gift"];
export const DOC_TYPE = "Sending Document";

export const detailLabel = (type: string | undefined) => (type === DOC_TYPE ? "Kirim apa?" : "No. Sales Order");

/** "" bila sah; selain itu pesan kesalahan. */
export function validateTypeDetail(type: string, value: string): string {
  const val = String(value ?? "").trim();
  if (type === DOC_TYPE) return val ? "" : "\"Kirim apa?\" wajib diisi";
  if (!ORDER_TYPES.includes(type)) return "";
  if (!val) return "No. Sales Order wajib diisi untuk tipe ini";
  if (!(/^#\d+$/.test(val) || /^MAT-MR/i.test(val) || /^MAT-STE/i.test(val))) return "Format: #angka, MAT-MR..., atau MAT-STE...";
  return "";
}

const SHOPIFY_ORDERS = "https://admin.shopify.com/store/torch-id/orders";
const ERP_APP = "https://erp.luminae.id/app";

/** Tautan dokumen dari isi nomor order: #123 → Shopify, MAT-MR-… → Material Request, MAT-STE-… → Stock Entry. */
export function orderLink(type: string | undefined, value: string | undefined): { url: string; where: string } | null {
  if (!ORDER_TYPES.includes(type ?? "")) return null;
  const val = String(value ?? "").trim();
  const shop = val.match(/^#(\d+)$/);
  if (shop) return { url: `${SHOPIFY_ORDERS}?query=${shop[1]}`, where: "Shopify" };
  const mat = val.toUpperCase().match(/^MAT-(MR|STE)-\d{4}-\d+$/);
  if (mat) return { url: `${ERP_APP}/${mat[1] === "MR" ? "material-request" : "stock-entry"}/${mat[0]}`, where: "ERP" };
  return null;
}
