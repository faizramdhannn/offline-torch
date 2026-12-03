import { NextRequest, NextResponse } from "next/server";
import { getSheetData } from "@/lib/sheets";
import { jsonWithEtag } from "@/lib/etag";
import { timed } from "@/lib/cpuStats";
import { addDays, parseVisitorSheet, todayWib } from "@/lib/storeReport";

export const dynamic = "force-dynamic";

// Jumlah pengunjung per toko per hari (spreadsheet sales_store, sheet channel_traffic) untuk report Survey Store.
// Terpisah dari /api/sales supaya pemegang izin report_store tidak perlu izin penjualan.
async function handleGET(request: NextRequest) {
  try {
    const q = new URL(request.url).searchParams;
    const iso = /^\d{4}-\d{2}-\d{2}$/;
    const today = todayWib();
    const from = iso.test(q.get("from") ?? "") ? q.get("from")! : addDays(today, -29);
    const to = iso.test(q.get("to") ?? "") ? q.get("to")! : today;
    const sheet = await getSheetData("channel_traffic");
    return jsonWithEtag(request, parseVisitorSheet(sheet as Record<string, unknown>[], from, to));
  } catch (error) {
    console.error("Error reading channel_traffic:", error);
    return NextResponse.json({ error: "Gagal memuat data traffic" }, { status: 500 });
  }
}

export const GET = timed("GET /api/traffic-store/visitors", handleGET);
