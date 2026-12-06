"use client";

import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useState, useEffect, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { hasTextSelection } from "@/lib/utils";
import Popup from "@/components/Popup";
import { OrderReport } from "@/types";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { Button } from "@/components/shared/Button";
import { useSearchShortcut } from "@/hooks/useSearchShortcut";
import { SearchShortcutHint } from "@/components/shared/SearchShortcutHint";
import { StatCard } from "@/components/shared/StatCard";
import { ReportCharts } from "@/components/order-report/ReportCharts";
import { PackageSearch, CalendarRange, FileWarning, ReceiptText } from "lucide-react";
import { useSortableTable } from "@/hooks/useSortableTable";
import { SortableTh } from "@/components/shared/SortableTh";
import { GlassCard } from "@/components/shared/GlassCard";
import { tableWrapClassGlass, theadClassGlass } from "@/components/shared/tableStyles";

// Mapping username ke warehouse
const USERNAME_TO_WAREHOUSE: Record<string, string> = {
  cirebon: "WH TORCH CIREBON",
  jogja: "WH TORCH JOGJA",
  karawaci: "WH TORCH KARAWACI",
  karawang: "WH TORCH KARAWANG",
  lampung: "WH TORCH LAMPUNG",
  lembong: "WH TORCH LEMBONG",
  makassar: "WH TORCH MAKASSAR",
  malang: "WH TORCH MALANG",
  margonda: "WH TORCH MARGONDA",
  medan: "WH TORCH MEDAN",
  pekalongan: "WH TORCH PEKALONGAN",
  purwokerto: "WH TORCH PURWOKERTO",
  surabaya: "WH TORCH SURABAYA",
  tambun: "WH TORCH TAMBUN",
};

