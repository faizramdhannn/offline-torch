import { describe, it, expect } from "vitest";
import { tally, weekStartISO, buildWeekly, groupBy, buildInsights, visitDate } from "@/lib/canvasingReport";
import type { Canvasing } from "@/types";

const row = (o: Partial<Canvasing>): Canvasing => ({ id: "1", store: "a", name: "x", contact_person: "", category: "", sub_category: "", canvasser: "", visit_at: "2026-11-16", result_status: "Deal", notes: "", image_url: "", created_at: "", update_at: "", ...o });

describe("canvasingReport", () => {
  it("tally mengelompokkan status", () => {
    const t = tally([row({}), row({ result_status: "Follow Up" }), row({ result_status: "Cancel" }), row({ result_status: "Reject" })]);
    expect(t).toEqual({ total: 4, deal: 1, pipeline: 1, lost: 2, rate: 25 });
  });
  it("minggu dimulai Senin", () => {
    expect(weekStartISO("2026-11-16")).toBe("2026-11-16"); // Senin
    expect(weekStartISO("2026-11-22")).toBe("2026-11-16"); // Minggu
    expect(weekStartISO("2026-11-23")).toBe("2026-11-23");
  });
  it("buildWeekly mengisi minggu kosong", () => {
    const w = buildWeekly([row({ visit_at: "2026-11-02" }), row({ visit_at: "2026-11-17" })]);
    expect(w.map((x) => x.weekStart)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(w[1].total).toBe(0);
  });
  it("visitDate tahan format aneh", () => {
    expect(visitDate("2026-11-16")).toBe("2026-11-16");
    expect(visitDate("")).toBeNull();
    expect(visitDate("bukan tanggal")).toBeNull();
  });
  it("groupBy mengurutkan terbanyak & membatasi topN", () => {
    const g = groupBy([row({ store: "a" }), row({ store: "a" }), row({ store: "b" })], "store", (s) => s.toUpperCase(), 1);
    expect(g).toHaveLength(1);
    expect(g[0].name).toBe("A");
  });
  it("buildInsights kosong bila tanpa data, terisi bila ada", () => {
    expect(buildInsights([], { weekly: [], stores: [], categories: [], canvassers: [] })).toEqual([]);
    const rows = [row({}), row({ result_status: "Follow Up" })];
    const out = buildInsights(rows, { weekly: buildWeekly(rows), stores: groupBy(rows, "store"), categories: [], canvassers: [] });
    expect(out[0]).toContain("2 kunjungan");
    expect(out.some((s) => s.includes("prospek masih berjalan"))).toBe(true);
  });
});
