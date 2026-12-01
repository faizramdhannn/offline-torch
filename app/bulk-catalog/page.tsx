import type { Metadata } from "next";
import JastiperCatalog from "@/components/JastiperCatalog";
import { getCatalogState } from "@/lib/catalogVersion";
import { BULK_KEY } from "@/lib/bulkCatalog";

// Halaman publik (tanpa login) Katalog Bulk: tampilan & urutan sama dengan Shipper (harga termurah dulu,
// pembatas rentang harga). Data = satu file JSON di Vercel Blob (dibuat harian).
export const metadata: Metadata = {
  title: "Torch Bulk Catalog",
  description: "Katalog produk Torch untuk pembelian bulk, diurutkan dari harga termurah",
};

export const dynamic = "force-dynamic";

export default async function BulkCatalogPage() {
  const state = await getCatalogState(BULK_KEY);
  return <JastiperCatalog dataUrl={state.blob_url} title="Katalog Bulk" />;
}