export default function OrderReportPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<OrderReport[]>([]);
  const [filteredData, setFilteredData] = useState<OrderReport[]>([]);
  const [loading, setLoading] = useState(true);
  // Filter state dipulihkan dari URL query params supaya kalau user buka
  // detail order lalu klik Back, filter yang tadi aktif tidak hilang.
  const [dateFrom, setDateFrom] = useState(searchParams.get("from") ?? "");
  const [dateTo, setDateTo] = useState(searchParams.get("to") ?? "");
  const [statusFilter, setStatusFilter] = useState<string[]>(
    searchParams.get("status")?.split(",").filter(Boolean) ?? [],
  );
  const [statuses, setStatuses] = useState<string[]>([]);
  const [warehouseFilter, setWarehouseFilter] = useState<string[]>(
    searchParams.get("wh")?.split(",").filter(Boolean) ?? [],
  );
  const [warehouses, setWarehouses] = useState<string[]>([]);
  const [lockedWarehouse, setLockedWarehouse] = useState<string | null>(null);
  const [channelNameFilter, setChannelNameFilter] = useState<string[]>(
    searchParams.get("channel")?.split(",").filter(Boolean) ?? [],
  );
  const [channelNames, setChannelNames] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const { ref: searchRef, shortcutLabel } = useSearchShortcut();
  const [showImportModal, setShowImportModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [showPopup, setShowPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState("");
  const [popupType, setPopupType] = useState<"success" | "error">("success");
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showWarehouseDropdown, setShowWarehouseDropdown] = useState(false);
  const [showChannelNameDropdown, setShowChannelNameDropdown] = useState(false);
  useSessionGuard();

  const [powerbizFile, setPowerbizFile] = useState<File | null>(null);
  const [deliveryFile, setDeliveryFile] = useState<File | null>(null);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  // Refs for dropdowns
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  const warehouseDropdownRef = useRef<HTMLDivElement>(null);
  const channelNameDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(event.target as Node)) {
        setShowStatusDropdown(false);
      }
      if (warehouseDropdownRef.current && !warehouseDropdownRef.current.contains(event.target as Node)) {
        setShowWarehouseDropdown(false);
      }
      if (channelNameDropdownRef.current && !channelNameDropdownRef.current.contains(event.target as Node)) {
        setShowChannelNameDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (!userData) {
      router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    const parsedUser = JSON.parse(userData);
    if (!parsedUser.order_report) {
      router.push("/dashboard");
      return;
    }
    setUser(parsedUser);

    // Check if user has warehouse lock based on username
    const username = parsedUser.user_name.toLowerCase();
    const locked = USERNAME_TO_WAREHOUSE[username] || null;
    setLockedWarehouse(locked);

    fetchData();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [dateFrom, dateTo, statusFilter, warehouseFilter, channelNameFilter, searchQuery, data]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    if (statusFilter.length > 0) params.set("status", statusFilter.join(","));
    if (warehouseFilter.length > 0) params.set("wh", warehouseFilter.join(","));
    if (channelNameFilter.length > 0) params.set("channel", channelNameFilter.join(","));
    if (searchQuery) params.set("q", searchQuery);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [dateFrom, dateTo, statusFilter, warehouseFilter, channelNameFilter, searchQuery, pathname, router]);

  // Server mengirim rentang tanggal saja (default 60 hari terakhir); pilih tanggal untuk data lebih lama.
  const dateQuery = (() => {
    const q = new URLSearchParams();
    if (dateFrom) q.set("from", dateFrom);
    if (dateTo) q.set("to", dateTo);
    const qs = q.toString();
    return qs ? `?${qs}` : "";
  })();

  const dateFetchInit = useRef(true);
  useEffect(() => {
    if (dateFetchInit.current) { dateFetchInit.current = false; return; }
    const t = setTimeout(() => { fetchData(); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo]);

  const fetchData = async () => {
    try {
      const response = await fetch(`/api/order-report${dateQuery}`);
      const result = await response.json();
      setData(result);
      setFilteredData(result);

      const uniqueStatuses = [
        ...new Set(result.map((item: OrderReport) => item.status)),
      ].filter(Boolean);
      setStatuses(uniqueStatuses as string[]);

      const uniqueWarehouses = [
        ...new Set(result.map((item: OrderReport) => item.warehouse)),
      ].filter(Boolean);
      setWarehouses(uniqueWarehouses as string[]);

      const uniqueChannelNames = [
        ...new Set(result.map((item: OrderReport) => item.channel_name)),
      ].filter(Boolean).sort() as string[];
      setChannelNames(uniqueChannelNames);
    } catch (error) {
      showMessage("Failed to fetch data", "error");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (message: string, type: "success" | "error") => {
    setPopupMessage(message);
    setPopupType(type);
    setShowPopup(true);
  };

  const logActivity = async (method: string, activity: string, entityId?: string) => {
    try {
      await fetch("/api/activity-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user: user.user_name,
          method,
          activity_log: activity,
          entity_type: "order_report",
          entity_id: entityId || "",
        }),
      });
    } catch (error) {
      console.error("Failed to log activity:", error);
    }
  };

  // ─── Date Helpers ──────────────────────────────────────────────────────────
  const parseOrderDate = (dateString: string): Date => {
    if (!dateString) return new Date(0);
    const datePart = dateString.split(" ")[0];
    const parts = datePart.split("-");

    if (parts[0].length === 4) {
      return new Date(`${parts[0]}-${parts[1]}-${parts[2]}`);
    } else {
      return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
    }
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return "";
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    const date = parseOrderDate(dateString);
    if (isNaN(date.getTime())) return dateString;
    return `${date.getDate().toString().padStart(2, "0")} ${months[date.getMonth()]} ${date.getFullYear()}`;
  };
  // ──────────────────────────────────────────────────────────────────────────

  const sortByEmptyFields = (dataToSort: OrderReport[]) => {
    return [...dataToSort].sort((a, b) => {
      const aDeliveryEmpty = !a.delivery_note || a.delivery_note === "" || a.delivery_note === "null";
      const bDeliveryEmpty = !b.delivery_note || b.delivery_note === "" || b.delivery_note === "null";
      const aInvoiceEmpty = !a.sales_invoice || a.sales_invoice === "" || a.sales_invoice === "null";
      const bInvoiceEmpty = !b.sales_invoice || b.sales_invoice === "" || b.sales_invoice === "null";

      const aBothEmpty = aDeliveryEmpty && aInvoiceEmpty;
      const bBothEmpty = bDeliveryEmpty && bInvoiceEmpty;

      if (aBothEmpty && !bBothEmpty) return -1;
      if (!aBothEmpty && bBothEmpty) return 1;

      const aEitherEmpty = aDeliveryEmpty || aInvoiceEmpty;
      const bEitherEmpty = bDeliveryEmpty || bInvoiceEmpty;

      if (aEitherEmpty && !bEitherEmpty) return -1;
      if (!aEitherEmpty && bEitherEmpty) return 1;

      return 0;
    });
  };

  const applyFilters = () => {
    let filtered = [...data];

    // STEP 1: Apply warehouse lock
    if (lockedWarehouse && !user?.order_report_import) {
      filtered = filtered.filter((item) => item.warehouse === lockedWarehouse);
    } else if (warehouseFilter.length > 0) {
      filtered = filtered.filter((item) => warehouseFilter.includes(item.warehouse));
    }

    // STEP 2: Apply date filters
    if (dateFrom) {
      filtered = filtered.filter((item) => parseOrderDate(item.order_date) >= new Date(dateFrom));
    }

    if (dateTo) {
      filtered = filtered.filter((item) => parseOrderDate(item.order_date) <= new Date(dateTo));
    }

    // STEP 3: Apply status filter
    if (statusFilter.length > 0) {
      filtered = filtered.filter((item) => statusFilter.includes(item.status));
    }

    // STEP 4: Apply channel name filter
    if (channelNameFilter.length > 0) {
      filtered = filtered.filter((item) => channelNameFilter.includes(item.channel_name || ""));
    }

    // STEP 5: Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((item) =>
        item.sales_order.toLowerCase().includes(query)
      );
    }

    // STEP 6: Sort by empty fields
    const sorted = sortByEmptyFields(filtered);

    setFilteredData(sorted);
    setCurrentPage(1);
  };

  const resetFilters = () => {
    setDateFrom("");
    setDateTo("");
    setStatusFilter([]);
    setChannelNameFilter([]);
    setSearchQuery("");
    if (user?.order_report_import) {
      setWarehouseFilter([]);
    }

    let dataToShow = [...data];
    if (lockedWarehouse && !user?.order_report_import) {
      dataToShow = dataToShow.filter((item) => item.warehouse === lockedWarehouse);
    }

    const sorted = sortByEmptyFields(dataToShow);
    setFilteredData(sorted);
    setCurrentPage(1);
  };

  const toggleStatus = (status: string) => {
    setStatusFilter((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  };

  const toggleWarehouse = (warehouse: string) => {
    setWarehouseFilter((prev) =>
      prev.includes(warehouse) ? prev.filter((w) => w !== warehouse) : [...prev, warehouse]
    );
  };

  const toggleChannelName = (channelName: string) => {
    setChannelNameFilter((prev) =>
      prev.includes(channelName) ? prev.filter((c) => c !== channelName) : [...prev, channelName]
    );
  };

  const parseFile = async (file: File): Promise<any[]> => {
    return new Promise((resolve, reject) => {
      if (file.name.endsWith(".csv")) {
        Papa.parse(file, {
          complete: (results) => {
            let parsedData = results.data as any[];
            parsedData = parsedData.filter(
              (row) =>
                Array.isArray(row) &&
                row.some((cell) => cell !== null && cell !== undefined && cell !== "")
            );
            resolve(parsedData);
          },
          header: false,
          skipEmptyLines: true,
          error: (error) => reject(error),
        });
      } else if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const data = e.target?.result;
            const workbook = XLSX.read(data, { type: "binary" });
            const sheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[sheetName];
            let jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
            jsonData = jsonData.filter(
              (row) =>
                Array.isArray(row) &&
                row.some((cell) => cell !== null && cell !== undefined && cell !== "")
            );
            resolve(jsonData);
          } catch (error) {
            reject(error);
          }
        };
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsBinaryString(file);
      } else {
        reject(new Error("Unsupported file format"));
      }
    });
  };

  const uploadToSheet = async (sheetName: string, importData: any[]) => {
    const response = await fetch("/api/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sheetName, data: importData }),
    });

    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Import failed");
    }

    return await response.json();
  };

  const handleImportAll = async () => {
    if (!powerbizFile && !deliveryFile && !invoiceFile) {
      showMessage("Please select at least one file to import", "error");
      return;
    }

    setImporting(true);
    const results: string[] = [];
    const errors: string[] = [];

    try {
      if (powerbizFile) {
        try {
          const parsedData = await parseFile(powerbizFile);
          if (parsedData.length === 0) {
            errors.push("PowerBiz: No valid data found");
          } else {
            const result = await uploadToSheet("powerbiz_salesorder", parsedData);
            results.push(`PowerBiz: ${result.rowsImported} rows imported`);
          }
        } catch (error) {
          errors.push(`PowerBiz: ${error instanceof Error ? error.message : "Import failed"}`);
        }
      }

      if (deliveryFile) {
        try {
          const parsedData = await parseFile(deliveryFile);
          if (parsedData.length === 0) {
            errors.push("Delivery Note: No valid data found");
          } else {
            const result = await uploadToSheet("delivery_note", parsedData);
            results.push(`Delivery Note: ${result.rowsImported} rows imported`);
          }
        } catch (error) {
          errors.push(`Delivery Note: ${error instanceof Error ? error.message : "Import failed"}`);
        }
      }

      if (invoiceFile) {
        try {
          const parsedData = await parseFile(invoiceFile);
          if (parsedData.length === 0) {
            errors.push("Sales Invoice: No valid data found");
          } else {
            const result = await uploadToSheet("sales_invoice", parsedData);
            results.push(`Sales Invoice: ${result.rowsImported} rows imported`);
          }
        } catch (error) {
          errors.push(`Sales Invoice: ${error instanceof Error ? error.message : "Import failed"}`);
        }
      }

      if (results.length > 0) {
        await logActivity("POST", `Imported order report: ${results.join(", ")}`);
        showMessage(
          results.join(", "),
          errors.length === 0 ? "success" : "error"
        );
        setShowImportModal(false);
        setPowerbizFile(null);
        setDeliveryFile(null);
        setInvoiceFile(null);
        fetchData();
      } else {
        showMessage(errors.join(", ") || "Import failed", "error");
      }
    } catch (error) {
      showMessage("Failed to import data. Please try again.", "error");
    } finally {
      setImporting(false);
    }
  };

  // Export menggunakan filteredData — otomatis sesuai semua filter aktif
  const exportToExcel = () => {
    const exportData = filteredData.map((item) => ({
      "Order Date": formatDate(item.order_date),
      "Sales Order": item.sales_order,
      Warehouse: item.warehouse,
      Status: item.status,
      "Sales Channel": item.sales_channel,
      "Channel Name": item.channel_name || "-",
      "Payment Method": item.payment_method,
      "Value Amount": item.value_amount,
      "Delivery Note": item.delivery_note || "-",
      "Sales Invoice": item.sales_invoice || "-",
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Order Report");
    XLSX.writeFile(wb, `order_report_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  const { sorted: sortedData, sortKey, sortDir, toggleSort } = useSortableTable(filteredData, "order_date", "desc");

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = sortedData.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedData.length / itemsPerPage);

  if (!user) return null;

  return (
    <div className="flex-1 overflow-auto">
      <div className="p-4">
        <div className="flex-1 overflow-auto">
          <div className="p-6">
            <h1 className="text-2xl font-bold text-primary mb-6">Order Report</h1>
            {!dateFrom && !dateTo && (
              <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                Menampilkan data <b>60 hari terakhir</b>. Pilih rentang tanggal untuk melihat data yang lebih lama.
              </p>
            )}

            <GlassCard padding="md" className="mb-4">
              {/* Row 1: Date From, Date To, Warehouse, Status, Channel Name, Search */}
              <div className="grid grid-cols-2 gap-2 mb-3 sm:grid-cols-3 lg:grid-cols-6">
                {/* Date From */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Date From
                  </label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                {/* Date To */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Date To
                  </label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                {/* Warehouse Filter */}
                <div className="relative" ref={warehouseDropdownRef}>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Warehouse
                    {lockedWarehouse && !user?.order_report_import && (
                      <span className="ml-1 text-red-500">🔒</span>
                    )}
                  </label>
                  {lockedWarehouse && !user?.order_report_import ? (
                    <input
                      type="text"
                      value={lockedWarehouse}
                      disabled
                      className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-gray-100 cursor-not-allowed"
                    />
                  ) : (
                    <>
                      <button
                        onClick={() => setShowWarehouseDropdown(!showWarehouseDropdown)}
                        className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-white text-left flex justify-between items-center"
                      >
                        <span className="text-gray-500 truncate">
                          {warehouseFilter.length === 0
                            ? "All warehouses..."
                            : `${warehouseFilter.length} selected`}
                        </span>
                        <span className="text-gray-400 ml-1">▼</span>
                      </button>
                      {showWarehouseDropdown && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-48 overflow-y-auto">
                          {warehouses.map((warehouse) => (
                            <label
                              key={warehouse}
                              className="flex items-center text-xs px-3 py-2 cursor-pointer hover:bg-gray-50"
                            >
                              <input
                                type="checkbox"
                                checked={warehouseFilter.includes(warehouse)}
                                onChange={() => toggleWarehouse(warehouse)}
                                className="mr-2"
                              />
                              {warehouse}
                            </label>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Status Filter */}
                <div className="relative" ref={statusDropdownRef}>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <button
                    onClick={() => setShowStatusDropdown(!showStatusDropdown)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-white text-left flex justify-between items-center"
                  >
                    <span className="text-gray-500 truncate">
                      {statusFilter.length === 0
                        ? "Select status..."
                        : `${statusFilter.length} selected`}
                    </span>
                    <span className="text-gray-400 ml-1">▼</span>
                  </button>
                  {showStatusDropdown && (
                    <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-48 overflow-y-auto">
                      {statuses.map((status) => (
                        <label
                          key={status}
                          className="flex items-center text-xs px-3 py-2 cursor-pointer hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={statusFilter.includes(status)}
                            onChange={() => toggleStatus(status)}
                            className="mr-2"
                          />
                          {status}
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Channel Name Filter */}
                <div className="relative" ref={channelNameDropdownRef}>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Channel Name
                  </label>
                  <button
                    onClick={() => setShowChannelNameDropdown(!showChannelNameDropdown)}
                    className="w-full px-2 py-1.5 border border-gray-300 rounded text-xs bg-white text-left flex justify-between items-center"
                  >
                    <span className="text-gray-500 truncate">
                      {channelNameFilter.length === 0
                        ? "All channels..."
                        : `${channelNameFilter.length} selected`}
                    </span>
                    <span className="text-gray-400 ml-1">▼</span>
                  </button>
                  {showChannelNameDropdown && (
                    <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded shadow-lg max-h-48 overflow-y-auto">
                      {channelNames.map((name) => (
                        <label
                          key={name}
                          className="flex items-center text-xs px-3 py-2 cursor-pointer hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={channelNameFilter.includes(name)}
                            onChange={() => toggleChannelName(name)}
                            className="mr-2"
                          />
                          {name}
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Search */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Search
                  </label>
                  <div className="relative">
                    <input
                      ref={searchRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by Sales Order..."
                      className="w-full px-2 py-1.5 pr-11 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <SearchShortcutHint label={shortcutLabel} />
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={resetFilters}
                  variant="secondary"
                  size="sm"
                >
                  Reset
                </Button>
                {user.order_report_import && (
                  <Button
                    onClick={() => setShowImportModal(true)}
                    size="sm"
                  >
                    Import
                  </Button>
                )}
                {user.order_report_export && (
                  <Button
                    onClick={exportToExcel}
                    variant="secondary"
                    size="sm"
                    className="ml-auto"
                  >
                    Export to Excel
                  </Button>
                )}
              </div>
            </GlassCard>

            {/* Summary Statistics */}
            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                icon={CalendarRange}
                label="Period"
                value={(() => {
                  if (filteredData.length === 0) return "-";
                  const dates = filteredData
                    .map((item) => parseOrderDate(item.order_date))
                    .filter((d) => !isNaN(d.getTime()))
                    .sort((a, b) => a.getTime() - b.getTime());
                  if (dates.length === 0) return "-";
                  const minDate = dates[0];
                  const maxDate = dates[dates.length - 1];
                  const fmt = (date: Date) => {
                    const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
                    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
                  };
                  if (minDate.getTime() === maxDate.getTime()) return fmt(minDate);
                  return `${fmt(minDate)} - ${fmt(maxDate)}`;
                })()}
                tone="default"
              />

              <StatCard
                icon={PackageSearch}
                label="Total Orders"
                value={filteredData.length.toLocaleString()}
                tone="info"
              />

              <StatCard
                icon={FileWarning}
                label="Delivery Note Null"
                value={filteredData
                  .filter(
                    (item) =>
                      !item.delivery_note ||
                      item.delivery_note === "" ||
                      item.delivery_note === "null"
                  )
                  .length.toLocaleString()}
                tone="negative"
              />

              <StatCard
                icon={ReceiptText}
                label="Sales Invoice Null"
                value={filteredData
                  .filter(
                    (item) =>
                      !item.sales_invoice ||
                      item.sales_invoice === "" ||
                      item.sales_invoice === "null"
                  )
                  .length.toLocaleString()}
                tone="negative"
              />
            </div>

            {/* BI-style charts */}
            <ReportCharts data={filteredData} parseOrderDate={parseOrderDate} />

            {/* Table */}
            <GlassCard padding="none" className="overflow-hidden">
              {loading ? (
                <div className="p-8 text-center">Loading...</div>
              ) : (
                <>
                  <div className={tableWrapClassGlass}>
                    <table className="w-full" style={{ fontSize: "11px" }}>
                      <thead className={theadClassGlass}>
                        <tr>
                          <SortableTh label="Order Date" active={sortKey === "order_date"} dir={sortDir} onClick={() => toggleSort("order_date")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Sales Order" active={sortKey === "sales_order"} dir={sortDir} onClick={() => toggleSort("sales_order")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Warehouse" active={sortKey === "warehouse"} dir={sortDir} onClick={() => toggleSort("warehouse")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Status" active={sortKey === "status"} dir={sortDir} onClick={() => toggleSort("status")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Sales Channel" active={sortKey === "sales_channel"} dir={sortDir} onClick={() => toggleSort("sales_channel")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Channel Name" active={sortKey === "channel_name"} dir={sortDir} onClick={() => toggleSort("channel_name")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Payment Method" active={sortKey === "payment_method"} dir={sortDir} onClick={() => toggleSort("payment_method")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Value Amount" active={sortKey === "value_amount"} dir={sortDir} onClick={() => toggleSort("value_amount")} align="right" className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Delivery Note" active={sortKey === "delivery_note"} dir={sortDir} onClick={() => toggleSort("delivery_note")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                          <SortableTh label="Sales Invoice" active={sortKey === "sales_invoice"} dir={sortDir} onClick={() => toggleSort("sales_invoice")} className="px-2 py-1.5 font-semibold text-gray-700 whitespace-nowrap" />
                        </tr>
                      </thead>
                      <tbody>
                        {currentItems.map((item, index) => (
                          <tr
                            key={index}
                            onClick={() => { if (hasTextSelection()) return; router.push(`/order-report/${encodeURIComponent(item.sales_order)}`); }}
                            className="border-b hover:bg-gray-50 cursor-pointer"
                          >
                            <td className="px-2 py-1 whitespace-nowrap">{formatDate(item.order_date)}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.sales_order}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.warehouse}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.status}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.sales_channel}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.channel_name || "-"}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.payment_method}</td>
                            <td className="px-2 py-1 whitespace-nowrap">{item.value_amount}</td>
                            <td className="px-2 py-1 whitespace-nowrap">
                              {item.delivery_note && item.delivery_note !== "null" ? (
                                item.delivery_note
                              ) : (
                                <span className="text-red-500">-</span>
                              )}
                            </td>
                            <td className="px-2 py-1 whitespace-nowrap">
                              {item.sales_invoice && item.sales_invoice !== "null" ? (
                                item.sales_invoice
                              ) : (
                                <span className="text-red-500">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {filteredData.length === 0 && (
                      <div className="p-8 text-center text-gray-500">No data available</div>
                    )}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex justify-between items-center px-4 py-3 border-t">
                      <div className="text-xs text-gray-600">
                        Showing {indexOfFirstItem + 1} to{" "}
                        {Math.min(indexOfLastItem, filteredData.length)} of{" "}
                        {filteredData.length} entries
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                          disabled={currentPage === 1}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                        >
                          Previous
                        </button>
                        {[...Array(totalPages)].map((_, i) => {
                          const page = i + 1;
                          if (
                            page === 1 ||
                            page === totalPages ||
                            (page >= currentPage - 1 && page <= currentPage + 1)
                          ) {
                            return (
                              <button
                                key={page}
                                onClick={() => setCurrentPage(page)}
                                className={`px-3 py-1 text-xs border rounded ${
                                  currentPage === page
                                    ? "bg-primary text-white"
                                    : "hover:bg-gray-50"
                                }`}
                              >
                                {page}
                              </button>
                            );
                          } else if (page === currentPage - 2 || page === currentPage + 2) {
                            return (
                              <span key={page} className="px-2">
                                ...
                              </span>
                            );
                          }
                          return null;
                        })}
                        <button
                          onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                          disabled={currentPage === totalPages}
                          className="px-3 py-1 text-xs border rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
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

        {/* Import Modal */}
        {showImportModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="glass-card rounded-2xl p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
              <h2 className="text-lg font-bold text-primary mb-4">Import Data</h2>

              <div className="space-y-4">
                <p className="text-sm text-gray-600 mb-4">
                  Upload files for PowerBiz Sales Order, Delivery Note, and/or Sales Invoice.
                  You can upload one, two, or all three files at once.
                </p>

                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    1. PowerBiz Sales Order
                  </label>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => setPowerbizFile(e.target.files?.[0] || null)}
                    disabled={importing}
                    className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:bg-primary file:text-white hover:file:bg-primary/90 disabled:opacity-50"
                  />
                  {powerbizFile && (
                    <p className="text-xs text-green-600 mt-2">✓ Selected: {powerbizFile.name}</p>
                  )}
                </div>

                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    2. Delivery Note
                  </label>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => setDeliveryFile(e.target.files?.[0] || null)}
                    disabled={importing}
                    className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:bg-primary file:text-white hover:file:bg-primary/90 disabled:opacity-50"
                  />
                  {deliveryFile && (
                    <p className="text-xs text-green-600 mt-2">✓ Selected: {deliveryFile.name}</p>
                  )}
                </div>

                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    3. Sales Invoice
                  </label>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                    disabled={importing}
                    className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:bg-primary file:text-white hover:file:bg-primary/90 disabled:opacity-50"
                  />
                  {invoiceFile && (
                    <p className="text-xs text-green-600 mt-2">✓ Selected: {invoiceFile.name}</p>
                  )}
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded p-3 mt-4">
                  <p className="text-xs text-blue-800">
                    <strong>Note:</strong> Files should be CSV or Excel format.
                    All data including headers will be replaced.
                  </p>
                </div>

                {importing && (
                  <div className="text-sm text-gray-600 text-center py-3">
                    <div className="animate-pulse">Importing files... Please wait.</div>
                  </div>
                )}
              </div>

              <div className="flex gap-2 mt-6">
                <Button
                  onClick={() => {
                    setShowImportModal(false);
                    setPowerbizFile(null);
                    setDeliveryFile(null);
                    setInvoiceFile(null);
                  }}
                  disabled={importing}
                  variant="secondary"
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleImportAll}
                  disabled={!powerbizFile && !deliveryFile && !invoiceFile}
                  loading={importing}
                  className="flex-1"
                >
                  {importing ? "Importing..." : "Import Selected Files"}
                </Button>
              </div>
            </div>
          </div>
        )}

        <Popup
          show={showPopup}
          message={popupMessage}
          type={popupType}
          onClose={() => setShowPopup(false)}
        />
      </div>
    </div>
  );
}