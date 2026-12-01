// Alamat dokumen di ERP Luminae berdasarkan nomornya.
const ERP_APP_URL = "https://erp.luminae.id/app";

export type ErpDocType = "delivery-note" | "sales-invoice";

/** null bila isinya bukan nomor dokumen (mis. "-" atau catatan bebas) → tombol tidak ditampilkan. */
export function erpDocUrl(type: ErpDocType, value: string | undefined): string | null {
  const no = String(value ?? "").trim();
  return /^[A-Za-z]+(-[A-Za-z0-9]+)*-\d+$/.test(no) ? `${ERP_APP_URL}/${type}/${encodeURIComponent(no)}` : null;
}
