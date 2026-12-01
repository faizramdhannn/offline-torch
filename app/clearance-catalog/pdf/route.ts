import { timed } from "@/lib/cpuStats";
import { generateCatalogResponse } from "@/lib/onlineCatalogPdf";
import { CATALOG_CONFIGS } from "@/lib/catalogs";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function handleGET(request: Request) {
  return generateCatalogResponse(request, CATALOG_CONFIGS.clearance);
}

export const GET = timed("GET /clearance-catalog/pdf", handleGET);
