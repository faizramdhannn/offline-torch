import { describe, expect, it } from "vitest";
import { canvasserStats, storeCanvassers, normalizeCanvasser, resolveCanvassers, type Taft } from "../lib/canvassers";
import type { Canvasing } from "../types";

const t = (store: string, ...names: string[]): Taft[] => names.map((name) => ({ store, name }));
const tafts = [
  ...t("cirebon", "Moch Rifan Maulana", "Siti Naiya Salsabila Azzahra", "Muhammad Syubbanu Hamdi"),
  ...t("margonda", "Siti Fatimah", "Muhammad Ramdan", "Dodi Andika"),
  ...t("purwokerto", "Finaul Jannah", "Fajar Aprila Kustanto"),
  ...t("surabaya", "Galuh Ariyanto", "Bernicha Putri Larossa"),
];

describe("penyeragaman canvasser", () => {
  it("panggilan, kapital, dan pemisah beragam", () => {
    expect(normalizeCanvasser("RIFAN & BANU ", "cirebon", tafts)).toBe("Moch Rifan Maulana & Muhammad Syubbanu Hamdi");
    expect(normalizeCanvasser("NAIYA RIFAN", "cirebon", tafts)).toBe("Siti Naiya Salsabila Azzahra & Moch Rifan Maulana");
    expect(normalizeCanvasser("muhammad ramdan", "margonda", tafts)).toBe("Muhammad Ramdan");
    expect(normalizeCanvasser("Fajar A", "purwokerto", tafts)).toBe("Fajar Aprila Kustanto");
    expect(normalizeCanvasser("Dodi dan Fatimah", "margonda", tafts)).toBe("Dodi Andika & Siti Fatimah");
  });
  it("panggilan khusus toko", () => {
    expect(normalizeCanvasser("Galuh dan Ocha", "surabaya", tafts)).toBe("Galuh Ariyanto & Bernicha Putri Larossa");
  });
  it("nama yang tidak pasti tidak ditebak", () => {
    expect(resolveCanvassers("Galuh & Ocha", "margonda", tafts)).toEqual([{ name: "Galuh Ariyanto", known: true }, { name: "Ocha", known: false }]);
    expect(resolveCanvassers("Siti", "x", tafts)[0].known).toBe(false);
  });
  it("kartu per toko: total kunjungan sekali, per Taft termasuk yang 0", () => {
    const row = (canvasser: string) => ({ store: "margonda", canvasser, visit_at: "2026-12-01", result_status: "Deal" }) as Canvasing;
    const [s] = storeCanvassers([row("Dodi & Fatimah")], tafts);
    expect(s.total).toBe(1);
    expect(s.people.map((p) => [p.name, p.total])).toEqual([["Dodi Andika", 1], ["Siti Fatimah", 1], ["Muhammad Ramdan", 0]]);
  });
  it("kunjungan tim dihitung untuk tiap anggota", () => {
    const row = (canvasser: string) => ({ store: "margonda", canvasser, visit_at: "2026-12-01", result_status: "Deal" }) as Canvasing;
    const s = canvasserStats([row("Dodi & Fatimah"), row("DODI")], tafts);
    expect(s[0]).toMatchObject({ name: "Dodi Andika", total: 2, solo: 1, team: 1, days: 1, deal: 2 });
    expect(s[1]).toMatchObject({ name: "Siti Fatimah", total: 1 });
  });
});
