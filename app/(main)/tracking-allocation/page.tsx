"use client";

// Tracking Allocation: pelacakan Transfer/Issue antar toko (MR → STE di ERP). Data: sheet tracking_allocation
// lewat /api/tracking-allocation. Store/Merchant hanya melihat baris tokonya; izin tracking_allocation_all melihat semua.
import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check, ChevronDown, Download, History, Plus, Pencil, Trash2, Truck, ExternalLink, Search, AlertTriangle } from "lucide-react";
import { visiblePoll } from "@/lib/poll";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useSortableTable } from "@/hooks/useSortableTable";
import { cachedJson } from "@/lib/metaCache";
import { normStore } from "@/lib/shipmentVisibility";
import Popup from "@/components/Popup";
import { Button } from "@/components/shared/Button";
import { Modal } from "@/components/request-tracking/Modal";
import { ConfirmationDialog } from "@/components/request-tracking/ConfirmationDialog";
import { ActivityHistory } from "@/components/shared/ActivityHistory";
import { EmptyState } from "@/components/request-tracking/EmptyState";
import { Pagination } from "@/components/request-tracking/Pagination";
import { FieldLabel, FieldHint, inputClass } from "@/components/request-tracking/FormField";
import {
  ALLOC_TYPES, DOC_STATUSES, PROGRESS_STEPS, erpDocLink, steMissing, validateAllocation,
  type AllocationRow, type AllocationInput,
} from "@/lib/trackingAllocation";

type Row = AllocationRow & { _can_delete?: boolean };

const todayWib = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const dateLabel = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || "");
  if (!m) return v || "—";
  const mon = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"][+m[2] - 1];
  return `${m[3]} ${mon} ${m[1]}`;
};

