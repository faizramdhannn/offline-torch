"use client";

import { Image as ImageIcon, Pencil, Trash2 } from "lucide-react";
import { Canvasing } from "@/types";
import { StatusBadge } from "./DomainBadges";
import { SortableTh } from "@/components/shared/SortableTh";
import type { SortDirection } from "@/hooks/useSortableTable";
import { tableWrapClassGlass, theadClassGlass } from "@/components/shared/tableStyles";

// "2026-12-03" → "03 Des 2026"; kosong/"null"/format lain ditangani apa adanya.
function dateLabel(v: string) {
  if (!v || v === "null") return "—";
  const d = new Date(`${v}T00:00:00`);
  return isNaN(d.getTime()) ? v : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

interface CanvasingTableProps {
  items: Canvasing[];
  onRowClick: (entry: Canvasing) => void;
  onEdit: (entry: Canvasing) => void;
  onDelete: (id: string) => void;
  canEdit: (entry: Canvasing) => boolean;
  isOwner: boolean;
  toTitleCase: (s: string) => string;
  sortKey?: keyof Canvasing | null;
  sortDir?: SortDirection;
  toggleSort?: (key: keyof Canvasing) => void;
}

/**
 * Data table for the canvasing list view.
 * Edit/Delete actions appear on row hover.
 * Row click opens the detail popup.
 */
export function CanvasingTable({
  items,
  onRowClick,
  onEdit,
  onDelete,
  canEdit,
  isOwner,
  toTitleCase,
  sortKey,
  sortDir = "asc",
  toggleSort,
}: CanvasingTableProps) {
  // Padat seperti tabel Cancel Order: tanpa geser kiri-kanan (table-fixed + teks dipotong), aksi selalu terlihat.
  const thClass = "px-2 py-1.5 text-left font-semibold text-gray-700";
  const tdClass = "overflow-hidden px-2 py-1 text-gray-600";

  return (
    <div className={tableWrapClassGlass}>
      <table className="w-full table-fixed text-[11px]">
        <thead className={theadClassGlass}>
          <tr>
            <SortableTh label="Tanggal" active={sortKey === "visit_at"} dir={sortDir} onClick={() => toggleSort?.("visit_at")} className={`${thClass} w-[92px]`} />
            <SortableTh label="Store" active={sortKey === "store"} dir={sortDir} onClick={() => toggleSort?.("store")} className={`${thClass} w-[84px]`} />
            <SortableTh label="Name" active={sortKey === "name"} dir={sortDir} onClick={() => toggleSort?.("name")} className={`${thClass} w-[150px]`} />
            <SortableTh label="CP" active={sortKey === "contact_person"} dir={sortDir} onClick={() => toggleSort?.("contact_person")} className={`${thClass} w-[90px]`} />
            <SortableTh label="Category" active={sortKey === "category"} dir={sortDir} onClick={() => toggleSort?.("category")} className={`${thClass} w-[100px]`} />
            <SortableTh label="Sub Category" active={sortKey === "sub_category"} dir={sortDir} onClick={() => toggleSort?.("sub_category")} className={`${thClass} w-[120px]`} />
            <SortableTh label="Canvasser" active={sortKey === "canvasser"} dir={sortDir} onClick={() => toggleSort?.("canvasser")} className={`${thClass} w-[90px]`} />
            <SortableTh label="Status" active={sortKey === "result_status"} dir={sortDir} onClick={() => toggleSort?.("result_status")} className={`${thClass} w-[96px]`} />
            <th className={`${thClass} w-[40px] text-center`}>Foto</th>
            <th className={`${thClass} w-[68px]`}>Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {items.map((item, index) => {
            const images = item.image_url
              ? item.image_url.split(";").filter((u) => u.trim())
              : [];
            const editable = canEdit(item);

            return (
              <tr
                key={index}
                className="cursor-pointer transition-colors hover:bg-gray-50/80"
                onClick={() => onRowClick(item)}
              >
                <td className={`${tdClass} whitespace-nowrap tabular-nums text-gray-700`}>
                  {dateLabel(item.visit_at)}
                </td>
                <td className={`${tdClass} truncate font-medium text-gray-700`} title={toTitleCase(item.store)}>
                  {toTitleCase(item.store)}
                </td>
                <td className={`${tdClass} truncate font-semibold text-gray-900`} title={item.name}>
                  {item.name}
                </td>
                <td className={`${tdClass} truncate text-gray-500`} title={item.contact_person}>
                  {item.contact_person || "—"}
                </td>
                <td className={`${tdClass} truncate`} title={item.category}>
                  {item.category}
                </td>
                <td className={`${tdClass} truncate`} title={item.sub_category}>
                  {item.sub_category}
                </td>
                <td className={`${tdClass} truncate`} title={item.canvasser}>
                  {item.canvasser}
                </td>
                <td className={tdClass}>
                  <StatusBadge status={item.result_status} />
                </td>
                <td className={`${tdClass} text-center`}>
                  {images.length > 0 ? (
                    <span className="inline-flex items-center gap-0.5 text-gray-500">
                      <ImageIcon className="h-3 w-3 text-gray-400" />
                      {images.length}
                    </span>
                  ) : (
                    <span className="text-gray-300">—</span>
                  )}
                </td>
                <td className={tdClass}>
                  {editable && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); onEdit(item); }}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
                        title="Edit"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); onDelete(item.id); }}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-gray-200 bg-white text-gray-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        title="Hapus"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
