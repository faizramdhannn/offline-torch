import { timed } from "@/lib/cpuStats";
import { NextRequest, NextResponse } from "next/server";
import { sessionUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { bumpCatalogVersion, getCatalogMeta, CATALOG_KEYS } from "@/lib/catalogVersion";
import { JASTIPER_KEY, loadJastiperCatalog } from "@/lib/jastiperCatalog";
import { REVO_KEY, loadRevoCatalog } from "@/lib/revoCatalog";
import { SHIPPER_KEY, loadShipperCatalog } from "@/lib/shipperCatalog";
import { BULK_KEY, loadBulkCatalog } from "@/lib/bulkCatalog";
import { blobConfigured, publishCatalogJson } from "@/lib/catalogBlob";

export const dynamic = "force-dynamic";

// Katalog web (JSON, tanpa PDF): kunci → nama sheet + penyusun.
const JSON_CATALOGS: Record<string, { sheet: string; load: () => Promise<{ products: unknown[] } | null> }> = {
  [JASTIPER_KEY]: { sheet: "jastiper_catalog", load: loadJastiperCatalog },
  [REVO_KEY]: { sheet: "revo_catalog", load: loadRevoCatalog },
  [SHIPPER_KEY]: { sheet: "shipper_catalog", load: loadShipperCatalog },
  [BULK_KEY]: { sheet: "bulk_catalog", load: loadBulkCatalog },
};

async function handleGET() {
  return NextResponse.json(await getCatalogMeta());
}

// Refresh manual — hanya user dengan akses setting (identitas dari cookie sesi).
async function handlePOST(request: NextRequest) {
  try {
    const { key } = await request.json();
    const user = await sessionUser(request);
    if (!user || user.user_setting !== "TRUE") {
      return NextResponse.json({ error: "Akses ditolak: butuh akses setting" }, { status: 403 });
    }
    // Katalog Jastiper: tanpa PDF — server hanya membaca sheet (1 panggilan) lalu menyimpan JSON kecil ke Blob.
    // Revo: sama persis, tapi hanya lewat refresh manual ini (tanpa jadwal harian).
    if (Object.hasOwn(JSON_CATALOGS, key)) {
      if (!blobConfigured()) return NextResponse.json({ error: "Vercel Blob belum terhubung" }, { status: 500 });
      const { sheet, load } = JSON_CATALOGS[key];
      const data = await load();
      if (!data) return NextResponse.json({ error: `Sheet ${sheet} kosong / tidak ada produk ready` }, { status: 422 });
      const { version } = await publishCatalogJson(key, user.user_name, JSON.stringify(data));
      audit(request, "UPDATE", `Refresh katalog ${key} (${data.products.length} produk)`, "catalog", key);
      return NextResponse.json({ success: true, version, products: data.products.length });
    }
    if (!(CATALOG_KEYS as readonly string[]).includes(key)) {
      return NextResponse.json({ error: "Katalog tidak dikenal" }, { status: 400 });
    }
    const version = await bumpCatalogVersion(key, user.user_name);
    audit(request, "UPDATE", `Refresh katalog ${key}`, "catalog", key);
    return NextResponse.json({ success: true, version });
  } catch (e) {
    console.error("catalog refresh", e);
    return NextResponse.json({ error: "Gagal refresh katalog" }, { status: 500 });
  }
}

export const GET = timed("GET /api/catalog/refresh", handleGET);
export const POST = timed("POST /api/catalog/refresh", handlePOST);
