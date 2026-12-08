// Tracking Allocation (menu Request): pelacakan Transfer/Issue antar toko lewat dokumen ERP (MR → STE).
// Murni (tanpa DB/Sheets) supaya dipakai form, tabel, dan server, dan bisa dites.
import { normStore } from "./shipmentVisibility";

export const ALLOC_TYPES = ["Transfer", "Issue"] as const;
export const DOC_STATUSES = ["Need HO Approval", "Need Inventory Approval", "Need Finance Approval", "Reject", "Approved"] as const;
export const PROGRESS_STEPS = ["Diajukan", "Dikirim", "Diterima", "Selesai"] as const;

// Urutan kolom sheet `tracking_allocation` (SPREADSHEET_STORE) — baris dibaca lewat header, ditulis lewat urutan ini.
export const ALLOC_HEADERS = [
  "id", "date", "store", "pic", "type", "from_store", "to_store", "qty",
  "mr_no", "mr_status", "ste_no", "ste_status", "progress", "need", "resi",
  "sales_order", "delivery_note", "created_by", "created_at", "update_by", "update_at",
] as const;

export interface AllocationRow {
  id: string; date: string; store: string; pic: string; type: string;
  from_store: string; to_store: string; qty: string;
  mr_no: string; mr_status: string; ste_no: string; ste_status: string;
  progress: string; need: string; resi: string; sales_order: string; delivery_note: string;
  created_by: string; created_at: string; update_by: string; update_at: string;
}

const MR_RE = /^MAT-MR-\d{4}-\d+$/i;
const STE_RE = /^MAT-STE-\d{4}-\d+$/i;
const ERP_APP = "https://erp.luminae.id/app";

export const cleanDocNo = (v: unknown) => String(v ?? "").trim().toUpperCase();

/** Tautan dokumen ERP: MR → Material Request, STE → Stock Entry. null bila format belum sah. */
export function erpDocLink(kind: "MR" | "STE", value: string | undefined): string | null {
  const no = cleanDocNo(value);
  if (!(kind === "MR" ? MR_RE : STE_RE).test(no)) return null;
  return `${ERP_APP}/${kind === "MR" ? "material-request" : "stock-entry"}/${no}`;
}

/** MR sudah Approved tetapi STE belum dibuat → tim toko wajib membuat STE. */
export const steMissing = (r: Pick<AllocationRow, "mr_status" | "ste_no">) =>
  r.mr_status === "Approved" && !String(r.ste_no ?? "").trim();

export type AllocationInput = Partial<Omit<AllocationRow, "id" | "created_by" | "created_at" | "update_by" | "update_at">>;

/** "" bila sah; selain itu pesan kesalahan. `isAll` (admin) boleh membuat tanpa MR/STE. */
export function validateAllocation(v: AllocationInput, isAll: boolean): string {
  const type = String(v.type ?? "");
  if (!String(v.date ?? "").trim()) return "Tanggal wajib diisi";
  if (!String(v.store ?? "").trim()) return "Toko pengisi wajib diisi";
  if (!(ALLOC_TYPES as readonly string[]).includes(type)) return "Tipe harus Transfer atau Issue";
  if (!String(v.from_store ?? "").trim()) return "Store pengirim wajib diisi";
  if (type === "Transfer") {
    if (!String(v.to_store ?? "").trim()) return "Store penerima wajib diisi untuk Transfer";
    if (normStore(v.to_store) === normStore(v.from_store)) return "Store pengirim dan penerima tidak boleh sama";
  }
  const qty = Number(String(v.qty ?? "").replace(",", "."));
  if (!Number.isInteger(qty) || qty <= 0) return "Qty harus bilangan bulat lebih dari 0";

  const mr = cleanDocNo(v.mr_no);
  const ste = cleanDocNo(v.ste_no);
  if (!mr && !isAll) return `No MR wajib diisi untuk ${type}`;
  if (mr && !MR_RE.test(mr)) return "Format No MR: MAT-MR-2026-00123";
  if (ste && !STE_RE.test(ste)) return "Format No STE: MAT-STE-2026-00123";

  const mrSt = String(v.mr_status ?? "");
  const steSt = String(v.ste_status ?? "");
  const prog = String(v.progress ?? "");
  if (mrSt && !(DOC_STATUSES as readonly string[]).includes(mrSt)) return "Status MR tidak dikenal";
  if (steSt && !(DOC_STATUSES as readonly string[]).includes(steSt)) return "Status STE tidak dikenal";
  if (prog && !(PROGRESS_STEPS as readonly string[]).includes(prog)) return "Progres tidak dikenal";

  if (!isAll) {
    if (steSt && !ste) return "No STE wajib diisi bila status STE dipilih";
    // MR sudah Approved → STE wajib sebelum barang bergerak (Dikirim dst).
    if (mrSt === "Approved" && prog && prog !== "Diajukan" && !ste) return "MR sudah Approved: No STE wajib diisi";
  }
  return "";
}

