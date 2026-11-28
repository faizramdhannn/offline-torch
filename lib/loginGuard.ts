import { sql, ensureOnce } from "./neon";
import { dbMarkedDown, isDbUnavailable, markDbDown } from "./usersFallback";

// Pembatas percobaan login (anti tebak password): per username dan per IP.
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const USER_MAX = 8;
const IP_MAX = 40;

let schemaReady: Promise<void> | null = null;
function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = ensureOnce("login_guard", "v1", async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS login_attempts (
          key TEXT PRIMARY KEY,
          fails INT NOT NULL DEFAULT 0,
          first_at BIGINT NOT NULL DEFAULT 0,
          locked_until BIGINT NOT NULL DEFAULT 0
        )
      `;
    }).catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}

export function loginKeys(username: string, ip: string) {
  return { userKey: `u:${String(username || "").trim().toLowerCase()}`, ipKey: `ip:${ip || "unknown"}` };
}

// Neon mati: pembatas tetap jalan di memori (per instance server) supaya password tetap tidak bisa ditebak bebas.
const memory = new Map<string, { fails: number; first: number; until: number }>();
function memoryBump(key: string, max: number) {
  const now = Date.now();
  const old = memory.get(key);
  const cur = old && old.first >= now - WINDOW_MS ? old : { fails: 0, first: now, until: old?.until ?? 0 };
  cur.fails += 1;
  if (cur.fails >= max) cur.until = now + LOCK_MS;
  memory.set(key, cur);
}
async function guarded<T>(fromDb: () => Promise<T>, fromMemory: () => T): Promise<T> {
  if (!dbMarkedDown()) {
    try {
      return await fromDb();
    } catch (e) {
      if (!isDbUnavailable(e)) throw e;
      markDbDown();
    }
  }
  return fromMemory();
}

// Mengembalikan sisa detik terkunci (0 = boleh mencoba).
export async function lockedSeconds(userKey: string, ipKey: string): Promise<number> {
  const remaining = (until: number) => (until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0);
  return guarded(
    async () => {
      await ensureSchema();
      const rows = await sql`SELECT locked_until FROM login_attempts WHERE key IN (${userKey}, ${ipKey})`;
      return remaining(Math.max(0, ...rows.map((r: any) => Number(r.locked_until))));
    },
    () => remaining(Math.max(0, memory.get(userKey)?.until ?? 0, memory.get(ipKey)?.until ?? 0)),
  );
}

async function bump(key: string, max: number) {
  const now = Date.now();
  await sql`
    INSERT INTO login_attempts (key, fails, first_at, locked_until)
    VALUES (${key}, 1, ${now}, ${max <= 1 ? now + LOCK_MS : 0})
    ON CONFLICT (key) DO UPDATE SET
      fails = CASE WHEN login_attempts.first_at < ${now - WINDOW_MS} THEN 1 ELSE login_attempts.fails + 1 END,
      first_at = CASE WHEN login_attempts.first_at < ${now - WINDOW_MS} THEN ${now} ELSE login_attempts.first_at END,
      locked_until = CASE
        WHEN (CASE WHEN login_attempts.first_at < ${now - WINDOW_MS} THEN 1 ELSE login_attempts.fails + 1 END) >= ${max}
        THEN ${now + LOCK_MS} ELSE login_attempts.locked_until END
  `;
}

export async function recordFailure(userKey: string, ipKey: string) {
  await guarded(
    async () => {
      await ensureSchema();
      await Promise.all([bump(userKey, USER_MAX), bump(ipKey, IP_MAX)]);
    },
    () => { memoryBump(userKey, USER_MAX); memoryBump(ipKey, IP_MAX); },
  );
}

export async function clearFailures(userKey: string) {
  await guarded(
    async () => {
      await ensureSchema();
      await sql`DELETE FROM login_attempts WHERE key = ${userKey}`;
    },
    () => { memory.delete(userKey); },
  );
}
