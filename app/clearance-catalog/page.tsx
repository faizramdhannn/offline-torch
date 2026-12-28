import type { Metadata } from "next";
import CatalogViewer from "@/components/CatalogViewer";
import { catalogPdfUrl } from "@/lib/catalogPdfUrl";

// Halaman publik (tanpa login) Online Catalog: preview PDF + tombol Download.
export const metadata: Metadata = {
  title: "Torch Clearance Catalog",
  description: "Katalog clearance Torch (A4)",
};

export const dynamic = "force-dynamic";

export default async function ClearanceCatalogPage() {
  const pdf = await catalogPdfUrl("clearance");
  return <CatalogViewer title="Torch Clearance Catalog" pdf={pdf} accent="#0b7a8f" />;
}