/** Baris terlihat oleh user non-admin bila tokonya sendiri, pengirim, penerima, atau pembuatnya. */
export function canSeeAllocation(
  row: Pick<AllocationRow, "store" | "from_store" | "to_store" | "created_by">,
  names: string[]
): boolean {
  const me = names.map(normStore).filter(Boolean);
  if (!me.length) return false;
  return [row.store, row.from_store, row.to_store, row.created_by].some((s) => me.includes(normStore(s)));
}

/** Pemilik baris (toko pengisi / pembuat) — yang boleh menghapus selain admin. */
export function ownsAllocation(row: Pick<AllocationRow, "store" | "created_by">, names: string[]): boolean {
  const me = names.map(normStore).filter(Boolean);
  return me.includes(normStore(row.store)) || me.includes(normStore(row.created_by));
}

/** Akun toko yang harus diberi tahu: toko pengirim dan penerima. */
export function involvedStores(row: Pick<AllocationRow, "from_store" | "to_store">): string[] {
  return [row.from_store, row.to_store].filter((s) => String(s ?? "").trim());
}

/** Baris lain yang memakai No MR / No STE yang sama (untuk peringatan ganda). `docs` = nomor yang baru/berubah. */
export function findDuplicates<T extends Pick<AllocationRow, "id" | "mr_no" | "ste_no">>(
  rows: T[],
  self: { id?: string },
  docs: { mr_no?: string; ste_no?: string }
): { row: T; field: "MR" | "STE"; no: string }[] {
  const mr = cleanDocNo(docs.mr_no);
  const ste = cleanDocNo(docs.ste_no);
  const out: { row: T; field: "MR" | "STE"; no: string }[] = [];
  for (const r of rows) {
    if (!r.id || r.id === self.id) continue;
    if (mr && cleanDocNo(r.mr_no) === mr) out.push({ row: r, field: "MR", no: mr });
    else if (ste && cleanDocNo(r.ste_no) === ste) out.push({ row: r, field: "STE", no: ste });
  }
  return out;
}

const FIELD_LABEL: Record<string, string> = {
  date: "Tanggal", pic: "PIC", type: "Tipe", from_store: "Pengirim", to_store: "Penerima", qty: "Qty",
  mr_no: "No MR", mr_status: "Status MR", ste_no: "No STE", ste_status: "Status STE", progress: "Progres",
  need: "Kebutuhan", resi: "Resi", sales_order: "Sales Order", delivery_note: "Delivery Note", store: "Toko",
};

/** Ringkasan perubahan untuk riwayat: "Status MR: A → B; Progres: C → D". "" bila tidak ada yang berubah. */
export function describeChanges(before: Record<string, string>, after: Record<string, string>): string {
  return Object.keys(FIELD_LABEL)
    .filter((k) => String(before[k] ?? "").trim() !== String(after[k] ?? "").trim())
    .map((k) => `${FIELD_LABEL[k]}: ${String(before[k] ?? "").trim() || "(kosong)"} → ${String(after[k] ?? "").trim() || "(kosong)"}`)
    .join("; ");
}
