"use client";

import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClaimTab } from "@/components/affiliate/ClaimTab";
import { affiliateWaLink, filterAffiliates, options, titleCase, type AffiliateFilter } from "@/lib/affiliateList";
import { Pagination } from "@/components/shared/Pagination";
import { useSortableTable } from "@/hooks/useSortableTable";
import { SortableTh } from "@/components/shared/SortableTh";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { hasTextSelection } from "@/lib/utils";
import { QRCodeCanvas } from "qrcode.react";
import Popup from "@/components/Popup";
import { Button } from "@/components/shared/Button";
import { SearchShortcutHint } from "@/components/shared/SearchShortcutHint";
import { useSearchShortcut } from "@/hooks/useSearchShortcut";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { AffiliateScannerModal } from "@/components/affiliate/AffiliateScannerModal";
import { GlassCard } from "@/components/shared/GlassCard";
import { FilterBar } from "@/components/shared/FilterBar";
import { tableWrapClassGlass, theadClassGlass } from "@/components/shared/tableStyles";
import {
  MasterAffiliate,
  MasterAffiliateData,
  AffiliateStoreListItem,
  AffiliateOrder,
} from "@/types";
import { Modal } from "@/components/shared/Modal";
import { Plus, Pencil, Trash2, Download, ScanLine, QrCode, Eye, Share2 } from "lucide-react";

// Font kartu affiliate (juga dipakai di canvas saat download).
// Dimuat browser lewat stylesheet, bukan next/font/google: pengambilan font saat build pernah menggagalkan deploy
// (Google mengirim URL yang tidak dikenali Turbopack).
const ONEST = "'Onest', sans-serif";
const ONEST_CSS = "https://fonts.googleapis.com/css2?family=Onest:wght@500;700;800&display=swap";

type MainTab = "list" | "orders" | "claims" | "report" | "master";
type ReportSubTab = "affiliate" | "store";
type DataKey = "affiliates" | "data" | "stores" | "orders";
const DATA_URL: Record<DataKey, string> = {
  affiliates: "/api/affiliate/master?type=affiliate",
  data: "/api/affiliate/master?type=data",
  stores: "/api/affiliate/master?type=stores",
  orders: "/api/affiliate/orders",
};
const TAB_DATA: Record<MainTab, DataKey[]> = { list: ["affiliates"], orders: ["orders", "stores"], claims: [], report: ["orders", "affiliates"], master: ["data"] };
const CARDS_PER_PAGE = 12;

const COMMISSION_RATES = ["7%", "10%"];
const REEDEM_STATUSES = ["Belum diproses", "Diproses", "Sudah Redeem"];

function formatRupiah(value: string | number) {
  const number =
    typeof value === "string"
      ? parseInt((value || "0").replace(/[^0-9]/g, "") || "0")
      : value || 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(number);
}

function parseCommissionRate(v: string | undefined | null): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace("%", "").trim());
  return isNaN(n) ? 0 : n;
}

function parseValueOrder(v: string | undefined | null): number {
  if (!v) return 0;
  const n = parseFloat(String(v || "").replace(/[^0-9.-]/g, ""));
  return isNaN(n) ? 0 : n;
}

// Link redirect+tracking (app/r/[uuid]/route.ts) dari menu QR Code — dipakai
// supaya QR tab Master ikut tercatat analitiknya di menu QR Code.
function trackingLink(uuid: string): string {
  if (typeof window === "undefined" || !uuid) return "";
  return `${window.location.origin}/r/${uuid}`;
}

