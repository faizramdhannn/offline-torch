"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Link2, QrCode, RefreshCw, type LucideIcon } from "lucide-react";

interface CatalogCardProps {
  name: string;
  tag: string; // format singkat, mis. "Web" / "PDF A4"
  icon: LucideIcon;
  gradient: [string, string];
  onOpen: () => void;
  onQr: () => void;
  link: string; // alamat publik yang disalin tombol "Salin link"
  // Kosong = tanpa baris refresh (katalog statis / user tanpa akses setting)
  refresh?: { label: string; loading: boolean; onClick: () => void };
}

// Kartu katalog: sampul berwarna (klik = buka katalog) + tombol QR + baris refresh.
// Warna sampul lewat style inline karena globals.css menimpa sebagian kelas latar.
export function CatalogCard({ name, tag, icon: Icon, gradient, onOpen, onQr, link, refresh }: CatalogCardProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Salin link ini:", link); // clipboard diblokir browser → salin manual
    }
  };
  return (
    <div className="glass-card-elevated flex flex-col overflow-hidden rounded-3xl transition duration-200 hover:-translate-y-1">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Buka ${name}`}
        className="group relative flex h-40 flex-col justify-between overflow-hidden p-4 text-left"
        style={{ background: `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})` }}
      >
        {/* Hiasan: lingkaran dan ikon besar samar di sudut */}
        <span aria-hidden className="absolute -right-10 -top-12 h-36 w-36 rounded-full" style={{ background: "rgba(255,255,255,0.12)" }} />
        <span aria-hidden className="absolute -bottom-16 right-16 h-32 w-32 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }} />
        <Icon aria-hidden strokeWidth={1.25} className="absolute -bottom-4 -right-3 h-28 w-28 -rotate-12 transition duration-300 group-hover:rotate-0 group-hover:scale-110" style={{ color: "rgba(255,255,255,0.28)" }} />

        <span className="relative flex items-center justify-between">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl" style={{ background: "rgba(255,255,255,0.2)", color: "#ffffff" }}>
            <Icon className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full transition group-hover:scale-110" style={{ background: "#ffffff", color: gradient[0] }}>
            <ArrowUpRight className="h-5 w-5" strokeWidth={2.5} />
          </span>
        </span>
        <span className="relative pr-16">
          <span className="mb-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ background: "rgba(255,255,255,0.22)", color: "#ffffff" }}>{tag}</span>
          <span className="block text-lg font-extrabold leading-tight" style={{ color: "#ffffff" }}>{name}</span>
        </span>
      </button>

      <div className="flex flex-1 items-center justify-between gap-2 px-4 py-3">
        <p className="min-w-0 text-[11px] leading-snug text-gray-500">{refresh?.label}</p>
        <div className="flex flex-none gap-2">
          <button type="button" onClick={copy} title={copied ? "Link tersalin" : "Salin link"} aria-label={`Salin link ${name}`} className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${copied ? "border-green-300 text-green-600" : "border-gray-200 text-gray-700 hover:bg-gray-100"}`}>
            {copied ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <Link2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={onQr} className="flex h-9 items-center gap-1.5 rounded-xl border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-100">
            <QrCode className="h-4 w-4" /> QR
          </button>
          {refresh && (
            <button type="button" onClick={refresh.onClick} disabled={refresh.loading} title="Refresh dari sheet" aria-label={`Refresh ${name}`} className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 text-gray-700 transition-colors hover:bg-gray-100 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${refresh.loading ? "animate-spin" : ""}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
