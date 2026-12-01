import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { publishCatalogPdf, blobConfigured } from "@/lib/catalogBlob";
import { bumpCatalogVersion, catalogPdfPath, getCatalogMeta, CATALOG_KEYS } from "@/lib/catalogVersion";
import { CATALOG_CONFIGS } from "@/lib/catalogs";
import { generateCatalogBuffer } from "@/lib/onlineCatalogPdf";
import { JASTIPER_KEY, loadJastiperCatalog } from "@/lib/jastiperCatalog";
import { isCatalogFresh } from "@/lib/catalogFresh";
import { SHIPPER_KEY, loadShipperCatalog } from "@/lib/shipperCatalog";
import { BULK_KEY, loadBulkCatalog } from "@/lib/bulkCatalog";
import { publishCatalogJson } from "@/lib/catalogBlob";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Dipanggil Vercel Cron tiap hari 03:00 UTC (= 10:00 WIB). Bila Blob tersedia: PDF dibuat di sini SEKALI
// lalu disimpan di Blob (pengunjung publik tidak pernah memicu pembuatan PDF). Tanpa Blob: naikkan versi
// dan "hangatkan" CDN seperti sebelumnya.
async function handleGET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const origin = new URL(request.url).origin;
  const results: Record<string, number | string> = {};
  const meta = await getCatalogMeta();
  for (const key of CATALOG_KEYS) {
    try {
      // Cadangan saja: dilewati bila katalog sudah diperbarui (GitHub Actions / tombol Refresh) — lihat lib/catalogFresh.ts.
      if (isCatalogFresh(meta[key])) { results[key] = "dilewati (masih baru)"; continue; }

      if (blobConfigured()) {
        const buffer = await generateCatalogBuffer(CATALOG_CONFIGS[key]);
        if (!buffer) { results[key] = "tanpa produk, dilewati"; continue; }
        await publishCatalogPdf(key, "cron", buffer);
        results[key] = "blob";
      } else {
        const v = await bumpCatalogVersion(key, "cron");
        const res = await fetch(`${origin}${catalogPdfPath(key)}?v=${v}`, { cache: "no-store" });
        results[key] = res.status;
        await res.arrayBuffer();
      }
    } catch (e: any) {
      results[key] = e.message || "gagal";
    }
  }
  // Katalog Jastiper, Shipper & Bulk (JSON saja, ringan): aturan cadangan yang sama.
  for (const [key, load] of [[JASTIPER_KEY, loadJastiperCatalog], [SHIPPER_KEY, loadShipperCatalog], [BULK_KEY, loadBulkCatalog]] as const) {
  try {
    if (isCatalogFresh(meta[key])) results[key] = "dilewati (masih baru)";
    else if (!blobConfigured()) results[key] = "Blob belum terhubung";
    else {
      const data = await load();
      if (data) { await publishCatalogJson(key, "cron", JSON.stringify(data)); results[key] = "blob"; }
      else results[key] = "tanpa produk, dilewati";
    }
  } catch (e: any) {
    results[key] = e.message || "gagal";
  }
  }
  return NextResponse.json({ success: true, results });
}

export const GET = timed("GET /api/cron/catalog-refresh", handleGET);
