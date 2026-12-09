import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { actorName, sessionUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { jsonWithEtag } from "@/lib/etag";
import { windowOrOnly } from "@/lib/rowWindow";
import { parseIdDateTime } from "@/lib/idDate";
import { getSheetData, appendSheetData, updateSheetRow, deleteSheetRows } from "@/lib/sheets";
import { getUsersData } from "@/lib/users";
import { notifyUser } from "@/lib/notifications";
import { resiForDocs } from "@/lib/allocationResi";
import { normStore } from "@/lib/shipmentVisibility";
import {
  ALLOC_HEADERS, cleanDocNo, findDuplicates, describeChanges, validateAllocation, canSeeAllocation, ownsAllocation, involvedStores, steMissing,
  type AllocationInput,
} from "@/lib/trackingAllocation";

export const dynamic = "force-dynamic";

// Sheet `tracking_allocation` (SPREADSHEET_STORE), urutan kolom = ALLOC_HEADERS (lib/trackingAllocation.ts):
// id, date, store, pic, type, from_store, to_store, qty, mr_no, mr_status, ste_no, ste_status, progress,
// need, resi, sales_order, delivery_note, created_by, created_at, update_by, update_at.
// Store/Merchant hanya melihat baris yang melibatkan tokonya; izin tracking_allocation_all (admin) melihat semua.

const SHEET = "tracking_allocation";
const FIELDS = ["date", "pic", "type", "from_store", "to_store", "qty", "mr_no", "mr_status", "ste_no", "ste_status", "progress", "need", "resi", "sales_order", "delivery_note"] as const;

async function who(request: NextRequest) {
  const user = await sessionUser(request);
  const isAll = !!user && (user.role === "super_admin" || user.role === "admin" || user.tracking_allocation_all === "TRUE");
  // Nama toko sering beda dengan user_name ("Torch Lembong" vs "lembong") — keduanya dipakai mencocokkan.
  const names = user ? [user.user_name, user.name].filter(Boolean) : [];
  return { user, isAll, names };
}

const toArray = (r: Record<string, string>) => ALLOC_HEADERS.map((h) => String(r[h] ?? ""));

// Beri tahu akun toko pengirim & penerima bahwa MR sudah Approved dan STE wajib dibuat di ERP.
async function notifyMrApproved(row: Record<string, string>, actor: string) {
  try {
    const stores = involvedStores(row as any).map(normStore);
    const users = await getUsersData();
    const targets = new Set<string>();
    for (const u of users as any[]) {
      if (u.active === "FALSE" || !u.user_name || u.user_name === actor) continue;
      if (u.role !== "store" && u.role !== "merchant") continue;
      if (stores.includes(normStore(u.name)) || stores.includes(normStore(u.user_name))) targets.add(u.user_name);
    }
    await Promise.all([...targets].map((t) => notifyUser(t, {
      type: "allocation_mr_approved",
      title: "MR Approved — STE wajib dibuat",
      message: `MR ${row.mr_no} (${row.type}: ${row.from_store}${row.to_store ? ` → ${row.to_store}` : ""}) sudah Approved. Segera buat STE di ERP lalu isi No STE di Tracking Allocation.`,
      sourceFeature: "tracking_allocation",
      sourceId: row.id,
      createdBy: actor,
    })));
  } catch (e) {
    console.error("Gagal kirim notifikasi MR Approved:", e);
  }
}

// Peringatan (bukan blokir): No MR/STE yang sama sudah ada di baris lain. Detail baris hanya untuk yang boleh melihatnya.
function duplicateMessage(all: any[], self: { id?: string }, docs: { mr_no?: string; ste_no?: string }, isAll: boolean, names: string[]) {
  const dups = findDuplicates(all, self, docs);
  if (!dups.length) return "";
  const parts = dups.map(({ row, field, no }) =>
    isAll || canSeeAllocation(row as any, names) ? `${field} ${no} sudah dipakai di baris ${row.store || "-"} (${row.date || "-"})` : `${field} ${no} sudah dipakai di baris lain`
  );
  return `${parts.join("; ")}. Tetap simpan?`;
}

async function handleGET(request: NextRequest) {
  try {
    const { isAll, names, user } = await who(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const data = (await getSheetData(SHEET)).filter((r: any) => r.id);
    // Hemat CPU/transfer: 120 hari terakhir + yang belum selesai / STE belum dibuat. ?all=1 = semua.
    const windowed = windowOrOnly(data, request, {
      dateOf: (r: any) => r.created_at || r.date,
      keep: (r: any) => r.progress !== "Selesai" || steMissing(r),
    });
    const visible = isAll ? windowed : windowed.filter((r: any) => canSeeAllocation(r, names));
    const sorted = visible
      .map((r: any) => ({ ...r, _can_delete: isAll || ownsAllocation(r, names) }))
      .sort((a: any, b: any) => parseIdDateTime(b.created_at) - parseIdDateTime(a.created_at));
    return jsonWithEtag(request, sorted);
  } catch (e) {
    console.error("Error fetching tracking allocation:", e);
    return NextResponse.json({ error: "Gagal memuat data" }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const { isAll, user, names } = await who(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = (await request.json()) as AllocationInput & { confirm_duplicate?: boolean };
    // Toko pengisi dikunci ke akun (Store/Merchant); admin boleh memilih toko.
    const store = isAll ? String(body.store ?? "").trim() || user.name : user.name;
    const row: Record<string, string> = {};
    for (const f of FIELDS) row[f] = String((body as any)[f] ?? "").trim();
    row.store = store;
    row.mr_no = cleanDocNo(row.mr_no);
    row.ste_no = cleanDocNo(row.ste_no);
    row.progress = row.progress || "Diajukan";
    row.mr_status = row.mr_status || (row.mr_no ? "Need HO Approval" : "");

    const err = validateAllocation(row as AllocationInput, isAll);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    if (!(body as any).confirm_duplicate) {
      const dup = duplicateMessage(await getSheetData(SHEET), {}, row, isAll, names);
      if (dup) return NextResponse.json({ error: dup, duplicate: true }, { status: 409 });
    }
    if (!row.resi) row.resi = await resiForDocs(row.mr_no, row.ste_no); // resi shipment yang sudah ada

    const actor = actorName(request);
    const now = new Date().toISOString();
    row.id = Date.now().toString();
    row.created_by = actor; row.created_at = now; row.update_by = actor; row.update_at = now;
    await appendSheetData(SHEET, [toArray(row)]);
    audit(request, "POST", `Tracking Allocation ${row.type} ${row.mr_no || "-"} (${row.from_store}${row.to_store ? ` → ${row.to_store}` : ""})`, "tracking_allocation", row.id);
    if (row.mr_status === "Approved") await notifyMrApproved(row, actor);
    return NextResponse.json({ success: true, id: row.id });
  } catch (e) {
    console.error("Error creating tracking allocation:", e);
    return NextResponse.json({ error: "Gagal menyimpan data" }, { status: 500 });
  }
}

async function handlePUT(request: NextRequest) {
  try {
    const { isAll, names, user } = await who(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json();
    const id = String(body.id ?? "");
    const data = await getSheetData(SHEET, { skipCache: true });
    const idx = data.findIndex((r: any) => r.id === id);
    if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan" }, { status: 404 });
    const existing = data[idx] as Record<string, string>;
    if (!isAll && !canSeeAllocation(existing as any, names)) {
      return NextResponse.json({ error: "Tidak punya akses ke data ini" }, { status: 403 });
    }

    const row: Record<string, string> = { ...existing };
    for (const f of FIELDS) if (body[f] !== undefined) row[f] = String(body[f] ?? "").trim();
    if (isAll && body.store !== undefined) row.store = String(body.store ?? "").trim();
    row.mr_no = cleanDocNo(row.mr_no);
    row.ste_no = cleanDocNo(row.ste_no);

    const err = validateAllocation(row as AllocationInput, isAll);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    const docChanged = cleanDocNo(existing.mr_no) !== row.mr_no || cleanDocNo(existing.ste_no) !== row.ste_no;
    if (docChanged && !body.confirm_duplicate) {
      const dup = duplicateMessage(data as any[], { id }, {
        mr_no: cleanDocNo(existing.mr_no) !== row.mr_no ? row.mr_no : "",
        ste_no: cleanDocNo(existing.ste_no) !== row.ste_no ? row.ste_no : "",
      }, isAll, names);
      if (dup) return NextResponse.json({ error: dup, duplicate: true }, { status: 409 });
    }
    if (!row.resi) row.resi = await resiForDocs(row.mr_no, row.ste_no);

    const actor = actorName(request);
    row.update_by = actor;
    row.update_at = new Date().toISOString();
    await updateSheetRow(SHEET, idx + 2, toArray(row));
    audit(request, "PUT", `Ubah ${row.mr_no || id} — ${describeChanges(existing, row) || "tanpa perubahan isi"}`, "tracking_allocation", id);
    if (row.mr_status === "Approved" && existing.mr_status !== "Approved") await notifyMrApproved(row, actor);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Error updating tracking allocation:", e);
    return NextResponse.json({ error: "Gagal memperbarui data" }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest) {
  try {
    const { isAll, names, user } = await who(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID wajib diisi" }, { status: 400 });
    const data = await getSheetData(SHEET, { skipCache: true });
    const idx = data.findIndex((r: any) => r.id === id);
    if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan" }, { status: 404 });
    if (!isAll && !ownsAllocation(data[idx] as any, names)) {
      return NextResponse.json({ error: "Hanya toko pengisi yang boleh menghapus" }, { status: 403 });
    }
    await deleteSheetRows(SHEET, [idx + 2]);
    audit(request, "DELETE", `Hapus Tracking Allocation ${data[idx].mr_no || id}`, "tracking_allocation", id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Error deleting tracking allocation:", e);
    return NextResponse.json({ error: "Gagal menghapus data" }, { status: 500 });
  }
}

export const GET = timed("GET /api/tracking-allocation", handleGET);
export const POST = timed("POST /api/tracking-allocation", handlePOST);
export const PUT = timed("PUT /api/tracking-allocation", handlePUT);
export const DELETE = timed("DELETE /api/tracking-allocation", handleDELETE);
