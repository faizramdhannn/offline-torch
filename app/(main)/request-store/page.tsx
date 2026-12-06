"use client";

import { askConfirm } from "@/lib/dialog";
import { visiblePoll } from "@/lib/poll";
import HistoryToggle from "@/components/shared/HistoryToggle";
import { withHistory } from "@/lib/historyFlag";
import { usePushNotification } from "@/hooks/usePushNotification";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useState, useEffect, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { hasTextSelection } from "@/lib/utils";
import { compressImageFile } from "@/lib/compressImage";
import Popup from "@/components/Popup";
import { useSearchShortcut } from "@/hooks/useSearchShortcut";
import { SearchShortcutHint } from "@/components/shared/SearchShortcutHint";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/shared/Button";
import { GlassCard } from "@/components/shared/GlassCard";
import { FilterBar } from "@/components/shared/FilterBar";
import { tableWrapClassGlass, theadClassGlass } from "@/components/shared/tableStyles";
import { CopyButton } from "@/components/request-tracking/DomainBadges";
import { ErpLinkButton } from "@/components/shared/ErpLinkButton";
import { useSortableTable } from "@/hooks/useSortableTable";
import { SortableTh } from "@/components/shared/SortableTh";

interface RequestItem {
  id: string;
  date: string;
  requester: string;
  assigned_to: string;
  reason_request: string;
  notes: string;
  status: string;
  created_by: string;
  update_by: string;
  created_at: string;
  update_at: string;
  sales_order?: string;
  delivery_note?: string;
  sales_invoice?: string;
  image_url?: string;
}

interface DropdownData {
  requesters: string[];
  assignees: { label: string; value: string }[];
  reasons: string[];
}

