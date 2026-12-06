"use client";

import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useSortableTable } from "@/hooks/useSortableTable";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Popup from "@/components/Popup";
import { motion } from "framer-motion";
import { MapPin, Plus, FileDown } from "lucide-react";

import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/shared/Button";
import { Badge } from "@/components/shared/Badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { TableSkeletonRows } from "@/components/shared/LoadingSkeleton";
import { Pagination } from "@/components/shared/Pagination";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";

import { FilterBar } from "@/components/traffic-store/FilterBar";
import { ViewTabs, type TrafficTab } from "@/components/traffic-store/ViewTabs";
import { EntryTable } from "@/components/traffic-store/EntryTable";
import { StoreReport } from "@/components/traffic-store/report/StoreReport";
import { EntryFormModal, type TrafficFormData, isValidPhoneNumber } from "@/components/traffic-store/EntryFormModal";

interface TrafficEntry {
  id: string;
  date: string;
  store_location: string;
  taft_name: string;
  customer_convert: string;
  traffic_source: string;
  wag_addition: string;
  eiger_addition: string;
  organic_addition: string;
  brand_competitor: string;
  intention: string;
  case: string;
  notes: string;
  sales_order: string;
  created_at: string;
  update_at: string;
  // formula columns from sheet (read-only, never written)
  value_order?: string;
  discount_code?: string;
  // ── Revisi Survey (kolom S–Z) ──
  customer_segment?: string;
  product_category?: string;
  product_detail?: string;
  reason_not_buy?: string;
  budget_range?: string;
  alt_purchase_channel?: string;
  reason_buy?: string;
  phone_number?: string;
}

interface MasterRow {
  store_location: string;
  taft_name: string;
  traffic_source: string;
  intention: string;
  case: string;
  wag_addition: string;
  eiger_addition: string;
  organic_addition: string;
  brand_competitor: string;
  // ── Revisi Survey — master lists untuk dropdown ──
  customer_segment?: string;
  product_category?: string;
  reason_not_buy?: string;
  budget_range?: string;
  alt_purchase_channel?: string;
  reason_buy?: string;
}

