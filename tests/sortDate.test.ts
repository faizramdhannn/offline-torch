import { describe, it, expect } from "vitest";
import { compareValues } from "@/hooks/useSortableTable";

describe("urut tabel", () => {
  it("tanggal dalam tahun yang sama tetap terurut, angka tetap angka", () => {
    expect(["2026-12-03", "2026-01-20", "2026-11-05"].sort(compareValues)).toEqual(["2026-01-20", "2026-11-05", "2026-12-03"]);
    expect(["Rp 10.000", "Rp 9.000"].sort(compareValues)).toEqual(["Rp 9.000", "Rp 10.000"]);
  });
});
