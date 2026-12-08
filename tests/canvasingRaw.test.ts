import { describe, it, expect } from "vitest";
import { buildRawData } from "@/components/canvasing/rawExport";

describe("raw data canvasing", () => {
  it("memuat semua kolom termasuk notes, waktu WIB, dan link foto", () => {
    const [r] = buildRawData([{ id: "x1", store: "torch lembong", name: "Komunitas A", contact_person: "Budi", category: "Komunitas", sub_category: "Sepeda", canvasser: "Ani", visit_at: "2026-12-03", result_status: "Deal", notes: "Minta proposal\nfollow up Senin", image_url: "https://a/1;https://a/2", created_at: "2026-12-03T08:16:03.575Z", update_at: "null" }], (s) => s.toUpperCase());
    expect(r.Notes).toBe("Minta proposal\nfollow up Senin");
    expect([r["Jumlah Foto"], r["Link Foto"]]).toEqual([2, "https://a/1\nhttps://a/2"]);
    expect([r["Dibuat (WIB)"], r["Diubah (WIB)"], r.Store]).toEqual(["2026-12-03 15:16:03", "", "TORCH LEMBONG"]);
    expect(Object.keys(r).length).toBe(14);
  });
});
