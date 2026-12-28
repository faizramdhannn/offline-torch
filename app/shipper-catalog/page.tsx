import type { Metadata } from "next";
import JastiperCatalog from "@/components/JastiperCatalog";

// Halaman publik (tanpa login) Katalog Shipper: tampilan sama dengan Jastiper, tetapi urut harga termurah
// dengan pembatas rentang harga. Data dibaca dari spreadsheet (/api/catalog-data).
export const metadata: Metadata = {
  title: "Torch Shipper Catalog",
  description: "Catalog Clearance Torch",
  // Pratinjau link (WhatsApp dll.): tanpa ini yang tampil ikon situs, bukan logo Torch.
  openGraph: {
    title: "Torch Shipper Catalog",
    description: "Catalog Clearance Torch",
    images: [{ url: "https://www.offlinetorch.my.id/og-torch.png", width: 1200, height: 630 }],
  },
};

export default function ShipperCatalogPage() {
  return <JastiperCatalog dataUrl="/api/catalog-data/shipper" title="Katalog Shipper" />;
}
