import type { Metadata } from "next";
import CatalogViewer from "@/components/CatalogViewer";
import { catalogPdfUrl } from "@/lib/catalogPdfUrl";

// Halaman publik (tanpa login) Online Catalog: preview PDF + tombol Download.
export const metadata: Metadata = {
  title: "Torch Online Catalog",
  description: "Katalog produk Torch (A4)",
};

export const dynamic = "force-dynamic";

export default async function OnlineCatalogPage() {
  const pdf = await catalogPdfUrl("online");
  return <CatalogViewer title="Torch Online Catalog" pdf={pdf} accent="#0b7a8f" />;
}