export default function AffiliatePage() {
  const router = useRouter();
  useSessionGuard();
  const [user, setUser] = useState<any>(null);
  const [mainTab, setMainTab] = useState<MainTab>("list");

  const [showPopup, setShowPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState("");
  const [popupType, setPopupType] = useState<"success" | "error">("success");
  const showMessage = (message: string, type: "success" | "error") => {
    setPopupMessage(message);
    setPopupType(type);
    setShowPopup(true);
  };

  // ── Data ────────────────────────────────────────────────────────────────
  const [masterAffiliates, setMasterAffiliates] = useState<MasterAffiliate[]>([]);
  const [masterData, setMasterData] = useState<MasterAffiliateData[]>([]);
  const [storeList, setStoreList] = useState<AffiliateStoreListItem[]>([]);
  const [orders, setOrders] = useState<AffiliateOrder[]>([]);
  // ── Auth + permission gate ─────────────────────────────────────────────
  useEffect(() => {
    const raw = localStorage.getItem("user");
    if (!raw) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const parsed = JSON.parse(raw);
    if (!parsed.affiliate_view) {
      router.push("/dashboard");
      return;
    }
    setUser(parsed);
  }, []);

  // Hemat invocation: data dimuat hanya untuk tab yang dibuka (List Affiliate = 1 permintaan), lalu disimpan.
  const [loaded, setLoaded] = useState<Partial<Record<DataKey, boolean>>>({});
  const requested = useRef(new Set<DataKey>());
  const load = async (keys: DataKey[]) => {
    keys.forEach((k) => requested.current.add(k));
    const setters: Record<DataKey, (d: any) => void> = { affiliates: setMasterAffiliates, data: setMasterData, stores: setStoreList, orders: setOrders };
    await Promise.all(keys.map(async (k) => {
      try {
        const res = await fetch(DATA_URL[k]);
        if (!res.ok) throw new Error();
        setters[k](await res.json());
      } catch {
        requested.current.delete(k); // dicoba lagi saat tab dibuka ulang
        showMessage("Gagal memuat data affiliate", "error");
      } finally {
        setLoaded((l) => ({ ...l, [k]: true }));
      }
    }));
  };

  useEffect(() => {
    if (user) load(TAB_DATA[mainTab].filter((k) => !requested.current.has(k)));
  }, [user, mainTab]);

  const loading = TAB_DATA[mainTab].some((k) => !loaded[k]);
  const fetchAll = () => load(TAB_DATA[mainTab]); // muat ulang data tab aktif setelah simpan/hapus

  if (!user) return null;

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-4 md:p-6">
        <div className="mb-4">
          <h1 className="text-2xl font-bold text-primary">Affiliate</h1>
          <p className="text-xs text-gray-500">Kelola affiliate, order, dan laporan komisi</p>
        </div>

        <GlassCard padding="none" className="px-2 pt-2 mb-4 flex gap-1 overflow-x-auto">
          {(
            [
              ["list", "List Affiliate"],
              ["orders", "Order Affiliate"],
              ["claims", "Claim"],
              ["report", "Report"],
              ["master", "Master"],
            ] as [MainTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setMainTab(key)}
              className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 whitespace-nowrap transition-colors ${
                mainTab === key
                  ? "border-primary text-primary"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {label}
            </button>
          ))}
        </GlassCard>

        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading...</div>
        ) : (
          <>
            {mainTab === "list" && <ListAffiliateTab affiliates={masterAffiliates} />}
            {mainTab === "orders" && (
              <OrderAffiliateTab
                orders={orders}
                storeList={storeList}
                showMessage={showMessage}
                refresh={fetchAll}
              />
            )}
            {mainTab === "claims" && <ClaimTab showMessage={showMessage} />}
            {mainTab === "report" && (
              <ReportTab orders={orders} affiliates={masterAffiliates} />
            )}
            {mainTab === "master" && <MasterTab masterData={masterData} />}
          </>
        )}
      </div>

      <Popup show={showPopup} message={popupMessage} type={popupType} onClose={() => setShowPopup(false)} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ── Tab 1: List Affiliate (business card grid, read-only) ─────────────────
