// MODE CADANGAN: dipakai HANYA saat Neon tidak bisa melayani (kuota habis / database tidak terjangkau),
// supaya user tetap bisa login dan membuka menu berbasis Google Sheets. Sumber = sheet `users` (sheet lama).
// Bersifat BACA SAJA. Data sheet bisa tertinggal dari Neon (password/izin lama); kolom opsional di sheet:
//   - role   : super_admin / admin / store / merchant (kosong → ditebak seperti migrasi awal)
//   - active : FALSE = akun ditolak
// Izin yang kolomnya belum ada di sheet (mis. invoice_approval, store_monitor, bulk_order) dianggap FALSE.

const DOWN_PATTERN = /quota|HTTP status (402|429|5\d\d)|fetch failed|Error connecting to database|ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i;
const RETRY_AFTER_MS = 60_000;
let downUntil = 0;

export function isDbUnavailable(e: unknown): boolean {
  const err = e as { message?: string; cause?: { message?: string } } | null;
  return DOWN_PATTERN.test(`${err?.message ?? ""} ${err?.cause?.message ?? ""}`);
}

/** Selama 60 detik setelah gagal, Neon tidak dicoba (tanpa menunggu); sesudahnya dicoba lagi → pulih sendiri. */
export const dbMarkedDown = () => Date.now() < downUntil;
export const markDbDown = () => { downUntil = Date.now() + RETRY_AFTER_MS; };

export function sheetRowToUser(r: Record<string, any>, permissionKeys: string[]) {
  const text = (k: string) => String(r[k] ?? "").trim();
  const yes = (k: string) => text(k).toUpperCase() === "TRUE";
  const userName = text("user_name");
  const out: Record<string, string> = {
    id: text("id") || userName,
    name: text("name"),
    user_name: userName,
    password: text("password"),
    last_activity: text("last_activity"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    photo_url: text("photo_url"),
    role: text("role") || (userName === "faizramdhann" ? "super_admin" : yes("user_setting") ? "admin" : "store"),
    active: text("active").toUpperCase() === "FALSE" ? "FALSE" : "TRUE",
    sessions_valid_after: "0",
    db_fallback: "TRUE",
  };
  for (const k of permissionKeys) out[k] = yes(k) ? "TRUE" : "FALSE";
  return out;
}

export async function sheetUsers(permissionKeys: string[]) {
  const { getSheetData } = await import("./sheets"); // dinamis: paket Sheets besar hanya dimuat saat mode cadangan
  const rows = (await getSheetData("users")) as Record<string, any>[];
  return rows.filter((r) => String(r.user_name ?? "").trim()).map((r) => sheetRowToUser(r, permissionKeys));
}
