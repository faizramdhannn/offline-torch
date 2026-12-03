import { describe, expect, it } from "vitest";
import { orderLink, validateTypeDetail } from "../lib/shipmentType";

describe("tipe pengiriman Request Shipment", () => {
  it("tipe ber-nomor wajib nomor dengan format yang dikenal", () => {
    for (const t of ["Order", "Retur", "Request Product", "Free Gift"]) {
      expect(validateTypeDetail(t, "  ")).not.toBe("");
      expect(validateTypeDetail(t, "486596")).not.toBe("");
      expect(validateTypeDetail(t, "#486596")).toBe("");
      expect(validateTypeDetail(t, "MAT-MR-2026-03771")).toBe("");
    }
  });

  it("Sending Document wajib mengisi 'Kirim apa?' bebas", () => {
    expect(validateTypeDetail("Sending Document", " ")).not.toBe("");
    expect(validateTypeDetail("Sending Document", "Kontrak sewa toko")).toBe("");
  });

  it("tautan sesuai jenis nomor", () => {
    expect(orderLink("Order", "#486596")?.url).toBe("https://admin.shopify.com/store/torch-id/orders?query=486596");
    expect(orderLink("Retur", "MAT-MR-2026-03771")?.url).toBe("https://erp.luminae.id/app/material-request/MAT-MR-2026-03771");
    expect(orderLink("Free Gift", " mat-ste-2026-12109 ")?.url).toBe("https://erp.luminae.id/app/stock-entry/MAT-STE-2026-12109");
  });

  it("tanpa tautan untuk isian tidak lengkap atau Sending Document", () => {
    expect(orderLink("Order", "MAT-MR")).toBeNull();
    expect(orderLink("Order", "#12a")).toBeNull();
    expect(orderLink("Order", "MAT-MR-2026-1/../x")).toBeNull();
    expect(orderLink("Sending Document", "#486596")).toBeNull();
  });
});
