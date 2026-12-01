import { describe, expect, it } from "vitest";
import { erpDocUrl } from "@/lib/erpLinks";

describe("erpDocUrl", () => {
  it("membentuk alamat Delivery Note dan Sales Invoice", () => {
    expect(erpDocUrl("delivery-note", " MP-DN-2026-316198 ")).toBe("https://erp.luminae.id/app/delivery-note/MP-DN-2026-316198");
    expect(erpDocUrl("sales-invoice", "MP-SINV-2026-12345-1")).toBe("https://erp.luminae.id/app/sales-invoice/MP-SINV-2026-12345-1");
  });
  it("tidak membuat tautan untuk isian yang bukan nomor dokumen", () => {
    for (const v of ["", "-", undefined, "belum ada", "MP-DN-2026-1 / MP-DN-2026-2"]) expect(erpDocUrl("delivery-note", v)).toBeNull();
  });
});
