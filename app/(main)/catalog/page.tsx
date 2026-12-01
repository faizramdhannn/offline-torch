"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { BookOpen, Download, X } from "lucide-react";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { Button } from "@/components/shared/Button";
import { CatalogCard } from "@/components/catalog/CatalogCard";
import { CATALOGS, type CatalogEntry } from "@/components/catalog/catalogList";

// Menu Catalog (daftar di components/catalog/catalogList.ts) — digerbang permission `canvasing` (sama seperti menu
// Canvasing). Tiap kartu = satu katalog publik; "Detail" dan "QR Code"
// membuka/meng-encode link publik (tanpa login) ke PDF A4-nya, lihat
// app/online-catalog/pdf/route.ts. QR memakai gaya yang sama dengan menu QR Code
// (qrcode.react, level H, logo Torch di tengah, download PNG).
const TORCH_LOGO_URL = "https://i.ibb.co.com/dJBmqq1S/TORCH-LOGOS.png";

export default function CatalogPage() {
  const router = useRouter();
  useSessionGuard();
  const [user, setUser] = useState<any>(null);
  const [qrEntry, setQrEntry] = useState<CatalogEntry | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [meta, setMeta] = useState<Record<string, { updated_at: string; updated_by: string }>>({});
  const [notice, setNotice] = useState("");

  const loadMeta = () =>
    fetch("/api/catalog/refresh").then((r) => r.json()).then(setMeta).catch(() => {});
  useEffect(() => { loadMeta(); }, []);

  const [progress, setProgress] = useState("");
  const JSON_CATALOGS = ["jastiper", "revo", "shipper", "bulk"]; // katalog web (JSON), tanpa PDF
  const refreshCatalog = async (entry: CatalogEntry) => {
    if (!user) return;
    setRefreshing(entry.key);
    setNotice("");
    setProgress("");
    try {
      // 1) Utama: PDF dibuat di BROWSER ini lalu diunggah ke Blob (tanpa CPU Vercel). Jastiper tanpa PDF: langsung ke langkah 2.
      if (!JSON_CATALOGS.includes(entry.key)) try {
        const { buildCatalogPdfInBrowser, uploadCatalogPdf } = await import("@/lib/catalogPdfClient");
        const pdf = await buildCatalogPdfInBrowser(entry.key, setProgress);
        setProgress("Mengunggah PDF…");
        await uploadCatalogPdf(entry.key, pdf);
        setNotice(`${entry.name} diperbarui dari sheet.`);
        loadMeta();
        return;
      } catch (e: any) {
        console.warn("Pembuatan PDF di browser gagal, memakai cara server:", e);
        setProgress("Memakai pembuatan di server…");
      }

      // 2) Cadangan: naikkan versi, PDF dibuat server (lebih berat, tapi tetap jalan).
      const res = await fetch("/api/catalog/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: entry.key }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Gagal refresh");
      if (!JSON_CATALOGS.includes(entry.key)) await fetch(`${entry.path}/pdf?v=${j.version}`, { cache: "no-store" }).then((r) => r.arrayBuffer()).catch(() => {});
      setNotice(JSON_CATALOGS.includes(entry.key) ? `${entry.name} diperbarui dari sheet (${j.products} produk).` : `${entry.name} diperbarui dari sheet (via server).`);
      loadMeta();
    } catch (e: any) {
      setNotice(e.message || "Gagal refresh");
    } finally {
      setRefreshing(null);
      setProgress("");
    }
  };

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const parsed = JSON.parse(userData);
    if (!parsed.canvasing) {
      router.push("/dashboard");
      return;
    }
    setUser(parsed);
  }, [router]);

  const publicLink = (entry: CatalogEntry) => `${window.location.origin}${entry.path}`;

  const handleDownloadQr = (entry: CatalogEntry) => {
    setDownloading(true);
    try {
      const qrCanvas = document.getElementById("catalog-qr-canvas") as HTMLCanvasElement | null;
      if (!qrCanvas) throw new Error("QR canvas not found");

      const width = 420;
      const height = 480;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context not available");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = "#e5e7eb";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, width - 2, height - 2);

      const qrSize = 340;
      ctx.drawImage(qrCanvas, (width - qrSize) / 2, 30, qrSize, qrSize);

      ctx.fillStyle = "#111827";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(entry.name, width / 2, qrSize + 60);

      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `QRCode_${entry.name.replace(/\s+/g, "_")}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download QR code:", err);
    } finally {
      setDownloading(false);
    }
  };

  if (!user) return null;

  const refreshLabel = (entry: CatalogEntry) => {
    const at = meta[entry.key]?.updated_at;
    const last = at ? new Date(at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    const mode = entry.manual ? "Refresh manual" : "Otomatis harian";
    return last ? `${mode} · ${last}` : mode;
  };

  return (
    <div className="flex-1 overflow-auto page-bg">
      <div className="mx-auto max-w-7xl p-4">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gray-100">
            <BookOpen className="h-5 w-5 text-gray-700" strokeWidth={2.25} />
          </span>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Catalog</h1>
            <p className="text-xs text-gray-400">Katalog publik — siapa saja yang punya link/QR bisa membukanya</p>
          </div>
        </div>

        {(notice || progress) && <p className="mb-3 rounded-xl bg-gray-100 px-4 py-2 text-xs text-gray-700">{progress || notice}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {CATALOGS.map((entry) => (
            <CatalogCard
              key={entry.key}
              name={entry.name}
              tag={entry.tag}
              icon={entry.icon}
              gradient={entry.gradient}
              onOpen={() => window.open(publicLink(entry), "_blank", "noopener,noreferrer")}
              onQr={() => setQrEntry(entry)}
              link={publicLink(entry)}
              refresh={user?.user_setting && !entry.static ? { label: refreshLabel(entry), loading: refreshing === entry.key, onClick: () => refreshCatalog(entry) } : undefined}
            />
          ))}
        </div>
      </div>

      {qrEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setQrEntry(null)}
        >
          <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">QR Code — {qrEntry.name}</h2>
              <button onClick={() => setQrEntry(null)} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-xl border border-gray-100 p-3">
                <QRCodeCanvas
                  id="catalog-qr-canvas"
                  value={publicLink(qrEntry)}
                  size={200}
                  level="H"
                  imageSettings={{ src: TORCH_LOGO_URL, height: 26, width: 78, excavate: true, crossOrigin: "anonymous" }}
                />
              </div>
              <p className="text-sm font-semibold text-gray-800">{qrEntry.name}</p>
              <Button icon={Download} variant="outline" loading={downloading} onClick={() => handleDownloadQr(qrEntry)} className="w-full">
                Download PNG
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
