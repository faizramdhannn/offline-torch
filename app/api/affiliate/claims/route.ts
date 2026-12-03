import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { sessionUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { jsonWithEtag } from "@/lib/etag";
import { updateSheetRow } from "@/lib/sheets";
import type { UserRow } from "@/lib/users";
import { CLAIM_COLUMNS, CLAIM_STATUSES, dueDate, holderMatches, isFinal, maskAccount, orderPatch, toValues, type ClaimStatus } from "@/lib/affiliateClaim";
import { nowWib, patchOrders, readClaims, readOrders } from "@/lib/affiliateClaimServer";
import { waNumber } from "@/lib/affiliateList";
import { getSheetData } from "@/lib/sheets";

export const dynamic = "force-dynamic";

// Daftar klaim: semua pemegang affiliate_view (aturan /api/affiliate di lib/authz.ts). Nomor rekening penuh &
// perubahan status hanya untuk Admin / Super Admin; role lain (Store, Merchant, dst.) menerima nomor tersamar.
const isAdmin = (u: UserRow) => u.role === "super_admin" || u.role === "admin";
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function handleGET(request: NextRequest) {
  try {
    const user = await sessionUser(request);
    if (!user) return fail("Sesi tidak valid", 401);
    const admin = isAdmin(user);
    const [rows, master] = await Promise.all([readClaims(), getSheetData("master_affiliate")]);
    const byCode = new Map<string, any>(master.map((a: any) => [String(a.affiliate_code || "").trim(), a]));
    const claims = rows.filter((r) => r.claim_id).map((r) => {
      const m = byCode.get(String(r.affiliate_code || "").trim());
      const row: Record<string, unknown> = Object.fromEntries(CLAIM_COLUMNS.map((c) => [c, String(r[c] ?? "")]));
      if (!admin) row.account_number = maskAccount(r.account_number);
      return { ...row, store: m?.affiliate_store || "", registered_phone: waNumber(m?.affiliate_number), holder_ok: holderMatches(r.account_holder, r.affiliate_name), due_date: dueDate(String(r.created_at || "")) };
    }).reverse();
    return jsonWithEtag(request, { canManage: admin, claims });
  } catch (error) {
    console.error("Error fetching affiliate claims:", error);
    return fail("Gagal memuat klaim", 500);
  }
}

async function handlePUT(request: NextRequest) {
  try {
    const user = await sessionUser(request);
    if (!user) return fail("Sesi tidak valid", 401);
    if (!isAdmin(user)) return fail("Hanya Admin yang bisa mengubah status klaim", 403);
    const body = await request.json().catch(() => null);
    const status = String(body?.status ?? "") as ClaimStatus;
    if (!CLAIM_STATUSES.some((s) => s.key === status) || status === "diajukan") return fail("Status tidak valid", 400);
    const note = String(body?.note ?? "").trim().slice(0, 500);
    const transfer_date = String(body?.transfer_date ?? "").trim();
    const transfer_proof = String(body?.transfer_proof ?? "").trim().slice(0, 500);
    if (status === "ditolak" && !note) return fail("Alasan penolakan wajib diisi", 400);
    if (status === "ditransfer" && !/^\d{4}-\d{2}-\d{2}$/.test(transfer_date)) return fail("Tanggal transfer wajib diisi", 400);
    if (transfer_proof && !/^https?:\/\/\S+$/i.test(transfer_proof)) return fail("Link bukti harus diawali http(s)://", 400);

    const claims = await readClaims(true);
    const i = claims.findIndex((c) => c.claim_id === body?.claim_id);
    if (i < 0) return fail("Klaim tidak ditemukan", 404);
    const cur = claims[i];
    if (isFinal(String(cur.status))) return fail("Klaim yang sudah ditransfer/ditolak tidak bisa diubah", 409);

    const now = nowWib();
    const orders = await readOrders();
    const uuids = new Set(orders.filter((o) => o.claim_id === cur.claim_id).map((o) => String(o.uuid)));
    await patchOrders(orders, uuids, orderPatch(status, String(cur.claim_id)), now);
    await updateSheetRow("affiliate_claim", i + 2, toValues(CLAIM_COLUMNS, {
      ...cur, status, note: note || cur.note, transfer_date: status === "ditransfer" ? transfer_date : "", transfer_proof, update_by: user.user_name, update_at: now,
    }));
    audit(request, "PUT", `Klaim affiliate ${cur.claim_id} (${cur.affiliate_code}) → ${status}`, "affiliate_claim", String(cur.claim_id));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating affiliate claim:", error);
    return fail("Gagal mengubah klaim", 500);
  }
}

export const GET = timed("GET /api/affiliate/claims", handleGET);
export const PUT = timed("PUT /api/affiliate/claims", handlePUT);
