import { NextResponse } from "next/server";
import { getSheetData } from "@/lib/sheets";
import { timed } from "@/lib/cpuStats";
import { cleanName, taftStore, type Taft } from "@/lib/canvassers";

export const dynamic = "force-dynamic";

// Daftar Taft per toko untuk pilihan canvasser — sheet Master_All_Taft. Hanya nama & toko yang dikirim.
async function handleGET() {
  try {
    const rows = (await getSheetData("Master_All_Taft")) as Record<string, string>[];
    const tafts: Taft[] = [];
    for (const r of rows) {
      const name = cleanName(String(r.taft_name || ""));
      const store = taftStore(String(r["Store Name"] || ""));
      if (name && store) tafts.push({ store, name });
    }
    return NextResponse.json({ tafts }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (error) {
    console.error("Error reading Master_All_Taft:", error);
    return NextResponse.json({ error: "Gagal memuat daftar Taft" }, { status: 500 });
  }
}

export const GET = timed("GET /api/canvasing/taft", handleGET);
