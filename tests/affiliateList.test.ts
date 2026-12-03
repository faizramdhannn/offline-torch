import { describe, it, expect } from "vitest";
import { affiliateWaLink, filterAffiliates, options, registerStamp, waNumber, type AffiliateFilter } from "@/lib/affiliateList";
import type { MasterAffiliate } from "@/types";

const a = (id: string, reg: string, job: string, inst: string, store: string) =>
  ({ id, affliate_register: reg, affiliate_job: job, affiliate_instantion: inst, affiliate_store: store, affiliate_name: `n${id}` }) as MasterAffiliate;
const list = [
  a("1", "26/08/2026 20:42:05", "Security ", "Bank BSI", "Purwokerto"),
  a("2", "03/12/2026 9:05:00", "SATPAM", "BANK BSI ", "Margonda"),
  a("3", "02/12/2026 14:47:26", "STAFF", "PT.KAI", "Purwokerto"),
];
const none: AffiliateFilter = { q: "", store: "", job: "", instantion: "", from: "", to: "" };
const ids = (f: Partial<AffiliateFilter>) => filterAffiliates(list, { ...none, ...f }).map((x) => x.id);

describe("filter list affiliate", () => {
  it("tanggal daftar dibaca hari/bulan/tahun, terbaru di atas", () => {
    expect(registerStamp("03/12/2026 9:05:00")).toBe("2026-12-03 09:05:00");
    expect(ids({})).toEqual(["2", "3", "1"]);
  });
  it("filter toko, pekerjaan (ejaan disatukan), instansi, rentang tanggal", () => {
    expect(ids({ store: "purwokerto" })).toEqual(["3", "1"]);
    expect(ids({ job: "security" })).toEqual(["2", "1"]);
    expect(ids({ instantion: "bank bsi" })).toEqual(["2", "1"]);
    expect(ids({ from: "2026-12-01", to: "2026-12-02" })).toEqual(["3"]);
  });
  it("link WA ke affiliate membawa kodenya; nomor salah tidak dibuat link", () => {
    expect(["081234567890", "812-3456-7890", "+62 812 3456 7890", "62081234567890"].map(waNumber)).toEqual(Array(4).fill("6281234567890"));
    expect(waNumber("625640555557")).toBe("");
    const link = affiliateWaLink({ affiliate_name: "BUDI", affiliate_code: "TORCH-X1", affiliate_number: "081234567890" }, { name: "Torch Cirebon", address: "" }, "https://x.id/affiliator");
    expect(decodeURIComponent(link)).toContain("https://x.id/affiliator\nLogin pakai email atau nomor HP");
    expect(link.startsWith("https://wa.me/6281234567890?text=")).toBe(true);
    expect(decodeURIComponent(link)).toContain("*TORCH-X1*");
  });
  it("pilihan dropdown dikelompokkan dengan jumlah", () => {
    expect(options(list, "affiliate_job")[0]).toEqual({ key: "security", label: "Security", n: 2 });
    expect(options(list, "affiliate_instantion")[0].n).toBe(2);
  });
});
