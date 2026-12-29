import { Bot, Flower2, Globe, Handshake, Package, Percent, Plane, Store, Truck, type LucideIcon } from "lucide-react";

// Daftar katalog publik yang tampil di menu Catalog.
export interface CatalogEntry {
  key: string;
  name: string;
  path: string;
  tag: string;
  icon: LucideIcon;
  gradient: [string, string];
  static?: boolean; // desain jadi (bukan dari sheet) — tanpa tombol Refresh
  manual?: boolean; // tanpa refresh harian
}

export const CATALOGS: CatalogEntry[] = [
  { key: "online", name: "Online Catalog", path: "/online-catalog", tag: "PDF A4", icon: Globe, gradient: ["#0b7a8f", "#22b8a6"] },
  { key: "clearance", name: "Clearance Catalog", path: "/clearance-catalog", tag: "PDF A4", icon: Percent, gradient: ["#c2410c", "#f59e0b"] },
  { key: "jastiper", name: "Jastiper Catalog", path: "/jastiper-catalog", tag: "Web", icon: Plane, gradient: ["#1d4ed8", "#38bdf8"] },
  { key: "revo", name: "Revo Catalog", path: "/revo-catalog", tag: "Bazaar", icon: Store, gradient: ["#6d28d9", "#a855f7"], manual: true },
  { key: "shipper", name: "Shipper Catalog", path: "/shipper-catalog", tag: "Web", icon: Truck, gradient: ["#047857", "#84cc16"] },
  { key: "bulk", name: "Bulk Catalog", path: "/bulk-catalog", tag: "Web", icon: Package, gradient: ["#92400e", "#d97706"] },
  { key: "gundam", name: "Gundam Catalog", path: "/gundam-catalog", tag: "Landscape", icon: Bot, gradient: ["#111827", "#dc2626"], static: true },
  { key: "women", name: "Women Collection", path: "/women-catalog", tag: "Landscape", icon: Flower2, gradient: ["#be185d", "#fb7185"], static: true },
  { key: "partnership", name: "Profil & Kemitraan", path: "/partnership", tag: "Slide", icon: Handshake, gradient: ["#0f2a33", "#08738c"], static: true },
];
