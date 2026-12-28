import type { Metadata } from "next";
import JastiperCatalog from "@/components/JastiperCatalog";

// Halaman publik (tanpa login) Katalog Bulk: tampilan & urutan sama dengan Shipper (harga termurah dulu,
// pembatas rentang harga). Data dibaca dari spreadsheet (/api/catalog-data).
export const metadata: Metadata = {
  title: "Torch Bulk Catalog",
  description: "Katalog produk Torch untuk pembelian bulk, diurutkan dari harga termurah",
};

export default function BulkCatalogPage() {
  return <JastiperCatalog dataUrl="/api/catalog-data/bulk" title="Katalog Bulk" />;
}
