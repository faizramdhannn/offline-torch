import { describe, expect, it } from "vitest";
import { dateRange, orderDateKey } from "../lib/affiliateDate";

describe("filter tanggal affiliate", () => {
  it("memakai order_date, cadangan created_at", () => {
    expect(orderDateKey({ order_date: "2026-11-05", created_at: "07 Nov 2026, 10.00.00" })).toBe("2026-11-05");
    expect(orderDateKey({ order_date: "", created_at: "07 Nov 2026, 10.00.00" })).toBe("2026-11-07");
    expect(orderDateKey({})).toBe("");
  });

  it("batas inklusif, satu sisi saja, terbalik, dan tidak valid", () => {
    const r = dateRange("2026-11-01", "2026-11-30");
    expect([r.includes("2026-11-01"), r.includes("2026-11-30"), r.includes("2026-10-31"), r.includes("")]).toEqual([true, true, false, false]);
    expect(dateRange("2026-11-10", "").includes("2027-01-01")).toBe(true);
    expect(dateRange("2026-11-30", "2026-11-01").from).toBe("2026-11-01");
    const none = dateRange("abc", null);
    expect([none.active, none.includes("")]).toEqual([false, true]);
  });
});
