import { flat, waNumber } from "./affiliateList";

// Klaim komisi affiliate (logika murni, dipakai halaman publik /affiliator, tab Claim, API, dan tes).
// Sheet `affiliate_claim` (SPREADSHEET_AFFILIATE) kolom A–T; order yang diklaim ditandai kolom L `claim_id` di order_log_affiliate.
export const CLAIM_COLUMNS = [
  "claim_id", "affiliate_code", "affiliate_name", "whatsapp", "email", "bank_name", "account_number", "account_holder",
  "order_count", "total_value", "total_commission", "status", "note", "transfer_date", "transfer_proof",
  "created_by", "created_at", "update_by", "update_at", "terms_accepted_at",
] as const;
export const ORDER_COLUMNS = [
  "uuid", "affiliate_code", "store_name", "sales_order", "order_date", "value_order", "commission_rate", "reedem_status",
  "note", "created_at", "update_at", "claim_id",
] as const;
export type ClaimRow = Record<(typeof CLAIM_COLUMNS)[number], string>;
export type OrderRow = Partial<Record<(typeof ORDER_COLUMNS)[number], string | null>>;
export const toValues = (cols: readonly string[], r: object) => cols.map((c) => String((r as Record<string, unknown>)[c] ?? ""));

export const MIN_COMMISSION = 150_000;
export const PROCESS_WORKDAYS = 14;
export const CLAIM_STATUSES = [
  { key: "diajukan", label: "Diajukan" },
  { key: "diproses", label: "Diproses" },
  { key: "ditransfer", label: "Ditransfer" },
  { key: "ditolak", label: "Ditolak" },
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number]["key"];
export const statusLabel = (s: string) => CLAIM_STATUSES.find((x) => x.key === s)?.label || s;
export const isFinal = (s: string) => s === "ditransfer" || s === "ditolak";
// Status order mengikuti status klaim; klaim ditolak melepas order agar bisa diklaim lagi.
export const orderPatch = (status: ClaimStatus, claimId: string) =>
  status === "ditolak" ? { claim_id: "", reedem_status: "Belum diproses" }
    : { claim_id: claimId, reedem_status: status === "ditransfer" ? "Sudah Redeem" : "Diproses" };

const num = (v: unknown) => Number(String(v ?? "").replace(/[^0-9.]/g, "")) || 0;
export const commissionOf = (o: OrderRow) => Math.round((num(o.value_order) * num(String(o.commission_rate ?? "").replace("%", ""))) / 100);
export function claimable(orders: OrderRow[], code: string) {
  const key = flat(code);
  const list = orders.filter((o) => flat(o.affiliate_code) === key && !String(o.claim_id ?? "").trim() && ["", "belum diproses"].includes(flat(o.reedem_status)));
  const value = list.reduce((s, o) => s + num(o.value_order), 0);
  const commission = list.reduce((s, o) => s + commissionOf(o), 0);
  return { orders: list, value, commission, eligible: commission >= MIN_COMMISSION };
}

export interface ClaimInput { whatsapp: string; email: string; bank_name: string; account_number: string; account_holder: string }
export function normalizeClaim(b: Partial<ClaimInput> & { accept_terms?: unknown } | null): { ok: true; v: ClaimInput } | { ok: false; error: string } {
  const text = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const fail = (error: string) => ({ ok: false as const, error });
  const whatsapp = waNumber(b?.whatsapp);
  if (!whatsapp) return fail("Nomor WhatsApp tidak valid");
  const email = text(b?.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Email tidak valid");
  const bank_name = text(b?.bank_name, 60);
  if (bank_name.length < 2) return fail("Nama bank wajib diisi");
  const account_number = String(b?.account_number ?? "").replace(/[\s.-]/g, "");
  if (!/^\d{6,20}$/.test(account_number)) return fail("Nomor rekening harus 6–20 angka");
  const account_holder = text(b?.account_holder, 100);
  if (account_holder.length < 3) return fail("Nama pemilik rekening wajib diisi");
  if (b?.accept_terms !== true) return fail("Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi");
  return { ok: true, v: { whatsapp, email, bank_name, account_number, account_holder } };
}

export const maskAccount = (v: unknown) => { const s = String(v ?? "").trim(); return s ? `••••${s.slice(-4)}` : ""; };
const letters = (v: unknown) => flat(v).replace(/[^a-z ]/g, "").replace(/ /g, "");
export const holderMatches = (holder: unknown, name: unknown) => !!letters(holder) && letters(holder) === letters(name);

// Batas proses: N hari kerja (Senin–Jumat) sejak tanggal pengajuan "yyyy-mm-dd …". Libur nasional tidak dihitung otomatis.
export function dueDate(createdAt: string, days = PROCESS_WORKDAYS): string {
  const t = new Date(`${createdAt.slice(0, 10)}T00:00:00Z`);
  if (isNaN(t.getTime())) return "";
  for (let n = 0; n < days; ) { t.setUTCDate(t.getUTCDate() + 1); if (t.getUTCDay() % 6 !== 0) n++; }
  return t.toISOString().slice(0, 10);
}
