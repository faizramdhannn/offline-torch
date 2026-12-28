import type { Metadata } from "next";
import JastiperCatalog from "@/components/JastiperCatalog";

// Halaman publik (tanpa login) Katalog Jastiper. Data dibaca dari spreadsheet (/api/catalog-data); foto dari CDN Shopify.
export const metadata: Metadata = {
  title: "Torch Catalog",
  description: "Katalog produk Torch yang ready — lengkap dengan pilihan warna dan foto detail",
};

export default function JastiperCatalogPage() {
  return <JastiperCatalog dataUrl="/api/catalog-data/jastiper" />;
}
