import { describe, it, expect } from "vitest";
import { CLAIM_COLUMNS, ORDER_COLUMNS, claimable, dueDate, holderMatches, maskAccount, normalizeClaim, orderPatch } from "@/lib/affiliateClaim";
import { matchRule } from "@/lib/authz";

const o = (value: string, extra = {}) => ({ affiliate_code: "TORCH-X", value_order: value, commission_rate: "10%", reedem_status: "Belum diproses", ...extra });

describe("klaim komisi affiliate", () => {
  it("hanya order belum diklaim dan minimal Rp150.000", () => {
    const c = claimable([o("1000000"), o("500000"), o("9000000", { claim_id: "CLM-1" }), o("9000000", { reedem_status: "Sudah Redeem" }), o("9000000", { affiliate_code: "LAIN" })], "torch-x");
    expect([c.orders.length, c.commission, c.eligible]).toEqual([2, 150000, true]);
    expect(claimable([o("1499000")], "TORCH-X").eligible).toBe(false);
  });
  it("isian divalidasi dan persetujuan wajib", () => {
    const b = { whatsapp: "0812-3456-7890", email: "A@b.id", bank_name: "BCA", account_number: "775 039 4447", account_holder: "Budi", accept_terms: true };
    const r = normalizeClaim(b);
    expect(r.ok && [r.v.whatsapp, r.v.account_number, r.v.email]).toEqual(["6281234567890", "7750394447", "a@b.id"]);
    expect(normalizeClaim({ ...b, accept_terms: false }).ok).toBe(false);
    expect(normalizeClaim({ ...b, account_number: "abc" }).ok).toBe(false);
  });
  it("samaran, nama rekening, batas 14 hari kerja, status order", () => {
    expect(maskAccount("7750394447")).toBe("••••4447");
    expect(holderMatches("BUDI  SANTOSO", "Budi Santoso")).toBe(true);
    expect(dueDate("2026-12-04 10:00:00")).toBe("2026-12-24"); // Jumat + 14 hari kerja
    expect(orderPatch("ditolak", "C")).toEqual({ claim_id: "", reedem_status: "Belum diproses" });
  });
  it("kolom sesuai sheet & aturan akses", () => {
    expect([CLAIM_COLUMNS.length, CLAIM_COLUMNS[19], ORDER_COLUMNS[11]]).toEqual([20, "terms_accepted_at", "claim_id"]);
    expect(matchRule("/api/affiliate/public/claim", "POST").public).toBe(true);
    expect(matchRule("/api/affiliate/claims", "GET").any).toEqual(["affiliate_view"]);
  });
});
