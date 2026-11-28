import { describe, expect, it } from "vitest";
import { isDbUnavailable, sheetRowToUser } from "../lib/usersFallback";

const KEYS = ["stock", "user_setting", "invoice_approval"];

describe("mode cadangan user dari sheet", () => {
  it("hanya aktif untuk kegagalan database, bukan error query biasa", () => {
    expect(isDbUnavailable(new Error('Server error (HTTP status 402): {"message":"exceeded the quota"}'))).toBe(true);
    expect(isDbUnavailable(new Error("Error connecting to database: TypeError: fetch failed"))).toBe(true);
    expect(isDbUnavailable(new Error('column "x" does not exist'))).toBe(false);
  });

  it("izin dari sheet; kolom yang tidak ada = FALSE; role ditebak atau dari kolom", () => {
    const store = sheetRowToUser({ user_name: "jogja", stock: "TRUE" }, KEYS);
    expect([store.role, store.active, store.stock, store.invoice_approval, store.db_fallback]).toEqual(["store", "TRUE", "TRUE", "FALSE", "TRUE"]);
    expect(sheetRowToUser({ user_name: "faizramdhann" }, KEYS).role).toBe("super_admin");
    expect(sheetRowToUser({ user_name: "x", user_setting: "TRUE" }, KEYS).role).toBe("admin");
    expect(sheetRowToUser({ user_name: "x", role: "merchant" }, KEYS).role).toBe("merchant");
  });

  it("active FALSE ditolak", () => {
    expect(sheetRowToUser({ user_name: "x", active: "false" }, KEYS).active).toBe("FALSE");
  });
});
