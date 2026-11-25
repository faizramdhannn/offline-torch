import { describe, expect, it } from "vitest";
import { buildShipperCatalog, priceBandIndex, priceBandLabel } from "../lib/shipperCatalog";

const row = (o: Record<string, any>) => ({ artikel: "Travi", warna: "Black", kategori: "Backpack", stok: "10", harga_normal: "0", harga_tampil: "80000", foto_utama: "", semua_foto: "", ...o });

describe("katalog shipper", () => {
  it("rentang harga", () => {
    expect(priceBandLabel(priceBandIndex(99_999))).toBe("Di bawah Rp100 rb");
    expect(priceBandLabel(priceBandIndex(100_000))).toBe("Rp100 rb – Rp250 rb");
    expect(priceBandLabel(priceBandIndex(750_000))).toBe("Rp500 rb – Rp1 jt");
    expect(priceBandLabel(priceBandIndex(1_000_000))).toBe("Rp1 jt ke atas");
    expect(priceBandLabel(priceBandIndex(0))).toBe("Harga belum diatur");
  });

  it("urut harga termurah dulu, dikelompokkan per rentang, tanpa harga di akhir", () => {
    const d = buildShipperCatalog([
      row({ artikel: "Mahal", harga_tampil: "1500000" }),
      row({ artikel: "Murah", harga_tampil: "50000" }),
      row({ artikel: "Tengah", harga_tampil: "300000" }),
      row({ artikel: "Tanpa", harga_tampil: "0" }),
      row({ artikel: "Tengah2", harga_tampil: "120000" }),
    ]);
    expect(d.products.map((p) => p.name)).toEqual(["Murah", "Tengah2", "Tengah", "Mahal", "Tanpa"]);
    expect(d.groups).toEqual(["Di bawah Rp100 rb", "Rp100 rb – Rp250 rb", "Rp250 rb – Rp500 rb", "Rp1 jt ke atas", "Harga belum diatur"]);
  });

  it("harga produk = warna ready termurah; stok 0 tidak ditulis", () => {
    const d = buildShipperCatalog([
      row({ warna: "Black", harga_tampil: "300000" }),
      row({ warna: "Navy", harga_tampil: "90000" }),
      row({ artikel: "Habis", stok: "0" }),
    ]);
    expect(d.products).toHaveLength(1);
    expect(d.groups).toEqual(["Di bawah Rp100 rb"]);
  });
});
