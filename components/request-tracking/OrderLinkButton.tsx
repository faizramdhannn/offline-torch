import { ExternalLink } from "lucide-react";
import { orderLink } from "@/lib/shipmentType";

/** Tombol kecil pembuka order di Shopify / dokumen di ERP (tab baru) — gaya sama dengan ErpLinkButton di Cancel Order. */
export function OrderLinkButton({ type, value }: { type?: string; value?: string }) {
  const link = orderLink(type, value);
  if (!link) return null;
  const label = `Buka ${value} di ${link.where}`;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={label}
      aria-label={label}
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-blue-500 transition-colors hover:bg-blue-100"
    >
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}
