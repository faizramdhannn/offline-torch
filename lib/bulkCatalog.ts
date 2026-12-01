import { loadPriceCatalog } from "./shipperCatalog";

// Katalog Bulk — sheet `bulk_catalog` (spreadsheet katalog), kolom sama dengan `jastiper_catalog`.
// Konsepnya sama persis dengan Katalog Shipper: urut harga termurah, pembatas = rentang harga.
export const BULK_KEY = "bulk";
export const BULK_SHEET = "bulk_catalog";

export const loadBulkCatalog = () => loadPriceCatalog(BULK_SHEET);
