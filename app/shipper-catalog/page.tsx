import type { Metadata } from "next";
import JastiperCatalog from "@/components/JastiperCatalog";
import { getCatalogState } from "@/lib/catalogVersion";
import { SHIPPER_KEY } from "@/lib/shipperCatalog";

// Halaman publik (tanpa login) Katalog Shipper: tampilan sama dengan Jastiper, tetapi urut harga termurah
// dengan pembatas rentang harga. Data = satu file JSON di Vercel Blob (dibuat harian).
export const metadata: Metadata = {
  title: "Torch Shipper Catalog",
  description: "Katalog produk Torch untuk shipper, diurutkan dari harga termurah",
};

export const dynamic = "force-dynamic";

export default async function ShipperCatalogPage() {
  const state = await getCatalogState(SHIPPER_KEY);
  return <JastiperCatalog dataUrl={state.blob_url} title="Katalog Shipper" />;
}
