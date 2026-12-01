import { ExternalLink } from "lucide-react";
import { erpDocUrl, type ErpDocType } from "@/lib/erpLinks";

/** Tombol kecil pembuka dokumen di ERP (tab baru). */
export function ErpLinkButton({ type, value }: { type: ErpDocType; value?: string }) {
  const url = erpDocUrl(type, value);
  if (!url) return null;
  const label = `Buka ${value} di ERP`;
  return (
    <a
      href={url}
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
