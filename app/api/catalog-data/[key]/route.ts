import { timed } from "@/lib/cpuStats";
import { NextResponse } from "next/server";
import { JASTIPER_KEY, loadJastiperCatalog } from "@/lib/jastiperCatalog";
import { REVO_KEY, loadRevoCatalog } from "@/lib/revoCatalog";
import { SHIPPER_KEY, loadShipperCatalog } from "@/lib/shipperCatalog";
import { BULK_KEY, loadBulkCatalog } from "@/lib/bulkCatalog";

// Data katalog web publik, dibaca LANGSUNG dari spreadsheet (tanpa Neon, supaya katalog tetap hidup saat database mati).
// CDN menahan hasilnya 30 menit → sheet dibaca paling sering sekali per 30 menit, dan perubahan sheet tayang sendiri.
export const dynamic = "force-dynamic";

const LOADERS: Record<string, () => Promise<unknown | null>> = {
  [JASTIPER_KEY]: loadJastiperCatalog,
  [REVO_KEY]: loadRevoCatalog,
  [SHIPPER_KEY]: loadShipperCatalog,
  [BULK_KEY]: loadBulkCatalog,
};
const CDN = "public, max-age=1800, stale-while-revalidate=86400";

async function handleGET(_request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!Object.hasOwn(LOADERS, key)) return NextResponse.json({ error: "Katalog tidak dikenal" }, { status: 404 });
  try {
    const data = await LOADERS[key]();
    // Kosong/gagal tidak di-cache, supaya langsung dicoba lagi.
    if (!data) return NextResponse.json({ error: "Katalog belum tersedia" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, max-age=300", "Vercel-CDN-Cache-Control": CDN },
    });
  } catch (e) {
    console.error("catalog data", key, e);
    return NextResponse.json({ error: "Katalog gagal dimuat" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = timed("GET /api/catalog-data", handleGET);
