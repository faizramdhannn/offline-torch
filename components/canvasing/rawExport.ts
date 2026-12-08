import type { Canvasing } from "@/types";

// Raw data Canvasing untuk Excel: semua kolom sheet canvasing_store + catatan (notes) apa adanya, siap difilter/pivot.
// Waktu dibuat/diubah (ISO UTC di sheet) ditampilkan dalam WIB; link foto satu per baris di sel.
const wib = (iso: string) => {
  const t = new Date(iso);
  return isNaN(t.getTime()) ? iso || "" : new Date(t.getTime() + 7 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
};
const clean = (v: unknown) => (v == null || String(v) === "null" ? "" : String(v));

export function buildRawData(data: Canvasing[], toTitleCase: (s: string) => string) {
  return data.map((r) => {
    const photos = clean(r.image_url).split(";").map((u) => u.trim()).filter(Boolean);
    return {
      "Tanggal Kunjungan": clean(r.visit_at),
      Store: toTitleCase(clean(r.store)),
      "Nama Tempat": clean(r.name),
      "Contact Person": clean(r.contact_person),
      Category: clean(r.category),
      "Sub Category": clean(r.sub_category),
      Canvasser: clean(r.canvasser),
      Status: clean(r.result_status),
      Notes: clean(r.notes),
      "Jumlah Foto": photos.length,
      "Link Foto": photos.join("\n"),
      "Dibuat (WIB)": wib(clean(r.created_at)),
      "Diubah (WIB)": wib(clean(r.update_at)),
      ID: clean(r.id),
    };
  });
}
