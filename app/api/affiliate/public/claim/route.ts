import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { appendSheetData } from "@/lib/sheets";
import { CLAIM_COLUMNS, MIN_COMMISSION, claimable, normalizeClaim, toValues } from "@/lib/affiliateClaim";
import { findAffiliate, nowWib, patchOrders, readOrders } from "@/lib/affiliateClaimServer";

// PUBLIK (di bawah /api/affiliate/public): affiliate mengajukan klaim komisinya sendiri dari /affiliator.
// Identitas = email/no. telepon + kode affiliate. Nilai klaim dihitung server dari order yang belum diklaim.
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// Batas laju & kunci per kode (per instance): cegah tebak-tebakan dan klik ganda.
const hits = new Map<string, number[]>();
const busy = new Set<string>();
function limited(ip: string) {
  const since = Date.now() - 10 * 60_000;
  const list = (hits.get(ip) || []).filter((t) => t > since);
  list.push(Date.now());
  hits.set(ip, list);
  return list.length > 10;
}

async function handlePOST(request: NextRequest) {
  try {
    if (limited(request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "-")) return fail("Terlalu banyak percobaan, coba lagi beberapa menit lagi", 429);
    const body = await request.json().catch(() => null);
    const affiliate = await findAffiliate(body?.identifier, body?.affiliate_code);
    if (!affiliate) return fail("Email/no. telepon atau kode affiliate tidak ditemukan", 404);
    const input = normalizeClaim(body);
    if (!input.ok) return fail(input.error, 400);

    const code = String(affiliate.affiliate_code).trim();
    if (busy.has(code)) return fail("Klaim sedang diproses, tunggu sebentar", 409);
    busy.add(code);
    try {
      const all = await readOrders();
      const c = claimable(all, code);
      if (!c.eligible) return fail(`Komisi yang bisa diklaim belum mencapai Rp${MIN_COMMISSION.toLocaleString("id-ID")}`, 400);
      const claim_id = `CLM-${Date.now()}-${randomUUID().slice(0, 4).toUpperCase()}`;
      const now = nowWib();
      const uuids = new Set(c.orders.map((o) => String(o.uuid)));
      // Order ditandai dulu: bila pencatatan klaim gagal, tanda dilepas lagi (tidak pernah ada klaim tanpa tanda → tidak bisa ganda).
      await patchOrders(all, uuids, { claim_id, reedem_status: "Diproses" }, now);
      try {
        await appendSheetData("affiliate_claim", [toValues(CLAIM_COLUMNS, {
          ...input.v, claim_id, affiliate_code: code, affiliate_name: affiliate.affiliate_name, order_count: c.orders.length,
          total_value: c.value, total_commission: c.commission, status: "diajukan", created_by: "affiliator", created_at: now,
          update_by: "affiliator", update_at: now, terms_accepted_at: now,
        })]);
      } catch (e) {
        await patchOrders(all, uuids, { claim_id: "", reedem_status: "Belum diproses" }, now);
        throw e;
      }
      return NextResponse.json({ success: true, claim_id, total_commission: c.commission });
    } finally {
      busy.delete(code);
    }
  } catch (error) {
    console.error("Error creating affiliate claim:", error);
    return fail("Gagal mengajukan klaim", 500);
  }
}

export const POST = timed("POST /api/affiliate/public/claim", handlePOST);