// formatDate now formats a date value that may be either:
//  - a plain date string "YYYY-MM-DD" (the new `date` field, no time component), or
//  - a full ISO datetime string (legacy created_at fallback)
// It renders date-only values without a time portion.
function formatDate(value: string) {
  if (!value) return "-";
  const months = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  const pad = (n: number) => String(n).padStart(2, "0");
  const hasTime = value.includes("T");
  if (hasTime) {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "-";
    return `${pad(d.getDate())} ${months[d.getMonth()]} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  // date-only "YYYY-MM-DD" — parse manually to avoid timezone shifting the day
  const [y, m, day] = value.split("-").map(Number);
  if (!y || !m || !day) return "-";
  return `${pad(day)} ${months[m - 1]} ${y}`;
}

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const STORE_NAME_MAP: Record<string, string> = {
  cirebon: "Cirebon", jogja: "Jogja", karawaci: "Karawaci", karawang: "Karawang",
  lampung: "Lampung", lembong: "Lembong", makassar: "Makassar", malang: "Malang",
  margonda: "Margonda", medan: "Medan", pekalongan: "Pekalongan", purwokerto: "Purwokerto",
  surabaya: "Surabaya", tambun: "Tambun",
};

function toTitleCase(str: string) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

const EMPTY_FORM: TrafficFormData = {
  date: "",
  taft_name: "",
  customer_convert: "",
  traffic_source: "",
  wag_addition: "",
  eiger_addition: "",
  organic_addition: "",
  brand_competitor: "",
  brand_custom: "",
  intention: "",
  case: "",
  notes: "",
  sales_order: "",
  customer_segment: "",
  product_category: "",
  product_detail: "",
  reason_not_buy: "",
  budget_range: "",
  alt_purchase_channel: "",
  reason_buy: "",
  phone_number: "",
};

export default function TrafficStorePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<TrafficEntry[]>([]);
  const [master, setMaster] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editEntry, setEditEntry] = useState<TrafficEntry | null>(null);
  const [form, setForm] = useState<TrafficFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showPopup, setShowPopup] = useState(false);
  const [popupMsg, setPopupMsg] = useState("");
  const [popupType, setPopupType] = useState<"success" | "error">("success");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  useSessionGuard();

  // Filters — semua multi-select sekarang (array kosong = "Semua"/tidak difilter).
  const [filterStore, setFilterStore] = useState<string[]>(
    searchParams.get("store")?.split(",").filter(Boolean) ?? [],
  );
  const [filterTraffic, setFilterTraffic] = useState<string[]>(
    searchParams.get("traffic")?.split(",").filter(Boolean) ?? [],
  );
  const [filterConvert, setFilterConvert] = useState<string[]>(
    searchParams.get("convert")?.split(",").filter(Boolean) ?? [],
  );
  const [filterCategory, setFilterCategory] = useState<string[]>(
    searchParams.get("cat")?.split(",").filter(Boolean) ?? [],
  );
  const [filterReasonNotBuy, setFilterReasonNotBuy] = useState<string[]>(
    searchParams.get("reason")?.split(",").filter(Boolean) ?? [],
  );
  const [filterSearch, setFilterSearch] = useState(searchParams.get("q") ?? "");
  const [filterDateFrom, setFilterDateFrom] = useState(searchParams.get("from") ?? "");
  const [filterDateTo, setFilterDateTo] = useState(searchParams.get("to") ?? "");

  const [activeTab, setActiveTab] = useState<TrafficTab>("list");

  // ── UI-only addition: modern confirm dialog replacing window.confirm() ──
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) { router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    const parsed = JSON.parse(userData);
    if (!parsed.traffic_store && !parsed.report_store) { router.push("/dashboard"); return; }
    setUser(parsed);
    fetchAll();
  }, []);

  // Rentang tanggal berubah → ambil ulang dari server (data dibatasi per rentang).
  const dateFetchInit = useRef(true);
  useEffect(() => {
    if (dateFetchInit.current) { dateFetchInit.current = false; return; }
    const t = setTimeout(() => { fetchAll(); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterDateFrom, filterDateTo]);

  // Sinkronkan filter aktif ke URL query params supaya kalau user buka detail
  // lalu klik Back, filter yang tadi aktif tidak hilang (dan link-nya bisa
  // di-share/bookmark dengan filter tertentu).
  useEffect(() => {
    const params = new URLSearchParams();
    if (filterStore.length > 0) params.set("store", filterStore.join(","));
    if (filterTraffic.length > 0) params.set("traffic", filterTraffic.join(","));
    if (filterConvert.length > 0) params.set("convert", filterConvert.join(","));
    if (filterCategory.length > 0) params.set("cat", filterCategory.join(","));
    if (filterReasonNotBuy.length > 0) params.set("reason", filterReasonNotBuy.join(","));
    if (filterSearch) params.set("q", filterSearch);
    if (filterDateFrom) params.set("from", filterDateFrom);
    if (filterDateTo) params.set("to", filterDateTo);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [filterStore, filterTraffic, filterConvert, filterCategory, filterReasonNotBuy, filterSearch, filterDateFrom, filterDateTo, pathname, router]);

  const showMessage = (msg: string, type: "success" | "error") => {
    setPopupMsg(msg); setPopupType(type); setShowPopup(true);
  };

  // Server hanya mengirim rentang tanggal (default 30 hari terakhir) — data lama = pilih tanggal.
  const dataQuery = (() => {
    const q = new URLSearchParams();
    if (filterDateFrom) q.set("from", filterDateFrom);
    if (filterDateTo) q.set("to", filterDateTo);
    const qs = q.toString();
    return qs ? `?${qs}` : "";
  })();

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [dataRes, masterRes] = await Promise.all([
        fetch(`/api/traffic-store${dataQuery}`),
        fetch("/api/traffic-store?type=master"),
      ]);
      const dataJson = await dataRes.json();
      const masterJson = await masterRes.json();
      setData(Array.isArray(dataJson) ? dataJson : []);
      setMaster(Array.isArray(masterJson) ? masterJson : []);
    } catch {
      showMessage("Gagal memuat data", "error");
    } finally {
      setLoading(false);
    }
  };

  // ─── Derive user's store ────────────────────────────────────────────────────
  const userStore = useMemo(() => {
    if (!user || master.length === 0) return null;
    const username = user.user_name?.toLowerCase().trim() || "";
    const masterStores = [...new Set(master.map(m => m.store_location).filter(Boolean))];
    const exactMatch = masterStores.find(s => s.toLowerCase().trim() === username);
    if (exactMatch) return exactMatch;
    const partialMatch = masterStores.find(
      s => username.includes(s.toLowerCase().trim()) || s.toLowerCase().trim().includes(username)
    );
    if (partialMatch) return partialMatch;
    const storeKeys = Object.keys(STORE_NAME_MAP);
    const mapMatch = storeKeys.find(
      k => username === k || username === k.replace(/\s/g, "") || username.includes(k)
    );
    return mapMatch || null;
  }, [user, master]);

  const isStoreUser = useMemo(
    () => !!userStore && !!user?.traffic_store && !user?.report_store,
    [userStore, user]
  );

  const taftsForStore = useMemo(() => {
    if (!userStore) return [];
    return master
      .filter(m => m.store_location?.toLowerCase().trim() === userStore.toLowerCase().trim())
      .map(m => m.taft_name)
      .filter(Boolean);
  }, [master, userStore]);

  const trafficSources = useMemo(
    () => [...new Set(master.map(m => m.traffic_source).filter(Boolean))],
    [master]
  );

  const intentions = useMemo(
    () => [...new Set(master.map(m => m.intention).filter(Boolean))],
    [master]
  );

  const wagAdditions = useMemo(
    () => [...new Set(master.map(m => m.wag_addition).filter(Boolean))],
    [master]
  );

  const eigerAdditions = useMemo(
    () => [...new Set(master.map(m => m.eiger_addition).filter(Boolean))],
    [master]
  );

  const organicAdditions = useMemo(
    () => [...new Set(master.map(m => m.organic_addition).filter(Boolean))],
    [master]
  );

  const brandCompetitors = useMemo(
    () => [...new Set(master.map(m => m.brand_competitor).filter(Boolean))],
    [master]
  );

  const casesForIntention = useMemo(() => {
    if (!form.intention) return [];
    return [...new Set(
      master.filter(m => m.intention === form.intention).map(m => m.case).filter(Boolean)
    )];
  }, [master, form.intention]);

  const customerSegments = useMemo(
    () => [...new Set(master.map(m => m.customer_segment).filter(Boolean))] as string[],
    [master]
  );

  const productCategories = useMemo(
    () => [...new Set(master.map(m => m.product_category).filter(Boolean))] as string[],
    [master]
  );

  const reasonsNotBuy = useMemo(
    () => [...new Set(master.map(m => m.reason_not_buy).filter(Boolean))] as string[],
    [master]
  );

  const budgetRanges = useMemo(
    () => [...new Set(master.map(m => m.budget_range).filter(Boolean))] as string[],
    [master]
  );

  const altPurchaseChannels = useMemo(
    () => [...new Set(master.map(m => m.alt_purchase_channel).filter(Boolean))] as string[],
    [master]
  );

  const reasonsBuy = useMemo(
    () => [...new Set(master.map(m => m.reason_buy).filter(Boolean))] as string[],
    [master]
  );

  const allStores = useMemo(
    () => [...new Set(master.map(m => m.store_location).filter(Boolean))].sort(),
    [master]
  );

  const dataProductCategories = useMemo(
    () => [...new Set(data.map(r => r.product_category).filter(Boolean))].sort() as string[],
    [data]
  );

  const dataReasonsNotBuy = useMemo(
    () => [...new Set(data.map(r => r.reason_not_buy).filter(Boolean))].sort() as string[],
    [data]
  );

  // ─── Filtered data ──────────────────────────────────────────────────────────
  const filteredData = useCallback(() => {
    let rows = data.filter(r => r.id);
    if (isStoreUser && userStore) {
      rows = rows.filter(r => r.store_location?.toLowerCase().trim() === userStore.toLowerCase().trim());
    }
    if (filterStore.length > 0 && !isStoreUser) {
      rows = rows.filter(r => filterStore.some(s => r.store_location?.toLowerCase() === s.toLowerCase()));
    }
    if (filterTraffic.length > 0) rows = rows.filter(r => filterTraffic.includes(r.traffic_source || ""));
    if (filterConvert.length > 0) rows = rows.filter(r => filterConvert.includes(r.customer_convert || ""));
    if (filterCategory.length > 0) rows = rows.filter(r => filterCategory.includes(r.product_category || ""));
    if (filterReasonNotBuy.length > 0) rows = rows.filter(r => filterReasonNotBuy.includes(r.reason_not_buy || ""));
    if (filterSearch.trim()) {
      const q = filterSearch.trim().toLowerCase();
      rows = rows.filter(r =>
        r.taft_name?.toLowerCase().includes(q) ||
        r.notes?.toLowerCase().includes(q) ||
        r.product_detail?.toLowerCase().includes(q) ||
        r.product_category?.toLowerCase().includes(q)
      );
    }
    if (filterDateFrom) rows = rows.filter(r => (r.date || "") >= filterDateFrom);
    if (filterDateTo) rows = rows.filter(r => (r.date || "") <= filterDateTo);
    return rows;
  }, [data, filterStore, filterTraffic, filterConvert, filterCategory, filterReasonNotBuy, filterSearch, filterDateFrom, filterDateTo, isStoreUser, userStore]);

  const fd = filteredData();
  const { sorted: sortedFd, sortKey, sortDir, toggleSort } = useSortableTable(fd, "date", "desc");
  const paginated = sortedFd.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openAdd = () => {
    setEditEntry(null);
    setForm({ ...EMPTY_FORM, date: todayStr() });
    setShowForm(true);
  };

  const openEdit = (entry: TrafficEntry) => {
    setEditEntry(entry);
    const isCustomBrand = entry.brand_competitor && !brandCompetitors.includes(entry.brand_competitor) && entry.brand_competitor !== "Lainnya";
    setForm({
      date: entry.date ? entry.date.split("T")[0] : todayStr(),
      taft_name: entry.taft_name,
      customer_convert: entry.customer_convert || "",
      traffic_source: entry.traffic_source,
      wag_addition: entry.wag_addition || "",
      eiger_addition: entry.eiger_addition || "",
      organic_addition: entry.organic_addition || "",
      brand_competitor: isCustomBrand ? "Lainnya" : (entry.brand_competitor || ""),
      brand_custom: isCustomBrand ? entry.brand_competitor : "",
      intention: entry.intention,
      case: entry.case,
      notes: entry.notes,
      sales_order: entry.sales_order || "",
      customer_segment: entry.customer_segment || "",
      product_category: entry.product_category || "",
      product_detail: entry.product_detail || "",
      reason_not_buy: entry.reason_not_buy || "",
      budget_range: entry.budget_range || "",
      alt_purchase_channel: entry.alt_purchase_channel || "",
      reason_buy: entry.reason_buy || "",
      phone_number: entry.phone_number || "",
    });
    setShowForm(true);
  };

  const logActivity = async (method: string, activity: string, entityId?: string) => {
    try {
      await fetch("/api/activity-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: user?.user_name, method, activity_log: activity, entity_type: "traffic_store", entity_id: entityId || "" }),
      });
    } catch {}
  };

  const handleSave = async () => {
    const needsWag = form.traffic_source === "WAG" && !form.wag_addition;
    const needsEiger = form.traffic_source === "Eiger Referral" && !form.eiger_addition;
    const needsOrganic = form.traffic_source === "Walk-in" && !form.organic_addition;
    const needsSalesOrder = form.customer_convert === "Beli" && !form.sales_order?.trim();
    const invalidSalesOrder =
      form.customer_convert === "Beli" &&
      !!form.sales_order?.trim() &&
      !/^#\d+$/.test(form.sales_order.trim());
    const needsReasonNotBuy = form.customer_convert === "Tidak Beli" && !form.reason_not_buy;
    const invalidPhoneNumber =
      form.customer_convert === "Tidak Beli" && !isValidPhoneNumber(form.phone_number);
    const needsBudgetRange =
      form.customer_convert === "Tidak Beli" &&
      ["Harga Di Atas Budget", "Harga Lebih Murah Online", "Menunggu Promo Lebih Besar"].includes(form.reason_not_buy) &&
      !form.budget_range;
    const needsReasonBuy = form.customer_convert === "Beli" && !form.reason_buy;

    if (!form.date) {
      showMessage("Tanggal wajib diisi", "error"); return;
    }
    if (!form.taft_name || !form.traffic_source || !form.intention || !form.case || !form.customer_convert) {
      showMessage("Taft, Status Beli, Traffic Source, Intensi, dan Case wajib diisi", "error"); return;
    }
    if (!form.customer_segment || !form.product_category) {
      showMessage("Segment Customer dan Kategori Produk wajib diisi", "error"); return;
    }
    if (needsWag) { showMessage("Pilih WAG Addition terlebih dahulu", "error"); return; }
    if (needsEiger) { showMessage("Pilih Eiger Addition terlebih dahulu", "error"); return; }
    if (needsOrganic) { showMessage("Pilih Organic Addition terlebih dahulu", "error"); return; }
    if (needsSalesOrder) { showMessage("Sales Order wajib diisi ketika customer membeli", "error"); return; }
    if (invalidSalesOrder) {
      showMessage("Format Sales Order tidak valid. Gunakan format #angka, contoh: #4098769", "error"); return;
    }
    if (needsReasonNotBuy) { showMessage("Alasan Tidak Beli wajib diisi", "error"); return; }
    if (invalidPhoneNumber) {
      showMessage("Nomor telepon wajib diisi dengan format valid (awali 62/08/+62, angka saja, 11-13 digit)", "error"); return;
    }
    if (needsBudgetRange) { showMessage("Budget Range wajib diisi ketika alasan tidak beli terkait harga", "error"); return; }
    if (needsReasonBuy) { showMessage("Alasan Beli wajib diisi ketika customer membeli", "error"); return; }

    setSaving(true);
    try {
      const storeLocation = userStore || (filterStore.length === 1 ? filterStore[0] : "");
      if (!storeLocation && !editEntry) {
        showMessage("Store tidak dikenali", "error"); setSaving(false); return;
      }
      const finalBrand = form.brand_competitor === "Lainnya"
        ? (form.brand_custom?.trim() || "Lainnya")
        : form.brand_competitor;
      const payload = { ...form, brand_competitor: finalBrand };
      delete (payload as any).brand_custom;

      if (editEntry) {
        const res = await fetch("/api/traffic-store", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editEntry.id, ...payload, case: form.case }),
        });
        const result = await res.json();
        if (result.success) {
          await logActivity("PUT", `Updated traffic store entry: ${form.taft_name}`, String(editEntry.id));
          showMessage("Data berhasil diupdate", "success"); setShowForm(false); fetchAll();
        }
        else showMessage(result.error || "Gagal update", "error");
      } else {
        const res = await fetch("/api/traffic-store", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            store_location: storeLocation,
            ...payload,
            case: form.case,
            created_by: user?.user_name,
          }),
        });
        const result = await res.json();
        if (result.success) {
          await logActivity("POST", `Created traffic store entry: ${form.taft_name}`, result.id ? String(result.id) : undefined);
          showMessage("Data berhasil ditambahkan", "success"); setShowForm(false); fetchAll();
        }
        else showMessage(result.error || "Gagal simpan", "error");
      }
    } catch { showMessage("Terjadi kesalahan", "error"); }
    finally { setSaving(false); }
  };

  // Delete flow: same fetch/logic as before, now routed through a confirm
  // dialog (deleteTargetId state) instead of window.confirm().
  const requestDelete = (id: string) => setDeleteTargetId(id);

  const handleDelete = async () => {
    const id = deleteTargetId;
    if (!id) return;
    try {
      const res = await fetch(`/api/traffic-store?id=${id}`, { method: "DELETE" });
      const result = await res.json();
      if (result.success) {
        await logActivity("DELETE", `Deleted traffic store entry ID: ${id}`, id);
        showMessage("Data dihapus", "success"); fetchAll();
      }
      else showMessage(result.error || "Gagal hapus", "error");
    } catch { showMessage("Terjadi kesalahan", "error"); }
    finally { setDeleteTargetId(null); }
  };

  const exportList = () => {
    const headers = ["ID", "Tanggal", "Store", "Taft", "Beli?", "Sales Order", "Traffic Source", "WAG Addition", "Eiger Addition", "Organic Addition", "Brand Competitor", "Intensi", "Case", "Notes", "Value Order", "Discount Code"];
    const rows = fd.map(r => [
      r.id, formatDate(r.date), r.store_location, r.taft_name, r.customer_convert,
      r.sales_order || "",
      r.traffic_source, r.wag_addition, r.eiger_addition, r.organic_addition,
      r.brand_competitor, r.intention, r.case, r.notes,
      r.value_order || "", r.discount_code || "",
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `Traffic_Store_List_${Date.now()}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setFilterStore([]); setFilterTraffic([]); setFilterConvert([]);
    setFilterCategory([]); setFilterReasonNotBuy([]); setFilterSearch("");
    setFilterDateFrom(""); setFilterDateTo(""); setPage(1);
  };

  if (!user) return null;

  return (
    <div className="flex-1 overflow-auto bg-[#F8FAFC]">
      <div className="p-4">
        {/* ── Section header ──────────────────────────────────────────── */}
        <SectionHeader
          icon={MapPin}
          title="Traffic Store"
          description={
            userStore
              ? `Survey traffic dan konversi customer — Store: ${toTitleCase(userStore)}`
              : "Survey traffic toko dan analisis konversi customer."
          }
          actions={
            <>
              {activeTab === "list" && (
                <Button variant="outline" icon={FileDown} onClick={exportList}>
                  Export CSV
                </Button>
              )}
              {user?.traffic_store && (
                <Button icon={Plus} onClick={openAdd}>
                  Tambah Traffic
                </Button>
              )}
            </>
          }
        />

        {/* ── Tabs ─────────────────────────────────────────────────────── */}
        {user?.report_store && (
          <div className="mt-5">
            <ViewTabs active={activeTab} onChange={setActiveTab} />
          </div>
        )}

        <div className="mt-4 space-y-4">
          {activeTab === "list" && !filterDateFrom && !filterDateTo && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              Menampilkan data <b>30 hari terakhir</b>. Pilih rentang tanggal di filter untuk melihat data yang lebih lama.
            </p>
          )}
          {/* ── Shared filter bar ── */}
          {activeTab === "list" && <FilterBar
            isStoreUser={isStoreUser}
            allStores={allStores}
            trafficSources={trafficSources}
            productCategories={dataProductCategories}
            reasonsNotBuy={dataReasonsNotBuy}
            filterStore={filterStore}
            onFilterStoreChange={(v) => { setFilterStore(v); setPage(1); }}
            filterTraffic={filterTraffic}
            onFilterTrafficChange={(v) => { setFilterTraffic(v); setPage(1); }}
            filterConvert={filterConvert}
            onFilterConvertChange={(v) => { setFilterConvert(v); setPage(1); }}
            filterCategory={filterCategory}
            onFilterCategoryChange={(v) => { setFilterCategory(v); setPage(1); }}
            filterReasonNotBuy={filterReasonNotBuy}
            onFilterReasonNotBuyChange={(v) => { setFilterReasonNotBuy(v); setPage(1); }}
            filterSearch={filterSearch}
            onFilterSearchChange={(v) => { setFilterSearch(v); setPage(1); }}
            filterDateFrom={filterDateFrom}
            onFilterDateFromChange={(v) => { setFilterDateFrom(v); setPage(1); }}
            filterDateTo={filterDateTo}
            onFilterDateToChange={(v) => { setFilterDateTo(v); setPage(1); }}
            onReset={resetFilters}
            resultCount={fd.length}
            toTitleCase={toTitleCase}
          />}

          {/* ── LIST TAB ── */}
          {activeTab === "list" && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
              className="glass-card overflow-hidden rounded-2xl">
              {loading ? (
                <TableSkeletonRows />
              ) : fd.length === 0 ? (
                <EmptyState
                  icon={MapPin}
                  title="Belum ada data traffic"
                  description="Mulai dengan menambahkan data survey traffic pertama."
                  action={user?.traffic_store ? <Button icon={Plus} size="sm" onClick={openAdd}>Tambah Traffic</Button> : undefined}
                />
              ) : (
                <>
                  <EntryTable
                    items={paginated}
                    isStoreUser={isStoreUser}
                    canEdit={!!user?.traffic_store}
                    onEdit={openEdit}
                    onDelete={requestDelete}
                    formatDate={formatDate}
                    toTitleCase={toTitleCase}
                    sortKey={sortKey}
                    sortDir={sortDir}
                    toggleSort={(key) => toggleSort(key as keyof TrafficEntry)}
                  />
                  <Pagination
                    currentPage={page}
                    totalPages={Math.ceil(fd.length / PAGE_SIZE)}
                    onPageChange={setPage}
                    rangeLabel={`${Math.min((page - 1) * PAGE_SIZE + 1, fd.length)}–${Math.min(page * PAGE_SIZE, fd.length)} dari ${fd.length}`}
                  />
                </>
              )}
            </motion.div>
          )}

          {/* ── REPORT TAB ── */}
          {activeTab === "report" && user?.report_store && <StoreReport />}
        </div>

        {/* ── Form Modal ── */}
        <EntryFormModal
          mode={editEntry ? "edit" : "add"}
          open={showForm}
          onClose={() => setShowForm(false)}
          form={form}
          onChange={setForm}
          storeLabel={userStore || undefined}
          taftsForStore={taftsForStore}
          trafficSources={trafficSources}
          wagAdditions={wagAdditions}
          eigerAdditions={eigerAdditions}
          organicAdditions={organicAdditions}
          brandCompetitors={brandCompetitors}
          intentions={intentions}
          casesForIntention={casesForIntention}
          customerSegments={customerSegments}
          productCategories={productCategories}
          reasonsNotBuy={reasonsNotBuy}
          budgetRanges={budgetRanges}
          altPurchaseChannels={altPurchaseChannels}
          reasonsBuy={reasonsBuy}
          saving={saving}
          onSubmit={handleSave}
          toTitleCase={toTitleCase}
        />

        {/* Delete confirmation */}
        <ConfirmationDialog
          open={!!deleteTargetId}
          title="Hapus data ini?"
          description="Data traffic ini akan dihapus permanen."
          confirmLabel="Hapus"
          onConfirm={handleDelete}
          onCancel={() => setDeleteTargetId(null)}
        />

        <Popup show={showPopup} message={popupMsg} type={popupType} onClose={() => setShowPopup(false)} />
      </div>
    </div>
  );
}