const STATUS_CLASS: Record<string, string> = {
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Reject: "bg-red-50 text-red-700 border-red-200",
};
const statusClass = (s: string) => STATUS_CLASS[s] ?? "bg-amber-50 text-amber-700 border-amber-200";
const PROGRESS_CLASS: Record<string, string> = {
  Diajukan: "bg-gray-100 text-gray-600 border-gray-200",
  Dikirim: "bg-blue-50 text-blue-700 border-blue-200",
  Diterima: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Selesai: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

function Pill({ text, cls }: { text: string; cls: string }) {
  if (!text) return null;
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{text}</span>;
}

function ErpLink({ kind, no }: { kind: "MR" | "STE"; no: string }) {
  const url = erpDocLink(kind, no);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={`Buka ${no} di ERP`}
      aria-label={`Buka ${no} di ERP`}
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-blue-500 transition-colors hover:bg-blue-100"
    >
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

// Badge status yang bisa diklik: <select> berbentuk pill (dialog pilihan bawaan di HP), simpan langsung saat dipilih.
function StatusPicker({ value, busy, onChange, options = DOC_STATUSES, cls = statusClass(value) }: { value: string; busy?: boolean; onChange: (v: string) => void; options?: readonly string[]; cls?: string }) {
  return (
    <span className={`relative inline-flex items-center ${busy ? "opacity-50" : ""}`}>
      <select
        value={value}
        disabled={busy}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Ubah status"
        title="Klik untuk ubah status"
        className={`cursor-pointer appearance-none rounded-full border py-0.5 pl-2 pr-5 text-[10px] font-semibold outline-none focus:ring-2 focus:ring-primary/20 ${cls}`}
      >
        {!value && <option value="">Pilih status</option>}
        {options.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1.5 h-2.5 w-2.5 opacity-60" />
    </span>
  );
}

// Input kecil untuk mengisi No STE langsung di tabel (Enter atau tombol centang menyimpan).
function SteInput({ busy, onSave }: { busy?: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState("");
  const go = () => { if (v.trim()) onSave(v.trim()); };
  return (
    <span className={`inline-flex items-center gap-1 ${busy ? "opacity-50" : ""}`}>
      <input
        value={v}
        disabled={busy}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") go(); }}
        onClick={(e) => e.stopPropagation()}
        placeholder="MAT-STE-2026-…"
        aria-label="No STE"
        className="w-32 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-[11px] outline-none focus:border-primary/40 focus:bg-white focus:ring-2 focus:ring-primary/10"
      />
      <button type="button" onClick={go} disabled={busy || !v.trim()} title="Simpan No STE" aria-label="Simpan No STE" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white disabled:opacity-40"><Check className="h-3.5 w-3.5" /></button>
    </span>
  );
}

function DocCell({ kind, no, status, missing, busy, onStatus, onSaveNo }: { kind: "MR" | "STE"; no: string; status: string; missing?: boolean; busy?: boolean; onStatus?: (v: string) => void; onSaveNo?: (v: string) => void }) {
  if (!no) {
    return (
      <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap">
        {missing
          ? <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600"><AlertTriangle className="h-3 w-3" />STE belum dibuat</span>
          : !onSaveNo && <span className="text-gray-300">—</span>}
        {onSaveNo && <div><SteInput busy={busy} onSave={onSaveNo} /></div>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 md:flex-nowrap">
      <div className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-gray-800">
        <span className="break-all">{no}</span>
        <ErpLink kind={kind} no={no} />
      </div>
      {onStatus ? <StatusPicker value={status} busy={busy} onChange={onStatus} /> : <Pill text={status} cls={statusClass(status)} />}
    </div>
  );
}

const emptyForm = () => ({
  id: "", date: todayWib(), store: "", pic: "", type: "Transfer", from_store: "", to_store: "", qty: "",
  mr_no: "", mr_status: "Need HO Approval", ste_no: "", ste_status: "", progress: "Diajukan",
  need: "", resi: "", sales_order: "", delivery_note: "",
});

export default function TrackingAllocationPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<string[]>([]);
  const [tafts, setTafts] = useState<{ store_name: string; taft_name: string }[]>([]);
  const [search, setSearch] = useState("");
  const [progressFilter, setProgressFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [mrFilter, setMrFilter] = useState("all");
  const [steFilter, setSteFilter] = useState("all");
  const [storeFilter, setStoreFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [popup, setPopup] = useState<{ show: boolean; message: string; type: "success" | "error" }>({ show: false, message: "", type: "success" });
  useSessionGuard();

  const isAll = !!user?.tracking_allocation_all;
  const toast = (message: string, type: "success" | "error") => setPopup({ show: true, message, type });

  useEffect(() => {
    const raw = localStorage.getItem("user");
    if (!raw) { router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`); return; }
    const u = JSON.parse(raw);
    if (!u.tracking_allocation && !u.tracking_allocation_all) { router.push("/dashboard"); return; }
    setUser(u);
    fetch("/api/store-directory").then((r) => (r.ok ? r.json() : [])).then((d) => setStores(d.map((s: any) => s.store_location).filter(Boolean))).catch(() => {});
    cachedJson<any[]>("/api/attendance/meta?type=taft_list").then(setTafts).catch(() => {});
  }, [router]);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/tracking-allocation");
      if (res.ok) setData(await res.json());
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchData();
    return visiblePoll(fetchData, 300_000);
  }, [user, fetchData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((r) => {
      if (progressFilter === "ste" ? !steMissing(r) : progressFilter !== "all" && r.progress !== progressFilter) return false;
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (mrFilter !== "all" && r.mr_status !== mrFilter) return false;
      if (steFilter !== "all" && r.ste_status !== steFilter) return false;
      if (storeFilter !== "all" && ![r.store, r.from_store, r.to_store].some((x) => normStore(x) === normStore(storeFilter))) return false;
      if (dateFrom && String(r.date) < dateFrom) return false;
      if (dateTo && String(r.date) > dateTo) return false;
      if (!q) return true;
      return [r.store, r.pic, r.from_store, r.to_store, r.mr_no, r.ste_no, r.need, r.resi, r.sales_order, r.delivery_note]
        .some((v) => String(v ?? "").toLowerCase().includes(q));
    });
  }, [data, search, progressFilter, typeFilter, mrFilter, steFilter, storeFilter, dateFrom, dateTo]);

  // Pilihan toko untuk filter = semua toko yang muncul di data yang boleh dilihat.
  const storeOptions = useMemo(
    () => [...new Set(data.flatMap((r) => [r.store, r.from_store, r.to_store]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id")),
    [data]
  );
  const filterActive = progressFilter !== "all" || typeFilter !== "all" || mrFilter !== "all" || steFilter !== "all" || storeFilter !== "all" || !!dateFrom || !!dateTo || !!search;
  const resetFilters = () => {
    setSearch(""); setProgressFilter("all"); setTypeFilter("all"); setMrFilter("all"); setSteFilter("all");
    setStoreFilter("all"); setDateFrom(""); setDateTo(""); setPage(1);
  };

  const { sorted, sortKey, sortDir, toggleSort } = useSortableTable(filtered, "date", "desc");
  const perPage = 25;
  const totalPages = Math.ceil(sorted.length / perPage);
  const items = sorted.slice((page - 1) * perPage, page * perPage);

  // Toko pengisi: akun Store/Merchant dikunci ke tokonya; admin memilih.
  const formStore = isAll ? form.store : user?.name || "";
  const picOptions = useMemo(
    () => tafts.filter((t) => normStore(t.store_name) === normStore(formStore)).map((t) => t.taft_name).filter(Boolean),
    [tafts, formStore]
  );

  const openAdd = () => {
    // Pengirim & penerima dipilih bebas (toko bisa meminta atau mengirim), jadi tidak ada isian awal.
    setForm(emptyForm());
    setFormError("");
    setShowForm(true);
  };
  const openEdit = (r: Row) => {
    setForm({ ...emptyForm(), ...(Object.fromEntries(Object.keys(emptyForm()).map((k) => [k, String((r as any)[k] ?? "")])) as any) });
    setFormError(""); setShowForm(true);
  };

  // Kirim ke server. 409 "duplicate" = No MR/STE sudah dipakai baris lain → tanya dulu, ulangi dengan confirm_duplicate.
  const [dup, setDup] = useState<{ message: string; retry: () => void } | null>(null);
  const send = async (method: "POST" | "PUT", body: any, okMsg: string, onOk?: () => void, onErr?: (m: string) => void): Promise<void> => {
    try {
      const res = await fetch("/api/tracking-allocation", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409 && j.duplicate) {
        setDup({ message: j.error, retry: () => { setDup(null); void send(method, { ...body, confirm_duplicate: true }, okMsg, onOk, onErr); } });
        return;
      }
      if (!res.ok) { (onErr ?? ((m) => toast(m, "error")))(j.error || "Gagal menyimpan"); return; }
      toast(okMsg, "success");
      window.dispatchEvent(new Event("pending:refresh")); // angka "STE belum dibuat" di sidebar
      onOk?.();
      await fetchData();
    } catch {
      (onErr ?? ((m) => toast(m, "error")))("Gagal menyimpan, coba lagi");
    }
  };

  const submit = async () => {
    const payload = { ...form, store: formStore };
    const err = validateAllocation(payload as AllocationInput, isAll);
    if (err) { setFormError(err); return; }
    setSaving(true);
    await send(form.id ? "PUT" : "POST", payload, form.id ? "Data diperbarui" : "Data ditambahkan", () => setShowForm(false), setFormError);
    setSaving(false);
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/tracking-allocation?id=${deleteTarget.id}`, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) toast(j.error || "Gagal menghapus", "error");
      else { toast("Data dihapus", "success"); fetchData(); }
    } catch {
      toast("Gagal menghapus", "error");
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const [busyId, setBusyId] = useState("");
  const patchRow = async (r: Row, field: "mr_status" | "ste_status" | "progress" | "ste_no", value: string, okMsg?: string) => {
    if (value === r[field]) return;
    setBusyId(`${r.id}:${field}`);
    const label = field === "progress" ? "Progres" : field === "mr_status" ? "Status MR" : "Status STE";
    await send("PUT", { id: r.id, [field]: value }, okMsg ?? `${label} diubah ke ${value}`);
    setBusyId("");
  };
  const changeStatus = (r: Row, field: "mr_status" | "ste_status" | "progress", value: string) => patchRow(r, field, value);

  // Export Excel: seluruh data yang sedang terfilter (bukan hanya halaman ini). Dimuat dinamis supaya xlsx tidak ikut bundle halaman.
  const wib = (iso: string) => {
    const t = new Date(iso);
    return isNaN(t.getTime()) ? iso || "" : t.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour12: false });
  };
  const exportExcel = async () => {
    const XLSX = await import("xlsx");
    const rows = sorted.map((r) => ({
      "Tanggal": r.date, "Toko": r.store, "PIC": r.pic, "Tipe": r.type,
      "Pengirim": r.from_store, "Penerima": r.to_store, "Qty": Number(r.qty) || r.qty,
      "No MR": r.mr_no, "Status MR": r.mr_status, "No STE": r.ste_no, "Status STE": r.ste_status,
      "Progres": r.progress, "Kebutuhan": r.need, "No Resi": r.resi, "Sales Order": r.sales_order, "Delivery Note": r.delivery_note,
      "Dibuat oleh": r.created_by, "Dibuat (WIB)": wib(r.created_at), "Diubah oleh": r.update_by, "Diubah (WIB)": wib(r.update_at),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [12, 18, 16, 10, 18, 18, 6, 20, 22, 20, 22, 11, 36, 18, 16, 16, 14, 19, 14, 19].map((wch) => ({ wch }));
    ws["!autofilter"] = { ref: ws["!ref"] || "A1" };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Tracking Allocation");
    XLSX.writeFile(wb, `tracking-allocation_${todayWib()}.xlsx`);
  };

  const [historyRow, setHistoryRow] = useState<Row | null>(null);
  // "Buat shipment": buka Request Shipment dengan pengirim/penerima/nomor dokumen terisi (STE diutamakan, sebab itu dokumen kirimnya).
  const makeShipment = (r: Row) => {
    const q = new URLSearchParams({ new: "1", sender: r.from_store, receiver: r.to_store, so: r.ste_no || r.mr_no });
    router.push(`/request-tracking?${q}`);
  };

  const missingCount = data.filter(steMissing).length;
  if (!user) return null;
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const th = (key: keyof Row, label: string) => (
    <th onClick={() => toggleSort(key)} className="cursor-pointer whitespace-nowrap px-1.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
      {label}{sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
    </th>
  );
  const route = (r: Row) => (
    <>
      <span className="font-medium text-gray-800">{r.from_store}</span>
      {r.to_store && <span className="text-gray-400"> → {r.to_store}</span>}
    </>
  );
  const actions = (r: Row) => (
    <div className="flex items-center gap-1">
      {user.request_tracking && !r.resi && (r.mr_no || r.ste_no) && (
        <button onClick={() => makeShipment(r)} title="Buat resi (request shipment)" aria-label="Buat resi" className="flex h-9 w-9 items-center justify-center rounded-lg text-blue-500 hover:bg-blue-50 md:h-7 md:w-7"><Truck className="h-3.5 w-3.5" /></button>
      )}
      <button onClick={() => setHistoryRow(r)} title="Riwayat" aria-label="Riwayat" className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 md:h-7 md:w-7"><History className="h-3.5 w-3.5" /></button>
      <button onClick={() => openEdit(r)} title="Edit" aria-label="Edit" className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 md:h-7 md:w-7"><Pencil className="h-3.5 w-3.5" /></button>
      {r._can_delete && (
        <button onClick={() => setDeleteTarget(r)} title="Hapus" aria-label="Hapus" className="flex h-9 w-9 items-center justify-center rounded-lg text-red-500 hover:bg-red-50 md:h-7 md:w-7"><Trash2 className="h-3.5 w-3.5" /></button>
      )}
    </div>
  );

  return (
    <div className="flex-1 overflow-auto bg-[#F8FAFC]">
      <div className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 text-base font-semibold text-gray-900">
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            Tracking Allocation
          </h1>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" icon={Download} onClick={exportExcel} disabled={sorted.length === 0}>Export</Button>
            <Button size="sm" icon={Plus} onClick={openAdd}>Tambah</Button>
          </div>
        </div>

        {missingCount > 0 && (
          <button
            onClick={() => { setProgressFilter("ste"); setPage(1); }}
            className="mt-2 flex w-full items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-left text-xs font-medium text-red-700"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {missingCount} MR sudah Approved dan STE-nya belum dibuat. Klik untuk melihat.
          </button>
        )}

        <div className="mt-2 flex flex-col gap-2 xl:flex-row xl:items-center">
          <div className="relative xl:w-64 xl:shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Cari toko, PIC, No MR/STE, resi, SO, DN, kebutuhan..." className={`${inputClass()} pl-9`} />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:flex xl:items-center xl:[&>*]:min-w-0 xl:[&>*]:flex-1">
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} aria-label="Filter tipe" className={inputClass()}>
              <option value="all">Semua tipe</option>
              {ALLOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={progressFilter} onChange={(e) => { setProgressFilter(e.target.value); setPage(1); }} aria-label="Filter progres" className={inputClass()}>
              <option value="all">Semua progres</option>
              {PROGRESS_STEPS.map((p) => <option key={p} value={p}>{p}</option>)}
              <option value="ste">STE belum dibuat</option>
            </select>
            <select value={mrFilter} onChange={(e) => { setMrFilter(e.target.value); setPage(1); }} aria-label="Filter status MR" className={inputClass()}>
              <option value="all">Status MR: semua</option>
              {DOC_STATUSES.map((st) => <option key={st} value={st}>MR: {st}</option>)}
            </select>
            <select value={steFilter} onChange={(e) => { setSteFilter(e.target.value); setPage(1); }} aria-label="Filter status STE" className={inputClass()}>
              <option value="all">Status STE: semua</option>
              {DOC_STATUSES.map((st) => <option key={st} value={st}>STE: {st}</option>)}
            </select>
            <select value={storeFilter} onChange={(e) => { setStoreFilter(e.target.value); setPage(1); }} aria-label="Filter toko" className={inputClass()}>
              <option value="all">Semua toko</option>
              {storeOptions.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} aria-label="Dari tanggal" title="Dari tanggal" className={inputClass()} />
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} aria-label="Sampai tanggal" title="Sampai tanggal" className={inputClass()} />
            {filterActive && <Button variant="outline" size="sm" onClick={resetFilters}>Reset filter</Button>}
          </div>
          {filterActive && <p className="shrink-0 text-[11px] text-gray-400">{sorted.length} dari {data.length} data</p>}
        </div>

        <div className="glass-card mt-2 overflow-hidden rounded-xl">
          {loading ? (
            <div className="py-16 text-center text-xs text-gray-400">Memuat...</div>
          ) : sorted.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} title="Belum ada data" description="Tambahkan Transfer atau Issue pertama." />
          ) : (
            <>
              {/* Desktop: tabel */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full whitespace-nowrap text-xs" data-stack="off">
                  <thead className="border-b border-gray-100 bg-gray-50/60">
                    <tr>
                      {th("date", "Tanggal")}{th("store", "Toko / PIC")}{th("type", "Tipe")}{th("from_store", "Pengirim → Penerima")}
                      {th("qty", "Qty")}{th("mr_no", "MR")}{th("ste_no", "STE")}{th("progress", "Progres")}
                      <th className="px-1.5 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">Kebutuhan</th>
                      <th className="px-1.5 py-1 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">Resi / SO / DN</th>
                      <th className="px-1.5 py-1" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {items.map((r) => (
                      <tr key={r.id} className="align-middle leading-tight hover:bg-gray-50/60">
                        <td className="whitespace-nowrap px-1.5 py-1 text-gray-700">{dateLabel(r.date)}</td>
                        <td className="px-1.5 py-1"><span className="font-medium text-gray-800">{r.store}</span>{r.pic && <span className="text-[11px] text-gray-400"> · {r.pic}</span>}</td>
                        <td className="px-1.5 py-1"><Pill text={r.type} cls={r.type === "Transfer" ? "bg-sky-50 text-sky-700 border-sky-200" : "bg-violet-50 text-violet-700 border-violet-200"} /></td>
                        <td className="px-1.5 py-1">{route(r)}</td>
                        <td className="px-1.5 py-1 font-semibold text-gray-800">{r.qty}</td>
                        <td className="px-1.5 py-1"><DocCell kind="MR" no={r.mr_no} status={r.mr_status} busy={busyId === `${r.id}:mr_status`} onStatus={(v) => changeStatus(r, "mr_status", v)} /></td>
                        <td className="px-1.5 py-1"><DocCell kind="STE" no={r.ste_no} status={r.ste_status} missing={steMissing(r)} busy={busyId === `${r.id}:ste_status` || busyId === `${r.id}:ste_no`} onStatus={(v) => changeStatus(r, "ste_status", v)} onSaveNo={(v) => patchRow(r, "ste_no", v, "No STE disimpan")} /></td>
                        <td className="px-1.5 py-1"><StatusPicker value={r.progress || "Diajukan"} options={PROGRESS_STEPS} cls={PROGRESS_CLASS[r.progress] ?? PROGRESS_CLASS.Diajukan} busy={busyId === `${r.id}:progress`} onChange={(v) => changeStatus(r, "progress", v)} /></td>
                        <td className="max-w-[110px] truncate px-1.5 py-1 text-gray-600" title={r.need}>{r.need || "—"}</td>
                        <td className="px-1.5 py-1 text-[11px] text-gray-600">
                          {[r.resi && `Resi: ${r.resi}`, r.sales_order && `SO: ${r.sales_order}`, r.delivery_note && `DN: ${r.delivery_note}`].filter(Boolean).join(" · ") || "—"}
                        </td>
                        <td className="px-1.5 py-1">{actions(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile: kartu */}
              <div className="divide-y divide-gray-100 md:hidden">
                {items.map((r) => (
                  <div key={r.id} className="space-y-2 p-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-gray-400">{dateLabel(r.date)} · {r.store}{r.pic ? ` · ${r.pic}` : ""}</div>
                        <div className="mt-0.5">{route(r)}</div>
                      </div>
                      {actions(r)}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill text={r.type} cls={r.type === "Transfer" ? "bg-sky-50 text-sky-700 border-sky-200" : "bg-violet-50 text-violet-700 border-violet-200"} />
                      <StatusPicker value={r.progress || "Diajukan"} options={PROGRESS_STEPS} cls={PROGRESS_CLASS[r.progress] ?? PROGRESS_CLASS.Diajukan} busy={busyId === `${r.id}:progress`} onChange={(v) => changeStatus(r, "progress", v)} />
                      <span className="font-semibold text-gray-800">Qty {r.qty}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><div className="mb-1 text-[10px] font-semibold uppercase text-gray-400">MR</div><DocCell kind="MR" no={r.mr_no} status={r.mr_status} busy={busyId === `${r.id}:mr_status`} onStatus={(v) => changeStatus(r, "mr_status", v)} /></div>
                      <div><div className="mb-1 text-[10px] font-semibold uppercase text-gray-400">STE</div><DocCell kind="STE" no={r.ste_no} status={r.ste_status} missing={steMissing(r)} busy={busyId === `${r.id}:ste_status` || busyId === `${r.id}:ste_no`} onStatus={(v) => changeStatus(r, "ste_status", v)} onSaveNo={(v) => patchRow(r, "ste_no", v, "No STE disimpan")} /></div>
                    </div>
                    {r.need && <div className="text-gray-600">Kebutuhan: {r.need}</div>}
                    {(r.resi || r.sales_order || r.delivery_note) && (
                      <div className="text-[11px] text-gray-500">{[r.resi && `Resi: ${r.resi}`, r.sales_order && `SO: ${r.sales_order}`, r.delivery_note && `DN: ${r.delivery_note}`].filter(Boolean).join(" · ")}</div>
                    )}
                  </div>
                ))}
              </div>
              <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} rangeLabel={`${(page - 1) * perPage + 1}–${Math.min(page * perPage, sorted.length)} dari ${sorted.length} entri`} />
            </>
          )}
        </div>

        <ConfirmationDialog
          open={!!deleteTarget}
          title="Hapus data ini?"
          description={deleteTarget ? `${deleteTarget.type} ${deleteTarget.mr_no || deleteTarget.id} akan dihapus permanen.` : undefined}
          loading={deleting}
          onConfirm={doDelete}
          onCancel={() => setDeleteTarget(null)}
        />

        <Modal
          open={!!historyRow}
          onClose={() => setHistoryRow(null)}
          icon={History}
          title="Riwayat perubahan"
          description={historyRow ? `${historyRow.type} ${historyRow.mr_no || historyRow.id}` : undefined}
        >
          {historyRow && <ActivityHistory entityType="tracking_allocation" entityId={historyRow.id} />}
        </Modal>

        <Modal
          open={showForm}
          onClose={() => setShowForm(false)}
          icon={ArrowLeftRight}
          title={form.id ? "Edit Tracking Allocation" : "Tambah Tracking Allocation"}
          maxWidth="max-w-2xl"
          footer={
            <>
              <Button variant="outline" className="flex-1" onClick={() => setShowForm(false)}>Batal</Button>
              <Button className="flex-1" loading={saving} onClick={submit}>Simpan</Button>
            </>
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel required>Tanggal</FieldLabel>
              <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className={inputClass()} />
            </div>
            <div>
              <FieldLabel required>Toko pengisi</FieldLabel>
              {isAll ? (
                <select value={form.store} onChange={(e) => set("store", e.target.value)} className={inputClass()}>
                  <option value="">Pilih toko</option>
                  {stores.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              ) : (
                <input value={formStore} readOnly className={`${inputClass()} cursor-not-allowed opacity-70`} />
              )}
            </div>
            <div>
              <FieldLabel>PIC</FieldLabel>
              {picOptions.length > 0 ? (
                <select value={form.pic} onChange={(e) => set("pic", e.target.value)} className={inputClass()}>
                  <option value="">Pilih PIC</option>
                  {form.pic && !picOptions.includes(form.pic) && <option value={form.pic}>{form.pic}</option>}
                  {picOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              ) : (
                <input value={form.pic} onChange={(e) => set("pic", e.target.value)} placeholder="Nama PIC" className={inputClass()} />
              )}
            </div>
            <div>
              <FieldLabel required>Tipe</FieldLabel>
              <select value={form.type} onChange={(e) => set("type", e.target.value)} className={inputClass()}>
                {ALLOC_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required>Store pengirim</FieldLabel>
              <select value={form.from_store} onChange={(e) => set("from_store", e.target.value)} className={inputClass()}>
                <option value="">Pilih toko</option>
                {form.from_store && !stores.includes(form.from_store) && <option value={form.from_store}>{form.from_store}</option>}
                {stores.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required={form.type === "Transfer"}>Store penerima</FieldLabel>
              <select value={form.to_store} onChange={(e) => set("to_store", e.target.value)} className={inputClass()}>
                <option value="">{form.type === "Issue" ? "— (tanpa penerima)" : "Pilih toko"}</option>
                {form.to_store && !stores.includes(form.to_store) && <option value={form.to_store}>{form.to_store}</option>}
                {stores.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required>Qty</FieldLabel>
              <input type="number" min={1} inputMode="numeric" value={form.qty} onChange={(e) => set("qty", e.target.value)} className={inputClass()} />
            </div>
            <div>
              <FieldLabel>Progres</FieldLabel>
              <select value={form.progress} onChange={(e) => set("progress", e.target.value)} className={inputClass()}>
                {PROGRESS_STEPS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required={!isAll}>No MR</FieldLabel>
              <div className="flex items-center gap-1">
                <input value={form.mr_no} onChange={(e) => set("mr_no", e.target.value)} placeholder="MAT-MR-2026-00123" className={inputClass()} />
                <ErpLink kind="MR" no={form.mr_no} />
              </div>
              <FieldHint hint={isAll ? "Admin boleh mengosongkan" : `Wajib untuk ${form.type}`} />
            </div>
            <div>
              <FieldLabel>Status MR</FieldLabel>
              <select value={form.mr_status} onChange={(e) => set("mr_status", e.target.value)} className={inputClass()}>
                {DOC_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {form.mr_status === "Approved" && <FieldHint hint="Saat Approved, toko pengirim dan penerima diberi notifikasi untuk membuat STE" />}
            </div>
            <div>
              <FieldLabel required={form.mr_status === "Approved" && !isAll}>No STE</FieldLabel>
              <div className="flex items-center gap-1">
                <input value={form.ste_no} onChange={(e) => set("ste_no", e.target.value)} placeholder="MAT-STE-2026-00123" className={inputClass()} />
                <ErpLink kind="STE" no={form.ste_no} />
              </div>
            </div>
            <div>
              <FieldLabel>Status STE</FieldLabel>
              <select value={form.ste_status} onChange={(e) => set("ste_status", e.target.value)} className={inputClass()}>
                <option value="">—</option>
                {DOC_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <FieldLabel>Kebutuhan</FieldLabel>
              <textarea value={form.need} onChange={(e) => set("need", e.target.value)} rows={2} className={inputClass()} />
            </div>
            <div>
              <FieldLabel>No Resi</FieldLabel>
              <input value={form.resi} onChange={(e) => set("resi", e.target.value)} className={inputClass()} />
            </div>
            <div>
              <FieldLabel>Sales Order</FieldLabel>
              <input value={form.sales_order} onChange={(e) => set("sales_order", e.target.value)} className={inputClass()} />
            </div>
            <div>
              <FieldLabel>Delivery Note</FieldLabel>
              <input value={form.delivery_note} onChange={(e) => set("delivery_note", e.target.value)} className={inputClass()} />
            </div>
          </div>
          {formError && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">{formError}</p>}
        </Modal>

        <ConfirmationDialog
          open={!!dup}
          title="No MR/STE sudah tercatat"
          description={dup?.message}
          confirmLabel="Tetap simpan"
          danger={false}
          onConfirm={() => dup?.retry()}
          onCancel={() => setDup(null)}
        />

        <Popup show={popup.show} message={popup.message} type={popup.type} onClose={() => setPopup((p) => ({ ...p, show: false }))} />
      </div>
    </div>
  );
}
