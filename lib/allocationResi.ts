// Sinkron resi Request Shipment ↔ Tracking Allocation lewat nomor MR/STE (kolom sales_order di shipment).
// Tanpa polling/cron: hanya jalan saat ada kejadian (resi shipment diupload, atau baris alokasi disimpan),
// jadi hampir tidak memakai CPU. Resi yang sudah terisi (mis. manual) TIDAK pernah ditimpa → tidak bentrok.
import { getSheetData, updateSheetRow } from "./sheets";
import { ALLOC_HEADERS, cleanDocNo } from "./trackingAllocation";

const SHEET = "tracking_allocation";
const DOC_RE = /^MAT-(MR|STE)-\d{4}-\d+$/i;

/** Resi shipment baru → isi kolom resi baris alokasi yang punya MR/STE itu dan resinya masih kosong. */
export async function fillResiFromShipment(docNo: string, resi: string): Promise<number> {
  const doc = cleanDocNo(docNo);
  const noResi = String(resi ?? "").trim();
  if (!DOC_RE.test(doc) || !noResi) return 0;
  try {
    const data = await getSheetData(SHEET, { skipCache: true });
    let filled = 0;
    for (let i = 0; i < data.length; i++) {
      const r = data[i] as Record<string, string>;
      if (!r.id || String(r.resi ?? "").trim()) continue;
      if (cleanDocNo(r.mr_no) !== doc && cleanDocNo(r.ste_no) !== doc) continue;
      const row: Record<string, string> = { ...r, resi: noResi, update_by: "system", update_at: new Date().toISOString() };
      await updateSheetRow(SHEET, i + 2, ALLOC_HEADERS.map((h) => String(row[h] ?? "")));
      filled++;
    }
    return filled;
  } catch (e) {
    console.error("fillResiFromShipment gagal:", e);
    return 0;
  }
}

/** Baris alokasi baru/diubah tanpa resi → cari resi shipment yang memakai MR/STE yang sama (yang terbaru). */
export async function resiForDocs(...docs: string[]): Promise<string> {
  const wanted = docs.map(cleanDocNo).filter((d) => DOC_RE.test(d));
  if (!wanted.length) return "";
  try {
    const ship = await getSheetData("request_tracking"); // cache 5 menit
    const hit = (ship as any[])
      .filter((s) => s.tracking_number && wanted.includes(cleanDocNo(s.sales_order)))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    return hit ? String(hit.tracking_number) : "";
  } catch (e) {
    console.error("resiForDocs gagal:", e);
    return "";
  }
}
