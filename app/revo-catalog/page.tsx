import type { Metadata } from "next";
import RevoCatalog from "@/components/RevoCatalog";

// Halaman publik (tanpa login) Katalog Revo Mall Bekasi. Data dibaca dari spreadsheet (/api/catalog-data).
export const metadata: Metadata = {
  title: "Torch × IHLS Revo Mall Bekasi",
  description: "Katalog produk Torch di bazaar IHLS Revo Mall Bekasi, 25 November – 6 Desember 2026",
};

export default function RevoCatalogPage() {
  return <RevoCatalog dataUrl="/api/catalog-data/revo" />;
}
