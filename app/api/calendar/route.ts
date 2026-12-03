import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { sessionUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { jsonWithEtag } from "@/lib/etag";
import { appendSheetData, getSheetData, updateSheetRow } from "@/lib/sheets";
import type { UserRow } from "@/lib/users";
import { CALENDAR_SHEET, normalizeEventInput, rowToEvent, toRowValues, visibleToStore, type CalendarEvent } from "@/lib/calendar";

export const dynamic = "force-dynamic";

// Sheet `calender_offline` (SPREADSHEET_STORE) kolom A–Z: lihat CALENDAR_COLUMNS di lib/calendar.ts.
// Lihat = semua yang login (akun toko hanya jadwal tokonya + semua toko). Tambah/ubah/hapus = Super Admin atau
// izin calendar_manage — dicek di sini karena Super Admin harus lolos walau flag baru belum tersimpan di akunnya.
const canManage = (u: UserRow) => u.role === "super_admin" || u.calendar_manage === "TRUE";
const nowWib = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function handleGET(request: NextRequest) {
  try {
    const user = await sessionUser(request);
    if (!user) return fail("Sesi tidak valid", 401);
    const rows: Record<string, unknown>[] = await getSheetData(CALENDAR_SHEET);
    let events = rows.map(rowToEvent).filter((e): e is CalendarEvent => !!e);
    const manage = canManage(user);
    if (!manage && (user.role === "store" || user.role === "merchant")) {
      events = events.filter((e) => visibleToStore(e.stores, [user.user_name, user.name]));
    }
    // Harga penawaran & kontak pengirim proposal hanya untuk pengelola.
    if (!manage) events = events.map((e) => ({ ...e, proposal_date: "", price: "", sender_name: "", sender_phone: "" }));
    events.sort((a, b) => a.start_date.localeCompare(b.start_date) || a.start_time.localeCompare(b.start_time));
    return jsonWithEtag(request, { canManage: manage, events });
  } catch (error) {
    console.error("Error fetching calendar:", error);
    return fail("Gagal memuat kalender", 500);
  }
}

async function manager(request: NextRequest): Promise<UserRow | NextResponse> {
  const user = await sessionUser(request);
  if (!user) return fail("Sesi tidak valid", 401);
  return canManage(user) ? user : fail("Anda tidak punya izin mengelola kalender", 403);
}

// Baris aktif di sheet (dibaca segar agar nomor baris tepat). Baris tidak pernah dihapus fisik.
async function findRow(id: string) {
  const rows: Record<string, unknown>[] = await getSheetData(CALENDAR_SHEET, { skipCache: true });
  const i = rows.findIndex((r) => String(r.id ?? "") === id && !r.deleted_at);
  return i < 0 ? null : { row: rows[i], rowIndex: i + 2 };
}

async function handlePOST(request: NextRequest) {
  try {
    const user = await manager(request);
    if (user instanceof NextResponse) return user;
    const input = normalizeEventInput(await request.json().catch(() => null));
    if (!input.ok) return fail(input.error, 400);
    const id = Date.now().toString();
    const now = nowWib();
    await appendSheetData(CALENDAR_SHEET, [toRowValues({ ...input.v, id, created_by: user.user_name, created_at: now, update_by: user.user_name, update_at: now })]);
    audit(request, "POST", `Menambah jadwal kalender: ${input.v.title} (${input.v.start_date})`, "calendar", id);
    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("Error creating calendar event:", error);
    return fail("Gagal menyimpan jadwal", 500);
  }
}

async function handlePUT(request: NextRequest) {
  try {
    const user = await manager(request);
    if (user instanceof NextResponse) return user;
    const body = await request.json().catch(() => null);
    const input = normalizeEventInput(body);
    if (!input.ok) return fail(input.error, 400);
    const id = String(body?.id ?? "");
    const found = id ? await findRow(id) : null;
    if (!found) return fail("Jadwal tidak ditemukan", 404);
    await updateSheetRow(CALENDAR_SHEET, found.rowIndex, toRowValues({ ...found.row, ...input.v, update_by: user.user_name, update_at: nowWib() }));
    audit(request, "PUT", `Mengubah jadwal kalender: ${input.v.title} (${input.v.start_date})`, "calendar", id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating calendar event:", error);
    return fail("Gagal menyimpan jadwal", 500);
  }
}

// Hapus lunak: baris tetap ada di sheet, ditandai deleted_by/deleted_at.
async function handleDELETE(request: NextRequest) {
  try {
    const user = await manager(request);
    if (user instanceof NextResponse) return user;
    const id = new URL(request.url).searchParams.get("id") || "";
    const found = id ? await findRow(id) : null;
    if (!found) return fail("Jadwal tidak ditemukan", 404);
    await updateSheetRow(CALENDAR_SHEET, found.rowIndex, toRowValues({ ...found.row, deleted_by: user.user_name, deleted_at: nowWib() }));
    audit(request, "DELETE", `Menghapus jadwal kalender: ${String(found.row.title ?? "")}`, "calendar", id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting calendar event:", error);
    return fail("Gagal menghapus jadwal", 500);
  }
}

export const GET = timed("GET /api/calendar", handleGET);
export const POST = timed("POST /api/calendar", handlePOST);
export const PUT = timed("PUT /api/calendar", handlePUT);
export const DELETE = timed("DELETE /api/calendar", handleDELETE);
