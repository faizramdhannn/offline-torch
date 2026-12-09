import { PERMISSION_KEYS, hasFlag, type UserRow } from "./users";

// Bentuk user yang disimpan di browser (login + penyegaran lewat /api/auth/me).
export function toClientUser(user: UserRow) {
  const out: Record<string, unknown> = {
    id: user.id,
    name: user.name,
    user_name: user.user_name,
    email: user.email,
    phone: user.phone,
    address: user.address,
    photo_url: user.photo_url,
    role: user.role,
    is_super_admin: user.role === "super_admin",
  };
  for (const k of PERMISSION_KEYS) out[k] = hasFlag(user, k);
  out.db_fallback = user.db_fallback === "TRUE"; // mode cadangan (Neon mati): gate profil dilewati
  // Store Monitor: izin sendiri, tetapi pemegang akses Settings & Super Admin otomatis boleh (kompatibel dengan sebelumnya).
  out.store_monitor = user.store_monitor === "TRUE" || user.user_setting === "TRUE" || user.role === "super_admin";
  // Super Admin selalu approver Invoice (server: invoiceFlow/actorOf), jadi UI pun menampilkannya.
  out.invoice_approval = user.invoice_approval === "TRUE" || user.role === "super_admin";
  return out;
}