export default function RequestStorePage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<RequestItem[]>([]);
  const [dropdownData, setDropdownData] = useState<DropdownData>({
    requesters: [],
    assignees: [],
    reasons: [],
  });
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<RequestItem | null>(null);
  const [showPopup, setShowPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState("");
  const [popupType, setPopupType] = useState<"success" | "error">("success");
  const [currentPage, setCurrentPage] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  useSessionGuard();
  usePushNotification(user?.user_name ?? null); 

  // ─── Filter state ──────────────────────────────────────────────────────────
  const [filterDateFrom, setFilterDateFrom] = useState(searchParams.get("from") ?? "");
  const [filterDateTo, setFilterDateTo] = useState(searchParams.get("to") ?? "");
  const [filterDoc, setFilterDoc] = useState(searchParams.get("doc") ?? "");
  const [filterStatus, setFilterStatus] = useState(searchParams.get("status") ?? "");
  const [filterRequester, setFilterRequester] = useState(searchParams.get("requester") ?? "");
  const [filterReason, setFilterReason] = useState(searchParams.get("reason") ?? "");
  const { ref: searchRef, shortcutLabel } = useSearchShortcut();

  const itemsPerPage = 25;

  // File refs
  const addFileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);
  const [addImageFile, setAddImageFile] = useState<File | null>(null);
  const [editImageFile, setEditImageFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    requester: "",
    assigned_to: "",
    reason_request: "",
    notes: "",
    sales_order: "",
    delivery_note: "",
    sales_invoice: "",
  });

  const [editForm, setEditForm] = useState({
    date: "",
    requester: "",
    assigned_to: "",
    reason_request: "",
    notes: "",
    status: "Pending",
    sales_order: "",
    delivery_note: "",
    sales_invoice: "",
    image_url: "",
  });

  // ─── Auth & init ──────────────────────────────────────────────────────────
  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) { router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    const parsedUser = JSON.parse(userData);
    if (!parsedUser.request) { router.push("/dashboard"); return; }
    setUser(parsedUser);
    fetchDropdowns();
  }, []);

  // ─── Polling ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    let isMounted = true;

    const fetchData = async () => {
      try {
        const res = await fetch(withHistory("/api/request-store", "request-store"));
        if (res.ok && isMounted) {
          setData(await res.json());
          setLoading(false);
        }
      } catch {}
    };

    fetchData();
    const stopPoll = visiblePoll(fetchData, 300_000);
    return () => { isMounted = false; stopPoll(); };
  }, [user]);

  // ─── Helpers ──────────────────────────────────────────────────────────────
  const showMessage = (message: string, type: "success" | "error") => {
    setPopupMessage(message);
    setPopupType(type);
    setShowPopup(true);
  };

  const fetchDropdowns = async () => {
    try {
      const res = await fetch("/api/master-dropdown");
      if (res.ok) setDropdownData(await res.json());
    } catch {}
  };

  const playSound = (file: string) => {
    try { new Audio(file).play(); } catch {}
  };

  const logActivity = async (method: string, activity: string, entityId?: string) => {
    if (!user) return;
    try {
      await fetch("/api/activity-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: user.user_name, method, activity_log: activity, entity_type: "request_store", entity_id: entityId || "" }),
      });
    } catch {}
  };

  const sendPushNotification = async (params: {
    assignedTo?: string;
    requesterUsername?: string;
    title: string;
    body: string;
  }) => {
    try {
      await fetch("/api/push-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
    } catch {}
  };

  // ─── Status Change ────────────────────────────────────────────────────────
  const handleStatusChange = async (item: RequestItem, newStatus: string) => {
    setUpdatingStatus(item.id);
    try {
      const res = await fetch("/api/request-store", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: newStatus, update_by: user.user_name }),
      });

      if (res.ok) {
        setData((prev) => prev.map((d) => d.id === item.id ? { ...d, status: newStatus } : d));
        if (newStatus === "Completed") {
          playSound("/button.mp3");
          await sendPushNotification({
            requesterUsername: item.created_by,
            title: "Request Selesai",
            body: `Request "${item.reason_request}" sudah diselesaikan oleh ${user.user_name}`,
          });
        }
        await logActivity("PUT", `Status request ID: ${item.id} → ${newStatus}`, String(item.id));
      } else {
        showMessage("Gagal update status", "error");
      }
    } catch {
      showMessage("Gagal update status", "error");
    } finally {
      setUpdatingStatus(null);
    }
  };

  // ─── Add ──────────────────────────────────────────────────────────────────
  const handleAdd = async () => {
    if (!form.date || !form.requester || !form.assigned_to || !form.reason_request) {
      showMessage("Please fill all required fields", "error");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("date", form.date);
      fd.append("requester", form.requester);
      fd.append("assigned_to", form.assigned_to);
      fd.append("reason_request", form.reason_request);
      fd.append("notes", form.notes);
      fd.append("created_by", user.user_name);
      fd.append("sales_order", form.sales_order);
      fd.append("delivery_note", form.delivery_note);
      fd.append("sales_invoice", form.sales_invoice);
      if (addImageFile) fd.append("image", await compressImageFile(addImageFile));

      const res = await fetch("/api/request-store", { method: "POST", body: fd });

      if (res.ok) {
        const created = await res.json().catch(() => null);
        await sendPushNotification({
          assignedTo: form.assigned_to,
          title: "Request Baru Untukmu",
          body: `${form.requester}: ${form.reason_request}`,
        });
        showMessage("Request berhasil dibuat", "success");
        playSound("/add.mp3");
        setShowAddModal(false);
        resetAddForm();
        await logActivity("POST", `Created request: ${form.reason_request} → ${form.assigned_to}`, created?.id ? String(created.id) : undefined);
        const fresh = await fetch(withHistory("/api/request-store", "request-store"));
        if (fresh.ok) setData(await fresh.json());
      } else {
        showMessage("Gagal membuat request", "error");
      }
    } catch {
      showMessage("Gagal membuat request", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAddForm = () => {
    setForm({ date: new Date().toISOString().split("T")[0], requester: "", assigned_to: "", reason_request: "", notes: "", sales_order: "", delivery_note: "", sales_invoice: "" });
    setAddImageFile(null);
    if (addFileRef.current) addFileRef.current.value = "";
  };

  // ─── Edit ─────────────────────────────────────────────────────────────────
  const handleEdit = async () => {
    if (!selectedItem) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("id", selectedItem.id);
      fd.append("date", editForm.date);
      fd.append("requester", editForm.requester);
      fd.append("assigned_to", editForm.assigned_to);
      fd.append("reason_request", editForm.reason_request);
      fd.append("notes", editForm.notes);
      fd.append("status", editForm.status);
      fd.append("update_by", user.user_name);
      fd.append("sales_order", editForm.sales_order);
      fd.append("delivery_note", editForm.delivery_note);
      fd.append("sales_invoice", editForm.sales_invoice);
      fd.append("image_url", editForm.image_url);
      if (editImageFile) fd.append("image", await compressImageFile(editImageFile));

      const res = await fetch("/api/request-store", { method: "PUT", body: fd });

      if (res.ok) {
        if (editForm.status === "Completed" && selectedItem.status !== "Completed") {
          playSound("/button.mp3");
          await sendPushNotification({
            requesterUsername: selectedItem.created_by,
            title: "Request Selesai",
            body: `Request "${selectedItem.reason_request}" sudah diselesaikan`,
          });
        }
        if (editForm.assigned_to !== selectedItem.assigned_to && editForm.status === "Pending") {
          await sendPushNotification({
            assignedTo: editForm.assigned_to,
            title: "Request Ditugaskan ke Kamu",
            body: `${editForm.requester}: ${editForm.reason_request}`,
          });
        }

        showMessage("Request berhasil diupdate", "success");
        setShowEditModal(false);
        setSelectedItem(null);
        setEditImageFile(null);
        if (editFileRef.current) editFileRef.current.value = "";
        await logActivity("PUT", `Updated request ID: ${selectedItem.id}`, String(selectedItem.id));
        const fresh = await fetch(withHistory("/api/request-store", "request-store"));
        if (fresh.ok) setData(await fresh.json());
      } else {
        showMessage("Gagal update request", "error");
      }
    } catch {
      showMessage("Gagal update request", "error");
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Delete ───────────────────────────────────────────────────────────────
  const handleDelete = async (item: RequestItem) => {
    if (!await askConfirm("Cancel dan hapus request ini?")) return;
    try {
      const res = await fetch(`/api/request-store?id=${item.id}`, { method: "DELETE" });
      if (res.ok) {
        setData((prev) => prev.filter((d) => d.id !== item.id));
        playSound("/delete.mp3");
        showMessage("Request dihapus", "success");
        await logActivity("DELETE", `Deleted request ID: ${item.id}`, String(item.id));
      } else {
        showMessage("Gagal menghapus request", "error");
      }
    } catch {
      showMessage("Gagal menghapus request", "error");
    }
  };

  const openEdit = (item: RequestItem) => {
    setSelectedItem(item);
    setEditForm({
      date: item.date,
      requester: item.requester,
      assigned_to: item.assigned_to,
      reason_request: item.reason_request,
      notes: item.notes || "",
      status: item.status,
      sales_order: item.sales_order || "",
      delivery_note: item.delivery_note || "",
      sales_invoice: item.sales_invoice || "",
      image_url: item.image_url || "",
    });
    setEditImageFile(null);
    setShowEditModal(true);
  };

  // ─── Filtered data & Pagination ───────────────────────────────────────────
  const canEdit = user?.edit_request;

  const filteredData = (() => {
    let result = canEdit ? data : data.filter((d) => d.created_by === user?.user_name);

    // Filter by date range
    if (filterDateFrom) {
      result = result.filter((d) => d.date >= filterDateFrom);
    }
    if (filterDateTo) {
      result = result.filter((d) => d.date <= filterDateTo);
    }

    // Filter by status (Pending / Completed / ...)
    if (filterStatus) {
      result = result.filter((d) => (d.status || "") === filterStatus);
    }

    if (filterRequester) {
      result = result.filter((d) => (d.requester || "").trim() === filterRequester);
    }
    if (filterReason) {
      result = result.filter((d) => (d.reason_request || "").trim() === filterReason);
    }

    // Filter by SO / DN / SI (case-insensitive)
    if (filterDoc.trim()) {
      const q = filterDoc.trim().toLowerCase();
      result = result.filter(
        (d) =>
          (d.sales_order || "").toLowerCase().includes(q) ||
          (d.delivery_note || "").toLowerCase().includes(q) ||
          (d.sales_invoice || "").toLowerCase().includes(q)
      );
    }

    return result;
  })();

  useEffect(() => {
    const params = new URLSearchParams();
    if (filterDateFrom) params.set("from", filterDateFrom);
    if (filterDateTo) params.set("to", filterDateTo);
    if (filterDoc) params.set("doc", filterDoc);
    if (filterStatus) params.set("status", filterStatus);
    if (filterRequester) params.set("requester", filterRequester);
    if (filterReason) params.set("reason", filterReason);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [filterDateFrom, filterDateTo, filterDoc, filterStatus, filterRequester, filterReason, pathname, router]);

  const handleClearFilters = () => {
    setFilterDateFrom("");
    setFilterDateTo("");
    setFilterDoc("");
    setFilterStatus("");
    setFilterRequester("");
    setFilterReason("");
    setCurrentPage(1);
  };

  const hasActiveFilter = filterDateFrom || filterDateTo || filterDoc.trim() || filterStatus || filterRequester || filterReason;
  // Pilihan status diambil dari data (Pending, Completed, dst.) supaya status baru otomatis ikut.
  const statusOptions = Array.from(new Set(["Pending", "Completed", ...data.map((d) => d.status).filter(Boolean)]));

  // Pilihan Requester & Reason diambil dari data yang boleh dilihat user (bukan daftar tetap) supaya nilai baru ikut otomatis.
  const scopedData = canEdit ? data : data.filter((d) => d.created_by === user?.user_name);
  const distinctSorted = (vals: string[]) =>
    Array.from(new Set(vals.map((v) => (v || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, "id"));
  const requesterOptions = distinctSorted(scopedData.map((d) => d.requester));
  const reasonOptions = distinctSorted(scopedData.map((d) => d.reason_request));

  const { sorted: sortedData, sortKey, sortDir, toggleSort } = useSortableTable(filteredData, "date", "desc");

  const indexOfLast = currentPage * itemsPerPage;
  const indexOfFirst = indexOfLast - itemsPerPage;
  const currentItems = sortedData.slice(indexOfFirst, indexOfLast);
  const totalPages = Math.ceil(sortedData.length / itemsPerPage);

  if (!user) return null;

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  // ─── Shared form fields ───────────────────────────────────────────────────
  const renderDocFields = (
    vals: { sales_order: string; delivery_note: string; sales_invoice: string },
    setter: (k: string, v: string) => void
  ) => (
    <div className="grid grid-cols-3 gap-2">
      {[
        { key: "sales_order", label: "Sales Order" },
        { key: "delivery_note", label: "Delivery Note" },
        { key: "sales_invoice", label: "Sales Invoice" },
      ].map(({ key, label }) => (
        <div key={key}>
          <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
          <input
            type="text"
            value={(vals as any)[key]}
            onChange={(e) => setter(key, e.target.value)}
            placeholder={`e.g. ${key === "sales_order" ? "#464140" : key === "delivery_note" ? "MP-DN-2026-..." : "MP-SINV-..."}`}
            className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      ))}
    </div>
  );

return (
  <div className="flex-1 overflow-auto">
    <div className="p-4">
      <div className="flex-1 overflow-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-bold text-primary">Request Store</h1>
            <div className="flex items-center gap-3">
              {user.request && (
                <Button
                  icon={Plus}
                  onClick={() => setShowAddModal(true)}
                >
                  Add Request
                </Button>
              )}
            </div>
          </div>

          {/* ── Filter Bar ─────────────────────────────────────────────────── */}
          <HistoryToggle mod="request-store" className="mb-2" />
          <FilterBar className="mb-3">
            <div className="flex items-center gap-1.5">
              <label className="text-[10px] text-gray-400 whitespace-nowrap">Date From</label>
              <input
                type="date"
                value={filterDateFrom}
                onChange={(e) => { setFilterDateFrom(e.target.value); setCurrentPage(1); }}
                className="px-1.5 py-1 border border-gray-300 rounded text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-gray-300 text-[11px]">—</span>
              <label className="text-[10px] text-gray-400 whitespace-nowrap">Date To</label>
              <input
                type="date"
                value={filterDateTo}
                onChange={(e) => { setFilterDateTo(e.target.value); setCurrentPage(1); }}
                className="px-1.5 py-1 border border-gray-300 rounded text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="w-px h-4 bg-gray-200" />

            <div className="relative">
              <svg
                className="absolute left-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400"
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
              </svg>
              <input
                ref={searchRef}
                type="text"
                value={filterDoc}
                onChange={(e) => { setFilterDoc(e.target.value); setCurrentPage(1); }}
                placeholder="Cari SO / DN / SI..."
                className="pl-6 pr-11 py-1 border border-gray-300 rounded text-[11px] w-44 focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <SearchShortcutHint label={shortcutLabel} />
            </div>

            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setCurrentPage(1); }}
              className="px-1.5 py-1 border border-gray-300 rounded text-[11px] bg-white focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Semua status</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            <select
              value={filterRequester}
              onChange={(e) => { setFilterRequester(e.target.value); setCurrentPage(1); }}
              className="px-1.5 py-1 border border-gray-300 rounded text-[11px] bg-white max-w-[9rem] focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Semua requester</option>
              {requesterOptions.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>

            <select
              value={filterReason}
              onChange={(e) => { setFilterReason(e.target.value); setCurrentPage(1); }}
              className="px-1.5 py-1 border border-gray-300 rounded text-[11px] bg-white max-w-[9rem] focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">Semua reason</option>
              {reasonOptions.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>

            {hasActiveFilter && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={X}
                  onClick={handleClearFilters}
                  className="text-[11px]"
                >
                  Clear
                </Button>
                <span className="text-[10px] text-gray-400">
                  {filteredData.length} result{filteredData.length !== 1 ? "s" : ""}
                </span>
              </>
            )}
          </FilterBar>

          <GlassCard padding="none" className="overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-gray-500">Loading...</div>
            ) : (
              <>
                <div className={tableWrapClassGlass}>
                  <table className="w-full text-[11px] table-fixed">
                    <thead className={theadClassGlass}>
                      <tr>
                        <SortableTh label="Date" active={sortKey === "date"} dir={sortDir} onClick={() => toggleSort("date")} className="px-2 py-1.5 font-semibold text-gray-700 w-[88px]" />
                        <SortableTh label="Requester" active={sortKey === "requester"} dir={sortDir} onClick={() => toggleSort("requester")} className="px-2 py-1.5 font-semibold text-gray-700 w-[76px]" />
                        <SortableTh label="Assigned To" active={sortKey === "assigned_to"} dir={sortDir} onClick={() => toggleSort("assigned_to")} className="px-2 py-1.5 font-semibold text-gray-700 w-[70px]" />
                        <SortableTh label="Reason" active={sortKey === "reason_request"} dir={sortDir} onClick={() => toggleSort("reason_request")} className="px-2 py-1.5 font-semibold text-gray-700 w-[80px]" />
                        <th className="px-2 py-1.5 text-left font-semibold text-gray-700 w-[120px]">SO</th>
                        <th className="px-2 py-1.5 text-left font-semibold text-gray-700 w-[110px]">DN</th>
                        <th className="px-2 py-1.5 text-left font-semibold text-gray-700 w-[110px]">SI</th>
                        <th className="px-2 py-1.5 text-left font-semibold text-gray-700 w-[140px]">Notes</th>
                        <th className="px-2 py-1.5 text-center font-semibold text-gray-700 w-[36px]">Foto</th>
                        <SortableTh label="Status" active={sortKey === "status"} dir={sortDir} onClick={() => toggleSort("status")} className="px-2 py-1.5 font-semibold text-gray-700 w-[130px]" />
                        <th className="px-2 py-1.5 text-left font-semibold text-gray-700 w-[80px]">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentItems.map((item, idx) => {
                        const docQ = filterDoc.trim().toLowerCase();
                        const highlight = (val: string) => {
                          if (!docQ || !val) return val || "-";
                          const i = val.toLowerCase().indexOf(docQ);
                          if (i === -1) return val;
                          return (
                            <>
                              {val.slice(0, i)}
                              <mark className="bg-yellow-200 text-yellow-900 rounded px-0.5">{val.slice(i, i + docQ.length)}</mark>
                              {val.slice(i + docQ.length)}
                            </>
                          );
                        };

                        return (
                          <tr
                            key={item.id}
                            onClick={() => { if (hasTextSelection()) return; router.push(`/request-store/${item.id}`); }}
                            className={`border-b cursor-pointer ${idx % 2 === 0 ? "bg-white" : "row-stripe"} hover:bg-gray-100`}
                          >
                            <td className="px-2 py-1 text-gray-600 whitespace-nowrap">{item.date}</td>
                            <td className="truncate overflow-hidden whitespace-nowrap px-2 py-1 text-gray-700" title={item.requester}>
                              {item.requester}
                            </td>
                            <td className="truncate overflow-hidden whitespace-nowrap px-2 py-1 text-gray-700" title={item.assigned_to}>
                              {item.assigned_to}
                            </td>
                            <td className="truncate overflow-hidden whitespace-nowrap px-2 py-1 text-gray-700" title={item.reason_request}>
                              {item.reason_request}
                            </td>
                            <td className="overflow-hidden px-2 py-1 font-mono text-[10px] text-gray-600" onClick={(e) => e.stopPropagation()}>
                              {item.sales_order ? (
                                <span className="flex items-center gap-1">
                                  <span className="min-w-0 flex-1 truncate whitespace-nowrap" title={item.sales_order}>
                                    {highlight(item.sales_order)}
                                  </span>
                                  <CopyButton text={item.sales_order} id={`so-${item.id}`} copiedId={copiedId} onCopy={handleCopy} />
                                </span>
                              ) : "-"}
                            </td>
                            <td className="overflow-hidden px-2 py-1 font-mono text-[10px] text-gray-600" onClick={(e) => e.stopPropagation()}>
                              {item.delivery_note ? (
                                <span className="flex items-center gap-1">
                                  <span className="min-w-0 flex-1 truncate whitespace-nowrap" title={item.delivery_note}>
                                    {highlight(item.delivery_note)}
                                  </span>
                                  <ErpLinkButton type="delivery-note" value={item.delivery_note} />
                                </span>
                              ) : "-"}
                            </td>
                            <td className="overflow-hidden px-2 py-1 font-mono text-[10px] text-gray-600" onClick={(e) => e.stopPropagation()}>
                              {item.sales_invoice ? (
                                <span className="flex items-center gap-1">
                                  <span className="min-w-0 flex-1 truncate whitespace-nowrap" title={item.sales_invoice}>
                                    {highlight(item.sales_invoice)}
                                  </span>
                                  <ErpLinkButton type="sales-invoice" value={item.sales_invoice} />
                                </span>
                              ) : "-"}
                            </td>
                            <td className="px-2 py-1 text-gray-600 truncate overflow-hidden max-w-[140px]" title={item.notes}>
                              {item.notes || "-"}
                            </td>
                            <td className="px-2 py-1 text-center" onClick={(e) => e.stopPropagation()}>
                              {item.image_url ? (
                                <a
                                  href={item.image_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-600 transition-colors"
                                  title="Lihat foto"
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                  </svg>
                                </a>
                              ) : (
                                <span className="text-gray-300">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2 py-1" onClick={(e) => e.stopPropagation()}>
                              {canEdit ? (
                                <div className="inline-flex flex-nowrap gap-0.5">
                                  <button
                                    onClick={() => item.status !== "Pending" && handleStatusChange(item, "Pending")}
                                    disabled={updatingStatus === item.id || item.status === "Pending"}
                                    title="Pending"
                                    className={`rounded px-1 py-0.5 text-[9px] font-medium leading-tight transition-all ${
                                      item.status === "Pending"
                                        ? "bg-yellow-100 text-yellow-800 ring-1 ring-yellow-400 cursor-default"
                                        : "bg-gray-100 text-gray-400 hover:bg-yellow-50 hover:text-yellow-700 cursor-pointer"
                                    }`}
                                  >
                                    Pend.
                                  </button>
                                  <button
                                    onClick={() => item.status !== "Completed" && handleStatusChange(item, "Completed")}
                                    disabled={updatingStatus === item.id || item.status === "Completed"}
                                    title="Completed"
                                    className={`rounded px-1 py-0.5 text-[9px] font-medium leading-tight transition-all ${
                                      item.status === "Completed"
                                        ? "bg-green-100 text-green-800 ring-1 ring-green-400 cursor-default"
                                        : "bg-gray-100 text-gray-400 hover:bg-green-50 hover:text-green-700 cursor-pointer"
                                    }`}
                                  >
                                    {updatingStatus === item.id ? "..." : "Comp."}
                                  </button>
                                </div>
                              ) : (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                    item.status === "Completed"
                                      ? "bg-green-100 text-green-800"
                                      : "bg-yellow-100 text-yellow-800"
                                  }`}
                                >
                                  {item.status}
                                </span>
                              )}
                            </td>
                            <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                              <div className="flex gap-1">
                                {(canEdit || user.request) && (
                                  <button
                                    onClick={() => openEdit(item)}
                                    className="px-1.5 py-0.5 bg-gray-800 text-white rounded text-[10px] hover:bg-gray-900"
                                  >
                                    Edit
                                  </button>
                                )}
                                {item.created_by === user.user_name && item.status === "Pending" && (
                                  <button
                                    onClick={() => handleDelete(item)}
                                    className="px-1.5 py-0.5 bg-red-500 text-white rounded text-[10px] hover:bg-red-600"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredData.length === 0 && (
                    <div className="p-8 text-center text-gray-500">
                      {hasActiveFilter ? "Tidak ada data yang sesuai filter" : "No requests found"}
                    </div>
                  )}
                </div>

                {totalPages > 1 && (
                  <div className="flex justify-between items-center px-4 py-2.5 border-t">
                    <div className="text-xs text-gray-500">
                      Showing {indexOfFirst + 1} to {Math.min(indexOfLast, filteredData.length)} of {filteredData.length} entries
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-2.5 py-1 text-xs border rounded disabled:opacity-40 hover:bg-gray-50"
                      >
                        Previous
                      </button>
                      {[...Array(totalPages)].map((_, i) => {
                        const page = i + 1;
                        if (page === 1 || page === totalPages || (page >= currentPage - 1 && page <= currentPage + 1)) {
                          return (
                            <button
                              key={page}
                              onClick={() => setCurrentPage(page)}
                              className={`px-2.5 py-1 text-xs border rounded ${
                                currentPage === page ? "bg-primary text-white border-primary" : "hover:bg-gray-50"
                              }`}
                            >
                              {page}
                            </button>
                          );
                        } else if (page === currentPage - 2 || page === currentPage + 2) {
                          return <span key={page} className="px-1.5 text-xs text-gray-400 self-center">…</span>;
                        }
                        return null;
                      })}
                      <button
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-2.5 py-1 text-xs border rounded disabled:opacity-40 hover:bg-gray-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </GlassCard>
        </div>
      </div>

      {/* ── Add Modal ─────────────────────────────────────────────────────── */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="glass-card rounded-lg p-6 max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-primary mb-4">Add New Request</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Date <span className="text-red-500">*</span></label>
                <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Requester <span className="text-red-500">*</span></label>
                <select value={form.requester} onChange={(e) => setForm({ ...form, requester: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Requester</option>
                  {dropdownData.requesters.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Assigned To <span className="text-red-500">*</span></label>
                <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Assignee</option>
                  {dropdownData.assignees.map((a) => (<option key={a.value} value={a.value}>{a.label}</option>))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Reason Request <span className="text-red-500">*</span></label>
                <select value={form.reason_request} onChange={(e) => setForm({ ...form, reason_request: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Reason</option>
                  {dropdownData.reasons.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Dokumen Referensi</label>
                {renderDocFields(
                  { sales_order: form.sales_order, delivery_note: form.delivery_note, sales_invoice: form.sales_invoice },
                  (k, v) => setForm((prev) => ({ ...prev, [k]: v }))
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Foto</label>
                <input
                  ref={addFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAddImageFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-gray-600 file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-primary file:text-white hover:file:bg-primary/90"
                />
                {addImageFile && (
                  <p className="text-[10px] text-green-600 mt-1">✓ {addImageFile.name}</p>
                )}
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <Button variant="secondary" className="flex-1" onClick={() => { setShowAddModal(false); resetAddForm(); }}>Cancel</Button>
              <Button className="flex-1" onClick={handleAdd} disabled={submitting} loading={submitting}>
                {submitting ? "Saving..." : "Submit"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Modal ────────────────────────────────────────────────────── */}
      {showEditModal && selectedItem && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="glass-card rounded-lg p-6 max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-primary mb-4">Edit Request</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Date</label>
                <input type="date" value={editForm.date} onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Requester</label>
                <select value={editForm.requester} onChange={(e) => setEditForm({ ...editForm, requester: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Requester</option>
                  {dropdownData.requesters.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Assigned To</label>
                <select value={editForm.assigned_to} onChange={(e) => setEditForm({ ...editForm, assigned_to: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Assignee</option>
                  {dropdownData.assignees.map((a) => (<option key={a.value} value={a.value}>{a.label}</option>))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Reason Request</label>
                <select value={editForm.reason_request} onChange={(e) => setEditForm({ ...editForm, reason_request: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Select Reason</option>
                  {dropdownData.reasons.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-2">Dokumen Referensi</label>
                {renderDocFields(
                  { sales_order: editForm.sales_order, delivery_note: editForm.delivery_note, sales_invoice: editForm.sales_invoice },
                  (k, v) => setEditForm((prev) => ({ ...prev, [k]: v }))
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Notes</label>
                <textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} rows={2}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary resize-none" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
                <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Foto</label>
                {editForm.image_url && !editImageFile && (
                  <div className="flex items-center gap-2 mb-2 p-2 bg-gray-50 rounded border">
                    <svg className="w-4 h-4 text-blue-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <a href={editForm.image_url} target="_blank" rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline truncate flex-1">
                      Lihat foto saat ini →
                    </a>
                  </div>
                )}
                <input
                  ref={editFileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEditImageFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-gray-600 file:mr-2 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-primary file:text-white hover:file:bg-primary/90"
                />
                {editImageFile && (
                  <p className="text-[10px] text-green-600 mt-1">✓ Foto baru: {editImageFile.name}</p>
                )}
                <p className="text-[10px] text-gray-400 mt-1">Upload foto baru untuk mengganti foto lama.</p>
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => { setShowEditModal(false); setSelectedItem(null); setEditImageFile(null); if (editFileRef.current) editFileRef.current.value = ""; }}
              >
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleEdit} disabled={submitting} loading={submitting}>
                {submitting ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <Popup show={showPopup} message={popupMessage} type={popupType} onClose={() => setShowPopup(false)} />
    </div>
  </div>
  );
}