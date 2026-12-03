import { getSheetData, updateMultipleSheetRows } from "./sheets";
import { ORDER_COLUMNS, toValues, type OrderRow } from "./affiliateClaim";

// Telepon: ambil angka saja, 0812… / +62812… / 62812… dianggap sama (kunci = 8xx…).
const phoneKey = (v: unknown) => String(v || "").replace(/\D/g, "").replace(/^(62|0)+/, "");

// Verifikasi halaman publik /affiliator: email ATAU no. telepon + kode affiliate cocok di master_affiliate.
export async function findAffiliate(identifier: unknown, code: unknown): Promise<Record<string, any> | null> {
  const id = String(identifier ?? "").trim().toLowerCase();
  const codeKey = String(code ?? "").trim().toLowerCase();
  if (!id || !codeKey) return null;
  const isEmail = id.includes("@");
  const phone = phoneKey(id);
  const rows = await getSheetData("master_affiliate");
  return rows.find((r: any) =>
    String(r.affiliate_code || "").trim().toLowerCase() === codeKey &&
    (isEmail ? String(r.affiliate_email || "").trim().toLowerCase() === id : phone.length >= 8 && phoneKey(r.affiliate_number) === phone)
  ) || null;
}

export const readOrders = (): Promise<OrderRow[]> => getSheetData("order_log_affiliate", { skipCache: true });
export const readClaims = (fresh = false): Promise<Record<string, any>[]> => getSheetData("affiliate_claim", { skipCache: fresh });

// Tulis ulang baris order terpilih (dipilih lewat uuid) dengan perubahan `patch`.
export async function patchOrders(all: OrderRow[], uuids: Set<string>, patch: OrderRow, now: string) {
  const updates = all.flatMap((o, i) => (o.uuid && uuids.has(o.uuid) ? [{ rowIndex: i + 2, data: toValues(ORDER_COLUMNS, { ...o, ...patch, update_at: now }) }] : []));
  await updateMultipleSheetRows("order_log_affiliate", updates);
}

export const nowWib = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