// ─────────────────────────────────────────────────────────────────────────
function ListAffiliateTab({ affiliates }: { affiliates: MasterAffiliate[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { ref: searchRef, shortcutLabel } = useSearchShortcut();
  const [filter, setFilter] = useState<AffiliateFilter>(() => ({
    q: searchParams.get("q") ?? "", store: searchParams.get("store") ?? "", job: searchParams.get("job") ?? "",
    instantion: searchParams.get("instansi") ?? "", from: searchParams.get("from") ?? "", to: searchParams.get("to") ?? "",
  }));
  const [page, setPage] = useState(1);
  const setF = (p: Partial<AffiliateFilter>) => { setFilter((f) => ({ ...f, ...p })); setPage(1); };
  const active = Object.values(filter).some(Boolean);
  // Direktori toko (nama + alamat) untuk kartu download: affiliate_store "karawang" → "Torch Karawang" + alamatnya.
  const [directory, setDirectory] = useState<{ store_location: string; address: string; phone_number?: string }[]>([]);
  useEffect(() => {
    fetch("/api/store-directory").then((r) => (r.ok ? r.json() : [])).then((d) => setDirectory(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);
  // Samakan ejaan kota yang sering beda antara form affiliate dan nama akun toko (jogja/yogya/jogjakarta → yogyakarta).
  const cityKey = (n: string) =>
    (n || "").trim().toLowerCase().replace(/^torch\s+/, "").replace(/\b(jogjakarta|jogja|yogya)\b/g, "yogyakarta").replace(/\s+/g, " ");
  const storeInfo = (name: string) => {
    const key = cityKey(name);
    if (!key) return { name: "", address: "", phone: "" };
    const hit = directory.find((d) => cityKey(d.store_location) === key);
    return {
      name: hit?.store_location || `Torch ${key.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1))}`,
      address: SHORT_ADDRESS[key] || SHORT_ADDRESS[cityKey(hit?.store_location || "")] || hit?.address || "",
      phone: hit?.phone_number || "",
    };
  };

  useEffect(() => {
    const params = new URLSearchParams(Object.entries({ q: filter.q, store: filter.store, job: filter.job, instansi: filter.instantion, from: filter.from, to: filter.to }).filter(([, v]) => v));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [filter, pathname, router]);

  const filtered = useMemo(() => filterAffiliates(affiliates, filter), [affiliates, filter]);
  const stores = useMemo(() => options(affiliates, "affiliate_store"), [affiliates]);
  const jobs = useMemo(() => options(affiliates, "affiliate_job"), [affiliates]);
  const instansi = useMemo(() => options(affiliates, "affiliate_instantion"), [affiliates]);
  // Hanya satu halaman yang digambar (tiap kartu membuat 2 QR), terbaru lebih dulu.
  const totalPages = Math.max(1, Math.ceil(filtered.length / CARDS_PER_PAGE));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * CARDS_PER_PAGE;
  const shown = filtered.slice(start, start + CARDS_PER_PAGE);

  const field = "w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary";
  const label = "block text-xs font-medium text-gray-700 mb-1";

  return (
    <div>
      <FilterBar className="mb-4">
        <div className="grid w-full grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          <div className="col-span-2 min-w-0 md:col-span-3 xl:col-span-6">
            <label className={label}>Search</label>
            <div className="relative max-w-sm">
              <input ref={searchRef} type="text" value={filter.q} onChange={(e) => setF({ q: e.target.value })} placeholder="Cari nama, kode, email, nomor, instansi, atau toko..." className={`${field} pr-11`} />
              <SearchShortcutHint label={shortcutLabel} />
            </div>
          </div>
          <div className="min-w-0">
            <label className={label}>Toko</label>
            <select value={filter.store} onChange={(e) => setF({ store: e.target.value })} className={field}>
              <option value="">Semua toko</option>
              {stores.map((o) => <option key={o.key} value={o.key}>{o.label} ({o.n})</option>)}
            </select>
          </div>
          <div className="min-w-0">
            <label className={label}>Pekerjaan</label>
            <select value={filter.job} onChange={(e) => setF({ job: e.target.value })} className={field}>
              <option value="">Semua pekerjaan</option>
              {jobs.map((o) => <option key={o.key} value={o.key}>{o.label} ({o.n})</option>)}
            </select>
          </div>
          <div className="col-span-2 min-w-0 md:col-span-1">
            <label className={label}>Instansi</label>
            <input list="affiliate-instansi" value={filter.instantion} onChange={(e) => setF({ instantion: e.target.value })} placeholder="Ketik atau pilih" className={field} />
            <datalist id="affiliate-instansi">{instansi.map((o) => <option key={o.key} value={titleCase(o.key)}>{o.n} affiliate</option>)}</datalist>
          </div>
          <div className="min-w-0">
            <label className={label}>Daftar dari</label>
            <input type="date" value={filter.from} onChange={(e) => setF({ from: e.target.value })} className={field} />
          </div>
          <div className="min-w-0">
            <label className={label}>Daftar sampai</label>
            <input type="date" value={filter.to} onChange={(e) => setF({ to: e.target.value })} className={field} />
          </div>
          <div className="col-span-2 flex items-end justify-between gap-2 md:col-span-1">
            <span className="py-1.5 text-xs text-gray-500">{filtered.length} dari {affiliates.length} affiliate</span>
            {active && <button type="button" onClick={() => setF({ q: "", store: "", job: "", instantion: "", from: "", to: "" })} className="min-h-[32px] rounded border border-gray-300 px-2.5 text-xs text-gray-600">Reset</button>}
          </div>
        </div>
      </FilterBar>

      {filtered.length === 0 ? (
        <GlassCard className="p-8 text-center text-sm text-gray-500">
          Tidak ada data affiliate
        </GlassCard>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shown.map((a, i) => (
              <AffiliateCard key={a.id || start + i} affiliate={a} store={storeInfo(a.affiliate_store)} />
            ))}
          </div>
          <div className="mt-4">
            <Pagination currentPage={current} totalPages={totalPages} onPageChange={setPage} rangeLabel={`Menampilkan ${start + 1}–${start + shown.length} dari ${filtered.length} (terbaru di atas)`} />
          </div>
        </>
      )}
    </div>
  );
}

// Alamat singkat untuk banner voucher (kunci = nama kota/toko huruf kecil tanpa "torch"). Toko yang tidak ada di sini
// memakai alamat lengkap dari profil. Tambah/ubah di sini bila ada toko baru.
const SHORT_ADDRESS: Record<string, string> = {
  bandung: "Jl. Lembong No. 30, Braga",
  lembong: "Jl. Lembong No. 30, Braga",
  karawang: "Jl. Kertabumi No.37",
  cirebon: "Jl. Siliwangi No.112",
  yogyakarta: "Jogja City Mall Lantai UG Unit No.48",
  lampung: "Jl. P. Antasari No.67A, Tj. Baru",
  "bandar lampung": "Jl. P. Antasari No.67A, Tj. Baru",
  margonda: "Jl. Margonda Raya No.192",
  depok: "Jl. Margonda Raya No.192",
  pekalongan: "Jl. Urip Sumoharjo No.236",
  purwokerto: "Jl. Profesor DR. HR Boenyamin No.4",
  surabaya: "Jl. Raya Manyar No.06, Baratajaya",
};

function AffiliateCard({ affiliate, store }: { affiliate: MasterAffiliate; store: { name: string; address: string; phone: string } }) {
  const [downloading, setDownloading] = useState(false);
  // QR voucher = chat WhatsApp ke toko (wa.me/62…); tanpa nomor toko → kode voucher saja.
  const waDigits = (store.phone || "").replace(/\D/g, "");
  const waLink = waDigits ? `https://wa.me/${waDigits}` : affiliate.affiliate_code || "";
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const shareLink = affiliateWaLink(affiliate, store, typeof window === "undefined" ? "" : `${window.location.origin}/affiliator`);
  const fileName = `Affiliate_${(affiliate.affiliate_name || "unknown").replace(/\s+/g, "_")}_${affiliate.affiliate_code || ""}.png`;

  // Download = banner voucher (public/affiliate-card.webp, 1654×827): "Kode Voucher : X" di kotak putih, "Klaim kode
  // vouchernya di Store …" + alamat di bawahnya, QR di kanan. Teks digambar di canvas dengan font Onest.
  const buildImage = async (): Promise<string> => {
      const qrCanvas = document.getElementById(`affiliate-qr-hd-${affiliate.id}`) as HTMLCanvasElement | null;
      if (!qrCanvas) throw new Error("QR canvas not found");

      const ff = ONEST;
      await Promise.all([document.fonts.load(`700 40px ${ff}`, "Kode"), document.fonts.load(`800 30px ${ff}`, "Torch"), document.fonts.load(`500 20px ${ff}`, "Alamat")]);
      const img = new Image();
      await new Promise<void>((ok, bad) => { img.onload = () => ok(); img.onerror = () => bad(new Error("banner")); img.src = "/affiliate-card.webp"; });

      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(img, 0, 0);

      // Semua koordinat di bawah dalam skala banner 1654×827; di-scale otomatis bila banner diganti ke ukuran lain (rasio 2:1).
      const k = img.naturalWidth / 1654;
      ctx.save();
      ctx.scale(k, k);

      // Kotak putih kode voucher (x 1005–1587, y 541–620; ikon keranjang di kiri ±1080)
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#0b2a3a";
      let size = 40;
      const codeText = `Kode Voucher : ${affiliate.affiliate_code || "-"}`;
      ctx.font = `700 ${size}px ${ff}`;
      while (ctx.measureText(codeText).width > 460 && size > 20) { size -= 2; ctx.font = `700 ${size}px ${ff}`; }
      ctx.fillText(codeText, 1100, 581);

      // Teks klaim + alamat toko (kiri-bawah kotak); QR di kanan
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#ffffff";
      const wrap = (text: string, maxW: number) => {
        const out: string[] = [];
        let line = "";
        for (const word of text.split(/\s+/).filter(Boolean)) {
          const t = line ? `${line} ${word}` : word;
          if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
        }
        if (line) out.push(line);
        return out;
      };
      let y = 672;
      if (store.name) {
        // Satu baris: "Klaim kode vouchernya di Store <nama toko>"; font mengecil bila terlalu panjang, baru turun baris.
        const claim = `Klaim kode vouchernya di Store ${store.name}`;
        let cs = 21;
        ctx.font = `700 ${cs}px ${ff}`;
        while (ctx.measureText(claim).width > 430 && cs > 15) { cs -= 1; ctx.font = `700 ${cs}px ${ff}`; }
        for (const l of wrap(claim, 430)) { ctx.fillText(l, 1005, y); y += cs + 8; }
        y += 4;
      }
      if (store.address) {
        ctx.font = `500 20px ${ff}`;
        const lines = wrap(store.address, 380);
        lines.slice(0, 3).forEach((l, i) => { ctx.fillText(lines.length > 3 && i === 2 ? `${l}…` : l, 1005, y); y += 26; });
      }

      const tile = 124, tx = 1459, ty = 652;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(tx, ty, tile, tile, 14);
      ctx.fill();
      ctx.drawImage(qrCanvas, tx + 7, ty + 7, tile - 14, tile - 14);
      // Logo Torch di tengah QR (level H tahan ±30% tertutup; lebar logo ±38% QR). Gagal muat → QR polos.
      try {
        const logo = new Image();
        logo.crossOrigin = "anonymous";
        await new Promise<void>((ok, bad) => { logo.onload = () => ok(); logo.onerror = () => bad(new Error("logo")); logo.src = "https://i.ibb.co.com/dJBmqq1S/TORCH-LOGOS.png"; });
        const lw = (tile - 14) * 0.38, lh = lw * (logo.naturalHeight / logo.naturalWidth), pad = 3;
        const cx = tx + tile / 2, cy = ty + tile / 2;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(cx - lw / 2 - pad, cy - lh / 2 - pad, lw + pad * 2, lh + pad * 2, 4);
        ctx.fill();
        ctx.drawImage(logo, cx - lw / 2, cy - lh / 2, lw, lh);
      } catch { /* abaikan */ }
      ctx.restore();

      return canvas.toDataURL("image/png");
  };

  const saveUrl = (url: string) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const run = async (mode: "download" | "preview") => {
    setDownloading(true);
    try {
      const url = await buildImage();
      if (mode === "preview") setPreviewUrl(url);
      else saveUrl(url);
    } catch (err) {
      console.error("Failed to build affiliate card:", err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <GlassCard className="flex items-center gap-4" style={{ fontFamily: ONEST }}>
      <link rel="stylesheet" href={ONEST_CSS} precedence="default" />
      <div className="flex-shrink-0">
        {/* QR resolusi tinggi (tersembunyi) khusus untuk gambar download */}
        <QRCodeCanvas id={`affiliate-qr-hd-${affiliate.id}`} value={waLink} size={400} level="H" className="hidden" />
        <QRCodeCanvas
          id={`affiliate-qr-${affiliate.id}`}
          value={affiliate.affiliate_code || ""}
          size={96}
          level="H"
          imageSettings={{
            // Logo asli 3544x1182px (rasio ~3:1, wordmark memanjang) — jangan
            // dipaksa jadi persegi (sebelumnya 22x22 bikin logo gepeng/rusak),
            // pertahankan rasio aslinya.
            src: "https://i.ibb.co.com/dJBmqq1S/TORCH-LOGOS.png",
            height: 12,
            width: 36,
            excavate: true,
            crossOrigin: "anonymous",
          }}
        />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-gray-800 truncate">{affiliate.affiliate_name}</p>
        <p className="text-xs text-gray-500 truncate">{affiliate.affiliate_number}</p>
        <p className="text-xs font-medium text-primary truncate">{affiliate.affiliate_code}</p>
        {(affiliate.affiliate_job || affiliate.affiliate_instantion || affiliate.affiliate_store) && (
          <p className="mt-0.5 text-[11px] text-gray-400 truncate">
            {[affiliate.affiliate_job, affiliate.affiliate_instantion, affiliate.affiliate_store].filter(Boolean).join(" · ")}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {shareLink ? (
            <a href={shareLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-green-600 bg-green-600 px-3 text-xs font-medium text-[#ffffff] hover:bg-green-700">
              <Share2 className="h-3.5 w-3.5" />Share
            </a>
          ) : (
            <span title="Nomor WA di data tidak valid" className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs text-gray-400">
              <Share2 className="h-3.5 w-3.5" />Nomor WA salah
            </span>
          )}
          <Button size="sm" variant="outline" icon={Eye} onClick={() => run("preview")} loading={downloading}>
            Preview
          </Button>
          <Button size="sm" variant="outline" icon={Download} onClick={() => run("download")} disabled={downloading}>
            Download
          </Button>
        </div>
      </div>
      <Modal
        open={!!previewUrl}
        onClose={() => setPreviewUrl(null)}
        title="Preview Voucher"
        maxWidth="max-w-3xl"
        footer={
          <Button size="sm" icon={Download} onClick={() => previewUrl && saveUrl(previewUrl)}>
            Download
          </Button>
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {previewUrl && <img src={previewUrl} alt="Preview voucher" className="w-full rounded-lg" />}
      </Modal>
    </GlassCard>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ── Tab 2: Order Affiliate (full CRUD) ─────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
interface OrderFormState {
  affiliate_code: string;
  store_name: string;
  sales_order: string;
  order_date: string;
  value_order: string;
  commission_rate: string;
  reedem_status: string;
  note: string;
}

const emptyOrderForm = (): OrderFormState => ({
  affiliate_code: "",
  store_name: "",
  sales_order: "",
  order_date: "",
  value_order: "",
  commission_rate: "7%",
  reedem_status: "Belum diproses",
  note: "",
});

function OrderAffiliateTab({
  orders,
  storeList,
  showMessage,
  refresh,
}: {
  orders: AffiliateOrder[];
  storeList: AffiliateStoreListItem[];
  showMessage: (m: string, t: "success" | "error") => void;
  refresh: () => Promise<void>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { ref: searchRef, shortcutLabel } = useSearchShortcut();
  const [search, setSearch] = useState(searchParams.get("oq") ?? "");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [selected, setSelected] = useState<AffiliateOrder | null>(null);
  const [form, setForm] = useState<OrderFormState>(emptyOrderForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AffiliateOrder | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("oq", search);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [search, pathname, router]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        (o.affiliate_code || "").toLowerCase().includes(q) ||
        (o.store_name || "").toLowerCase().includes(q) ||
        (o.sales_order || "").toLowerCase().includes(q)
    );
  }, [orders, search]);

  const { sorted: sortedFiltered, sortKey, sortDir, toggleSort } = useSortableTable(filtered, "order_date", "desc");

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedFiltered.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedFiltered.length / itemsPerPage);

  const openAdd = () => {
    setForm(emptyOrderForm());
    setShowAddModal(true);
  };

  const openEdit = (order: AffiliateOrder) => {
    setSelected(order);
    setForm({
      affiliate_code: order.affiliate_code || "",
      store_name: order.store_name || "",
      sales_order: order.sales_order || "",
      order_date: order.order_date || "",
      value_order: order.value_order || "",
      commission_rate: order.commission_rate || "7%",
      reedem_status: order.reedem_status || "Belum diproses",
      note: order.note || "",
    });
    setShowEditModal(true);
  };

  // Normalisasi tampilan/pengetikan sales_order — validasi final tetap di
  // server (lihat app/api/affiliate/orders/route.ts), ini cuma UX helper.
  const normalizeSalesOrderClient = (v: string) => {
    const trimmed = (v || "").trim();
    if (!trimmed) return trimmed;
    return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  };

  const validateForm = (): string | null => {
    if (!form.affiliate_code.trim()) return "Kode affiliate wajib diisi";
    if (!form.store_name) return "Store wajib dipilih";
    if (!form.sales_order.trim()) return "Sales order wajib diisi";
    if (!form.order_date) return "Tanggal order wajib diisi";
    if (!form.value_order) return "Value order wajib diisi";
    if (!form.commission_rate) return "Commission rate wajib dipilih";
    return null;
  };

  const logActivity = async (method: string, activity: string, entityId?: string) => {
    try {
      const userData = localStorage.getItem("user");
      const userName = userData ? JSON.parse(userData)?.user_name : undefined;
      await fetch("/api/activity-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: userName, method, activity_log: activity, entity_type: "affiliate_order", entity_id: entityId || "" }),
      });
    } catch {}
  };

  const handleCreate = async () => {
    const err = validateForm();
    if (err) {
      showMessage(err, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/affiliate/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          sales_order: normalizeSalesOrderClient(form.sales_order),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Gagal menambahkan order");
      await logActivity("POST", `Created affiliate order: ${form.sales_order}`, result.uuid);
      showMessage("Order affiliate berhasil ditambahkan", "success");
      setShowAddModal(false);
      await refresh();
    } catch (e: any) {
      showMessage(e.message || "Gagal menambahkan order", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!selected) return;
    const err = validateForm();
    if (err) {
      showMessage(err, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/affiliate/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uuid: selected.uuid,
          ...form,
          sales_order: normalizeSalesOrderClient(form.sales_order),
        }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Gagal memperbarui order");
      await logActivity("PUT", `Updated affiliate order: ${form.sales_order}`, selected.uuid);
      showMessage("Order affiliate berhasil diperbarui", "success");
      setShowEditModal(false);
      setSelected(null);
      await refresh();
    } catch (e: any) {
      showMessage(e.message || "Gagal memperbarui order", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/affiliate/orders?uuid=${encodeURIComponent(deleteTarget.uuid)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      await logActivity("DELETE", `Deleted affiliate order: ${deleteTarget.sales_order}`, deleteTarget.uuid);
      showMessage("Order affiliate berhasil dihapus", "success");
      setDeleteTarget(null);
      await refresh();
    } catch {
      showMessage("Gagal menghapus order", "error");
    } finally {
      setSaving(false);
    }
  };

  const renderFormFields = () => (
    <div className="space-y-3">
      <div>
        <label className="text-xs text-gray-500">Kode Affiliate</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={form.affiliate_code}
            onChange={(e) => setForm((p) => ({ ...p, affiliate_code: e.target.value }))}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
            placeholder="Ketik atau scan kode affiliate"
          />
          <Button type="button" variant="outline" size="icon" icon={ScanLine} onClick={() => setShowScanner(true)} />
        </div>
      </div>
      <div>
        <label className="text-xs text-gray-500">Store</label>
        <select
          value={form.store_name}
          onChange={(e) => setForm((p) => ({ ...p, store_name: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">Pilih store...</option>
          {storeList.map((s) => (
            <option key={s.id} value={s.store_name}>
              {s.store_name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="text-xs text-gray-500">Sales Order</label>
        <input
          type="text"
          value={form.sales_order}
          onChange={(e) => setForm((p) => ({ ...p, sales_order: e.target.value }))}
          onBlur={(e) => setForm((p) => ({ ...p, sales_order: normalizeSalesOrderClient(e.target.value) }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
          placeholder="#SO-0001"
        />
      </div>
      <div>
        <label className="text-xs text-gray-500">Tanggal Order</label>
        <input
          type="date"
          value={form.order_date}
          onChange={(e) => setForm((p) => ({ ...p, order_date: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="text-xs text-gray-500">Value Order (Rp)</label>
        <input
          type="number"
          value={form.value_order}
          onChange={(e) => setForm((p) => ({ ...p, value_order: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
          placeholder="0"
        />
      </div>
      <div>
        <label className="text-xs text-gray-500">Commission Rate</label>
        <select
          value={form.commission_rate}
          onChange={(e) => setForm((p) => ({ ...p, commission_rate: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
        >
          {COMMISSION_RATES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="text-xs text-gray-500">Status Redeem</label>
        <select
          value={form.reedem_status}
          onChange={(e) => setForm((p) => ({ ...p, reedem_status: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
        >
          {REEDEM_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="text-xs text-gray-500">Catatan (opsional)</label>
        <textarea
          value={form.note}
          onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
          rows={2}
        />
      </div>
    </div>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div />
        <Button icon={Plus} onClick={openAdd}>
          Tambah Order
        </Button>
      </div>

      <FilterBar className="mb-4">
        <div className="relative max-w-sm w-full">
          <label className="block text-xs font-medium text-gray-700 mb-1">Search</label>
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode affiliate, store, atau sales order..."
            className="w-full px-2 py-1.5 pr-11 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <SearchShortcutHint label={shortcutLabel} />
        </div>
      </FilterBar>

      <GlassCard padding="none" className="overflow-hidden">
        <div className={tableWrapClassGlass}>
          <table className="w-full text-[11px]">
            <thead className={theadClassGlass}>
              <tr>
                <SortableTh label="Kode Affiliate" active={sortKey === "affiliate_code"} dir={sortDir} onClick={() => toggleSort("affiliate_code")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Store" active={sortKey === "store_name"} dir={sortDir} onClick={() => toggleSort("store_name")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Sales Order" active={sortKey === "sales_order"} dir={sortDir} onClick={() => toggleSort("sales_order")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Tanggal" active={sortKey === "order_date"} dir={sortDir} onClick={() => toggleSort("order_date")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Value" active={sortKey === "value_order"} dir={sortDir} onClick={() => toggleSort("value_order")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Komisi" active={sortKey === "commission_rate"} dir={sortDir} onClick={() => toggleSort("commission_rate")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <SortableTh label="Status" active={sortKey === "reedem_status"} dir={sortDir} onClick={() => toggleSort("reedem_status")} className="px-2 py-1.5 font-semibold text-gray-700" />
                <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {currentItems.map((o) => (
                <tr
                  key={o.uuid}
                  onClick={() => { if (hasTextSelection()) return; router.push(`/affiliate/${o.uuid}`); }}
                  className="border-b hover:bg-gray-50 cursor-pointer"
                >
                  <td className="px-2 py-1 font-medium">{o.affiliate_code}</td>
                  <td className="px-2 py-1">{o.store_name}</td>
                  <td className="px-2 py-1">{o.sales_order}</td>
                  <td className="px-2 py-1">{o.order_date}</td>
                  <td className="px-2 py-1">{formatRupiah(o.value_order)}</td>
                  <td className="px-2 py-1">{o.commission_rate}</td>
                  <td className="px-2 py-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        o.reedem_status === "Sudah Redeem"
                          ? "bg-green-100 text-green-700"
                          : o.reedem_status === "Diproses"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {o.reedem_status}
                    </span>
                  </td>
                  <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => openEdit(o)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500" title="Edit">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setDeleteTarget(o)} className="p-1.5 rounded hover:bg-red-50 text-red-500" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="p-8 text-center text-gray-500">Tidak ada order affiliate</div>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex justify-between items-center px-4 py-3 border-t">
            <div className="text-xs text-gray-600">
              Showing {indexOfFirstItem + 1} to {Math.min(indexOfLastItem, filtered.length)} of {filtered.length} entries
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 text-xs border rounded disabled:opacity-50 hover:bg-gray-50"
              >
                Previous
              </button>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 text-xs border rounded disabled:opacity-50 hover:bg-gray-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </GlassCard>

      {showAddModal && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowAddModal(false)}>
          <div className="bg-white rounded-xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4">Tambah Order Affiliate</h2>
            {renderFormFields()}
            <div className="flex justify-end gap-2 mt-5">
              <Button variant="outline" onClick={() => setShowAddModal(false)}>Batal</Button>
              <Button onClick={handleCreate} loading={saving}>Simpan</Button>
            </div>
          </div>
        </div>
      )}

      {showEditModal && selected && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowEditModal(false)}>
          <div className="bg-white rounded-xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4">Edit Order Affiliate</h2>
            {renderFormFields()}
            <div className="flex justify-end gap-2 mt-5">
              <Button variant="outline" onClick={() => setShowEditModal(false)}>Batal</Button>
              <Button onClick={handleSaveEdit} loading={saving}>Simpan</Button>
            </div>
          </div>
        </div>
      )}

      {showScanner && (
        <AffiliateScannerModal
          onScan={(code) => {
            setForm((p) => ({ ...p, affiliate_code: code }));
            setShowScanner(false);
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      <ConfirmationDialog
        open={!!deleteTarget}
        title="Hapus Order Affiliate?"
        description="Tindakan ini tidak dapat dibatalkan."
        loading={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ── Tab 3: Report (aggregated per affiliate / per store) ──────────────────
// ─────────────────────────────────────────────────────────────────────────
function ReportTab({
  orders,
  affiliates,
}: {
  orders: AffiliateOrder[];
  affiliates: MasterAffiliate[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [subTab, setSubTab] = useState<ReportSubTab>("affiliate");
  const [startDate, setStartDate] = useState(searchParams.get("from") ?? "");
  const [endDate, setEndDate] = useState(searchParams.get("to") ?? "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") ?? "");

  useEffect(() => {
    const params = new URLSearchParams();
    if (startDate) params.set("from", startDate);
    if (endDate) params.set("to", endDate);
    if (statusFilter) params.set("status", statusFilter);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [startDate, endDate, statusFilter, pathname, router]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter && o.reedem_status !== statusFilter) return false;
      if (startDate && o.order_date && o.order_date < startDate) return false;
      if (endDate && o.order_date && o.order_date > endDate) return false;
      return true;
    });
  }, [orders, startDate, endDate, statusFilter]);

  const affiliateNameByCode = useMemo(() => {
    const map: Record<string, string> = {};
    affiliates.forEach((a) => {
      map[(a.affiliate_code || "").trim().toLowerCase()] = a.affiliate_name;
    });
    return map;
  }, [affiliates]);

  const perAffiliate = useMemo(() => {
    const groups: Record<string, { code: string; name: string; count: number; totalValue: number; totalCommission: number }> = {};
    filteredOrders.forEach((o) => {
      const code = o.affiliate_code || "-";
      const key = code.trim().toLowerCase();
      if (!groups[key]) {
        groups[key] = {
          code,
          name: affiliateNameByCode[key] || "-",
          count: 0,
          totalValue: 0,
          totalCommission: 0,
        };
      }
      const value = parseValueOrder(o.value_order);
      const rate = parseCommissionRate(o.commission_rate);
      groups[key].count += 1;
      groups[key].totalValue += value;
      groups[key].totalCommission += (value * rate) / 100;
    });
    return Object.values(groups);
  }, [filteredOrders, affiliateNameByCode]);

  const perStore = useMemo(() => {
    const groups: Record<string, { store: string; count: number; totalValue: number; totalCommission: number }> = {};
    filteredOrders.forEach((o) => {
      const store = o.store_name || "-";
      if (!groups[store]) groups[store] = { store, count: 0, totalValue: 0, totalCommission: 0 };
      const value = parseValueOrder(o.value_order);
      const rate = parseCommissionRate(o.commission_rate);
      groups[store].count += 1;
      groups[store].totalValue += value;
      groups[store].totalCommission += (value * rate) / 100;
    });
    return Object.values(groups);
  }, [filteredOrders]);

  return (
    <div>
      <FilterBar className="mb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Status Redeem</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-white"
            >
              <option value="">Semua status</option>
              {REEDEM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </FilterBar>

      <div className="flex gap-1 mb-4">
        <button
          onClick={() => setSubTab("affiliate")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
            subTab === "affiliate" ? "bg-primary text-white" : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Per Affiliate
        </button>
        <button
          onClick={() => setSubTab("store")}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
            subTab === "store" ? "bg-primary text-white" : "bg-white text-gray-600 border border-gray-200"
          }`}
        >
          Per Store
        </button>
      </div>

      <GlassCard padding="none" className="overflow-hidden">
        <div className={tableWrapClassGlass}>
          {subTab === "affiliate" ? (
            <table className="w-full text-[11px]">
              <thead className={theadClassGlass}>
                <tr>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Kode Affiliate</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Nama</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Order</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Value</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Komisi</th>
                </tr>
              </thead>
              <tbody>
                {perAffiliate.map((row) => (
                  <tr key={row.code} className="border-b hover:bg-gray-50">
                    <td className="px-2 py-1 font-medium">{row.code}</td>
                    <td className="px-2 py-1">{row.name}</td>
                    <td className="px-2 py-1">{row.count}</td>
                    <td className="px-2 py-1">{formatRupiah(row.totalValue)}</td>
                    <td className="px-2 py-1">{formatRupiah(row.totalCommission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-[11px]">
              <thead className={theadClassGlass}>
                <tr>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Store</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Order</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Value</th>
                  <th className="px-2 py-1.5 text-left font-semibold text-gray-700">Total Komisi</th>
                </tr>
              </thead>
              <tbody>
                {perStore.map((row) => (
                  <tr key={row.store} className="border-b hover:bg-gray-50">
                    <td className="px-2 py-1 font-medium">{row.store}</td>
                    <td className="px-2 py-1">{row.count}</td>
                    <td className="px-2 py-1">{formatRupiah(row.totalValue)}</td>
                    <td className="px-2 py-1">{formatRupiah(row.totalCommission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {(subTab === "affiliate" ? perAffiliate.length : perStore.length) === 0 && (
            <div className="p-8 text-center text-gray-500">Tidak ada data untuk filter ini</div>
          )}
        </div>
      </GlassCard>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// ── Tab 4: Master (list + QR for url) ──────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────
function MasterTab({ masterData }: { masterData: MasterAffiliateData[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [qrUuidByUrl, setQrUuidByUrl] = useState<Record<string, string>>({});

  // Supaya QR di tab ini ikut kebaca analitiknya di menu QR Code, tiap item
  // master_data dipetakan ke 1 baris di sheet qr_code (dicari by url, kalau
  // belum ada langsung dibuatkan sekali) — lalu QR-nya digenerate dari LINK
  // TRACKING (/r/<uuid>, lihat app/r/[uuid]/route.ts), bukan url aslinya
  // langsung, supaya tiap scan tercatat di menu QR Code > Analitik.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/qr-code");
        const existing: { uuid: string; url: string }[] = res.ok ? await res.json() : [];
        const map: Record<string, string> = {};
        existing.forEach((q) => {
          if (q.url) map[q.url] = q.uuid;
        });

        for (const d of masterData) {
          if (!d.url || map[d.url]) continue;
          try {
            const createRes = await fetch("/api/qr-code", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: `Master - ${d.data_name || d.url}`, url: d.url }),
            });
            const created = await createRes.json();
            if (createRes.ok && created.uuid) map[d.url] = created.uuid;
          } catch {
            // Biarkan — baris ini akan fallback ke QR url langsung (tidak tercatat).
          }
        }
        if (!cancelled) setQrUuidByUrl(map);
      } catch {
        // Gagal ambil/siapkan qr_code — QR tetap tampil, cuma tanpa tracking.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [masterData]);

  // Sama seperti AffiliateCard.handleDownload di atas — gambar ulang canvas
  // QR (yang sudah termasuk logo Torch) + nama/url ke canvas offscreen,
  // lalu didownload jadi 1 file PNG.
  const handleDownloadMasterQr = (d: MasterAffiliateData, key: string) => {
    setDownloadingKey(key);
    try {
      const qrCanvas = document.getElementById(`master-qr-${key}`) as HTMLCanvasElement | null;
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

      // URL tujuan sengaja TIDAK ditulis di kartu — hanya nama yang tampil.
      ctx.fillStyle = "#111827";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(d.data_name || "-", width / 2, qrSize + 60);

      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `Master_${(d.data_name || "unknown").replace(/\s+/g, "_")}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Failed to download master QR:", err);
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <GlassCard padding="none" className="overflow-hidden">
      {masterData.length === 0 ? (
        <div className="p-8 text-center text-gray-500">Tidak ada master data</div>
      ) : (
        <ul className="divide-y divide-gray-100">
          {masterData.map((d, i) => {
            const key = d.id || String(i);
            const isOpen = expanded === key;
            return (
              <li key={key}>
                <button
                  onClick={() => setExpanded(isOpen ? null : key)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50"
                >
                  <span className="text-sm font-medium text-gray-800">{d.data_name}</span>
                  <QrCode className="w-4 h-4 text-gray-400" />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 flex flex-col items-center gap-2">
                    <QRCodeCanvas
                      id={`master-qr-${key}`}
                      value={d.url ? trackingLink(qrUuidByUrl[d.url]) || d.url : ""}
                      size={140}
                      level="H"
                      imageSettings={{
                        src: "https://i.ibb.co.com/dJBmqq1S/TORCH-LOGOS.png",
                        height: 16,
                        width: 48,
                        excavate: true,
                        crossOrigin: "anonymous",
                      }}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      icon={Download}
                      loading={downloadingKey === key}
                      onClick={() => handleDownloadMasterQr(d, key)}
                    >
                      Download
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}
