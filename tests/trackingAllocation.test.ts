import { describe, it, expect } from "vitest";
import { validateAllocation, erpDocLink, canSeeAllocation, ownsAllocation, steMissing } from "../lib/trackingAllocation";

const base = {
  date: "2026-12-09", store: "Torch Lembong", type: "Transfer",
  from_store: "Torch Lembong", to_store: "Torch Cirebon", qty: "5", mr_no: "MAT-MR-2026-00123",
};

describe("validateAllocation", () => {
  it("transfer lengkap sah", () => expect(validateAllocation(base, false)).toBe(""));
  it("MR wajib untuk toko, tidak untuk admin", () => {
    expect(validateAllocation({ ...base, mr_no: "" }, false)).toMatch(/MR wajib/);
    expect(validateAllocation({ ...base, mr_no: "" }, true)).toBe("");
  });
  it("issue boleh tanpa penerima, transfer tidak", () => {
    expect(validateAllocation({ ...base, type: "Issue", to_store: "" }, false)).toBe("");
    expect(validateAllocation({ ...base, to_store: "" }, false)).toMatch(/penerima/);
  });
  it("pengirim = penerima ditolak (awalan Torch diabaikan)", () => {
    expect(validateAllocation({ ...base, to_store: "lembong" }, false)).toMatch(/tidak boleh sama/);
  });
  it("qty harus bilangan bulat > 0", () => {
    expect(validateAllocation({ ...base, qty: "0" }, false)).toMatch(/Qty/);
    expect(validateAllocation({ ...base, qty: "1.5" }, false)).toMatch(/Qty/);
  });
  it("format MR/STE", () => {
    expect(validateAllocation({ ...base, mr_no: "123" }, false)).toMatch(/Format No MR/);
    expect(validateAllocation({ ...base, ste_no: "x" }, false)).toMatch(/Format No STE/);
  });
  it("MR Approved: STE wajib sebelum Dikirim, bukan saat Diajukan", () => {
    expect(validateAllocation({ ...base, mr_status: "Approved", progress: "Diajukan" }, false)).toBe("");
    expect(validateAllocation({ ...base, mr_status: "Approved", progress: "Dikirim" }, false)).toMatch(/STE wajib/);
    expect(validateAllocation({ ...base, mr_status: "Approved", progress: "Dikirim", ste_no: "MAT-STE-2026-00009" }, false)).toBe("");
  });
});

describe("erpDocLink & visibilitas", () => {
  it("tautan ERP", () => {
    expect(erpDocLink("MR", "mat-mr-2026-00123")).toBe("https://erp.luminae.id/app/material-request/MAT-MR-2026-00123");
    expect(erpDocLink("STE", "MAT-STE-2026-00009")).toBe("https://erp.luminae.id/app/stock-entry/MAT-STE-2026-00009");
    expect(erpDocLink("MR", "MAT-STE-2026-00009")).toBeNull();
  });
  it("toko melihat baris sebagai pengisi, pengirim, atau penerima saja", () => {
    const r = { store: "Torch Lembong", from_store: "Torch Lembong", to_store: "Torch Cirebon", created_by: "lembong" };
    expect(canSeeAllocation(r, ["cirebon", "Torch Cirebon"])).toBe(true);
    expect(canSeeAllocation(r, ["bandung"])).toBe(false);
    expect(ownsAllocation(r, ["cirebon"])).toBe(false);
    expect(ownsAllocation(r, ["lembong"])).toBe(true);
  });
  it("STE belum dibuat", () => {
    expect(steMissing({ mr_status: "Approved", ste_no: "" })).toBe(true);
    expect(steMissing({ mr_status: "Approved", ste_no: "MAT-STE-2026-1" })).toBe(false);
    expect(steMissing({ mr_status: "Reject", ste_no: "" })).toBe(false);
  });
});

import { findDuplicates, describeChanges } from "../lib/trackingAllocation";
describe("duplikat & riwayat", () => {
  const rows = [
    { id: "1", mr_no: "MAT-MR-2026-1", ste_no: "" },
    { id: "2", mr_no: "MAT-MR-2026-2", ste_no: "MAT-STE-2026-9" },
  ];
  it("deteksi MR/STE ganda, mengabaikan baris sendiri", () => {
    expect(findDuplicates(rows, {}, { mr_no: "mat-mr-2026-1" })).toHaveLength(1);
    expect(findDuplicates(rows, { id: "1" }, { mr_no: "MAT-MR-2026-1" })).toHaveLength(0);
    expect(findDuplicates(rows, {}, { ste_no: "MAT-STE-2026-9" })[0].field).toBe("STE");
    expect(findDuplicates(rows, {}, { mr_no: "MAT-MR-2026-77" })).toHaveLength(0);
  });
  it("ringkasan perubahan", () => {
    expect(describeChanges({ mr_status: "Need HO Approval", progress: "Diajukan" }, { mr_status: "Approved", progress: "Diajukan" }))
      .toBe("Status MR: Need HO Approval → Approved");
    expect(describeChanges({ qty: "1" }, { qty: "1" })).toBe("");
  });
});
