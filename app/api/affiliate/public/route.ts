import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from 'next/server';
import { getSheetData } from '@/lib/sheets';
import { claimable, maskAccount } from '@/lib/affiliateClaim';
import { findAffiliate, readClaims } from '@/lib/affiliateClaimServer';

// Endpoint PUBLIK, TIDAK ADA auth/session check — sengaja terbuka supaya
// affiliator (bukan user internal) bisa cek performa mereka sendiri dari
// app/affiliator/page.tsx (halaman publik, di luar (main) route group).
// Verifikasi identitas dilakukan dengan mencocokkan affiliate_code + email
// terhadap sheet master_affiliate, BUKAN lewat session.
//
// JANGAN tambahkan auth check di sini — ini disengaja.

function parseCommissionRate(v: string | undefined | null): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace('%', '').trim());
  return isNaN(n) ? 0 : n;
}

function parseValueOrder(v: string | undefined | null): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/[^0-9.-]/g, ''));
  return isNaN(n) ? 0 : n;
}

async function handlePOST(request: NextRequest) {
  try {
    const body = await request.json();
    // `identifier` = email ATAU no. telepon (`email` tetap diterima untuk klien lama)
    const email = body.identifier ?? body.email;
    const affiliate_code = body.affiliate_code;

    if (!email || !affiliate_code) {
      return NextResponse.json(
        { error: 'Email/no. telepon dan kode affiliate wajib diisi' },
        { status: 400 }
      );
    }

    const affiliate = await findAffiliate(email, affiliate_code);
    const codeNorm = String(affiliate_code).trim().toLowerCase();

    if (!affiliate) {
      return NextResponse.json(
        { error: 'Email/no. telepon atau kode affiliate tidak ditemukan' },
        { status: 404 }
      );
    }

    const [allOrders, claims] = await Promise.all([getSheetData('order_log_affiliate'), readClaims()]);
    const open = claimable(allOrders, codeNorm);
    const orders = allOrders.filter(
      (r: any) => (r.affiliate_code || '').trim().toLowerCase() === codeNorm
    );

    let totalCommission = 0;
    const commissionByStatus: Record<string, number> = {};
    for (const o of orders) {
      const value = parseValueOrder(o.value_order);
      const rate = parseCommissionRate(o.commission_rate);
      const commission = (value * rate) / 100;
      totalCommission += commission;
      const status = o.reedem_status || 'Belum diproses';
      commissionByStatus[status] = (commissionByStatus[status] || 0) + commission;
    }

    return NextResponse.json({
      affiliate: {
        affiliate_name: affiliate.affiliate_name,
        affiliate_number: affiliate.affiliate_number,
        affiliate_code: affiliate.affiliate_code,
        affiliate_email: affiliate.affiliate_email,
      },
      // Riwayat klaim milik affiliate ini; nomor rekening selalu tersamar di halaman publik.
      claim: {
        commission: open.commission, order_count: open.orders.length, eligible: open.eligible,
        history: claims
          .filter((c) => String(c.affiliate_code || '').trim().toLowerCase() === codeNorm)
          .map((c) => ({ claim_id: c.claim_id, created_at: String(c.created_at || ''), total_commission: c.total_commission, status: c.status, bank_name: c.bank_name, account: maskAccount(c.account_number), note: c.status === 'ditolak' ? c.note || '' : '', transfer_date: c.transfer_date || '' }))
          .reverse(),
      },
      orders,
      summary: {
        total_orders: orders.length,
        total_commission: totalCommission,
        commission_by_status: commissionByStatus,
      },
    });
  } catch (error) {
    console.error('Error checking affiliate performance:', error);
    return NextResponse.json(
      { error: 'Gagal memuat data affiliate' },
      { status: 500 }
    );
  }
}

export const POST = timed("POST /api/affiliate/public", handlePOST);
