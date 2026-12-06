import { describe, it, expect } from "vitest";
import { compareValues, dateTime } from "@/hooks/useSortableTable";

describe("urut tabel", () => {
  it("tanggal berbagai format terurut benar, kosong paling lama", () => {
    expect(["2026-12-03", "2026-01-20", "2026-11-05"].sort(compareValues)).toEqual(["2026-01-20", "2026-11-05", "2026-12-03"]);
    expect(["03/12/2026 10:00:00", "20/01/2026", "05/11/2026 08:00"].sort(compareValues)).toEqual(["20/01/2026", "05/11/2026 08:00", "03/12/2026 10:00:00"]);
    expect(["2026-12-03T08:00:00.000Z", "", "2026-12-03T07:00:00Z"].sort(compareValues)).toEqual(["", "2026-12-03T07:00:00Z", "2026-12-03T08:00:00.000Z"]);
    expect(dateTime("Rp 10.000")).toBeNaN();
  });
  it("angka dan teks tetap seperti semula", () => {
    expect(["Rp 10.000", "Rp 9.000"].sort(compareValues)).toEqual(["Rp 9.000", "Rp 10.000"]);
    expect(["b", "a"].sort(compareValues)).toEqual(["a", "b"]);
  });
});
