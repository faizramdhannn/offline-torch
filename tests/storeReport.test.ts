import { describe, expect, it } from "vitest";
import { groupBy, parseVisitorSheet, periodRange, storeStats, sumStats } from "../lib/storeReport";

describe("periodRange", () => {
  it("minggu ini Senin–Minggu, pembanding sampai hari yang sama", () => {
    expect(periodRange("this_week", "2026-12-03")).toEqual({ from: "2026-11-30", to: "2026-12-06", prevFrom: "2026-11-23", prevTo: "2026-11-26" });
    expect(periodRange("this_week", "2026-12-06").from).toBe("2026-11-30");
  });
  it("bulan ini tidak melewati akhir bulan lalu", () => {
    expect(periodRange("this_month", "2026-03-31")).toMatchObject({ prevFrom: "2026-02-01", prevTo: "2026-02-28" });
  });
});

describe("traffic vs survei", () => {
  const visitors = parseVisitorSheet(
    [{ traffic_date: "1 Desember 2026", lembong: "15", jogja: "" }, { traffic_date: "2 Desember 2026", lembong: "0", jogja: "7" }],
    "2026-12-01", "2026-12-02",
  );
  it("sel kosong = belum diisi, 0 tetap 0", () => {
    expect(visitors.stores).toEqual(["jogja", "lembong"]);
    expect(visitors.rows).toHaveLength(3);
  });
  it("rasio hanya memakai hari yang traffic-nya terisi", () => {
    const surveys = [
      { date: "2026-12-01", store_location: "Jogja", customer_convert: "Beli" },
      { date: "2026-12-02", store_location: "jogja", customer_convert: "Tidak Beli" },
    ];
    const stats = storeStats(surveys, visitors.rows, visitors.stores, "2026-12-01", "2026-12-02");
    expect(stats[0]).toMatchObject({ traffic: 7, survey: 2, surveyMatched: 1, missing: 1, beli: 1 });
    expect(sumStats(stats, "2026-12-01", "2026-12-02")).toMatchObject({ traffic: 22, survey: 2 });
  });
  it("groupBy melewati nilai kosong", () => {
    expect(groupBy([{ a: "x", customer_convert: "Beli" }, { a: "" }, { a: "x" }], "a")).toEqual([{ name: "x", total: 2, beli: 1 }]);
  });
});
