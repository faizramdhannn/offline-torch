import { describe, it, expect } from "vitest";
import { viewersOn } from "@/lib/pagePresence";
import { createToken } from "@/lib/ablyServer";

describe("siapa sedang membuka halaman", () => {
  it("hanya orang lain di halaman sama, satu akun sekali", () => {
    const m = (clientId: string, page: string, name = "") => ({ clientId, data: { page, name } });
    const r = viewersOn([m("user:a", "/stock", "Ani"), m("user:a", "/stock", "Ani"), m("user:b", "/sales", "Budi"), m("user:saya", "/stock"), { clientId: "user:c", data: JSON.stringify({ page: "/stock" }) }], "/stock", "user:saya");
    expect(r.map((v) => v.name)).toEqual(["Ani", "c"]);
  });
  it("token halaman hanya berhak atas channel pages", async () => {
    process.env.ABLY_API_KEY = "app.key:rahasia";
    const t = (await createToken("user:a", "pages")) as { capability: string };
    expect(Object.keys(JSON.parse(t.capability))).toEqual(["pages"]);
  });
});
