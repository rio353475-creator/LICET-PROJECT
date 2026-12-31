import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";

declare global {
  var _postgresPool: Pool | undefined;
}

const hasSqlConfig = Boolean(
  process.env["SQL_HOST"] &&
    process.env["SQL_USER"] &&
    process.env["SQL_DB_NAME"]
);

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env["SQL_HOST"],
      user: process.env["SQL_USER"],
      password: process.env["SQL_PASSWORD"],
      database: process.env["SQL_DB_NAME"],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle SQL pool client:", err);
    });
  }
  return global._postgresPool;
};

function createMockDb() {
  let seq = 1;
  const makeChain = (rows: Record<string, unknown>[]) => {
    const chain: Record<string, unknown> = {
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(rows).then(resolve, reject),
      catch: (reject: (e: unknown) => unknown) => Promise.resolve(rows).catch(reject),
      finally: (cb: () => void) => Promise.resolve(rows).finally(cb),
    };
    const proxy = new Proxy(chain, {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        return () => proxy;
      },
    });
    return proxy;
  };

  return {
    select: () => makeChain([]),
    selectDistinct: () => makeChain([]),
    insert: () => ({
      values: (val: unknown) => {
        const list = Array.isArray(val) ? val : [val];
        const rows = list.map((item) => ({
          id: seq++,
          xp: 0,
          role: "student",
          onboarded: false,
          listed: false,
          hide: false,
          goal: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...(typeof item === "object" && item !== null ? item : {}),
        }));
        return makeChain(rows);
      },
    }),
    update: () => ({
      set: (val: unknown) => {
        const row = {
          id: 1,
          xp: 0,
          role: "student",
          onboarded: false,
          listed: false,
          hide: false,
          goal: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...(typeof val === "object" && val !== null ? val : {}),
        };
        return makeChain([row]);
      },
    }),
    delete: () => makeChain([]),
    query: new Proxy(
      {},
      {
        get: () => ({
          findMany: async () => [],
          findFirst: async () => null,
          findUnique: async () => null,
          create: async (d: { data?: unknown }) => d?.data ?? {},
          update: async (d: { data?: unknown }) => d?.data ?? {},
          delete: async () => ({}),
        }),
      }
    ),
  };
}

let db: ReturnType<typeof drizzle<typeof schema>>;
if (hasSqlConfig) {
  try {
    const pool = createPool();
    db = drizzle(pool, { schema });
  } catch {
    console.warn("[AI Studio] Database not connected — using mock");
    db = createMockDb() as unknown as ReturnType<typeof drizzle<typeof schema>>;
  }
} else {
  console.warn("[AI Studio] SQL_HOST not configured — using in-memory database mock (data lost on restart).");
  db = createMockDb() as unknown as ReturnType<typeof drizzle<typeof schema>>;
}

export { db };
