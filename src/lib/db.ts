import type { Mission } from "./types";

type MissionRow = { data?: string };

// Minimal D1 shapes so this file compiles without extra type packages.
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<unknown>;
}

interface MissionStore {
  saveMission(mission: Mission): void;
  getMission(id: string): Mission | null;
  listMissions(): Mission[];
}

// D1's exec() splits on newlines, so keep this statement on one line.
const CREATE_TABLE_SQL = "CREATE TABLE IF NOT EXISTS missions (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL);";

const globalStore = globalThis as unknown as {
  __haggleD1Schema?: Promise<void>;
  __haggleNodeStore?: Promise<MissionStore>;
};

function isCloudflareWorker(): boolean {
  return (
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !==
    "undefined"
  );
}

/**
 * The hosted Freebuff Sites copy stores missions in Cloudflare D1.
 * A normal Node server does not have a D1 binding, so it uses the local
 * SQLite file in ./data/haggle.db instead.
 */
async function getD1(): Promise<D1Database | null> {
  if (!isCloudflareWorker()) return null;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const context = getCloudflareContext();
    const db = (context.env as { DB?: D1Database }).DB;
    return db && typeof db.prepare === "function" ? db : null;
  } catch (error) {
    console.error("[haggle] Could not open the hosted database.", error);
    return null;
  }
}

async function prepareD1(db: D1Database): Promise<void> {
  if (!globalStore.__haggleD1Schema) {
    globalStore.__haggleD1Schema = db.exec(CREATE_TABLE_SQL).then(() => undefined);
  }
  try {
    await globalStore.__haggleD1Schema;
  } catch (error) {
    globalStore.__haggleD1Schema = undefined;
    throw error;
  }
}

function parseMission(data: string | undefined, context: string): Mission | null {
  if (!data) return null;
  try {
    return JSON.parse(data) as Mission;
  } catch (error) {
    console.error(`[haggle] Could not parse stored mission (${context})`, error);
    return null;
  }
}

async function getNodeStore(): Promise<MissionStore> {
  if (!globalStore.__haggleNodeStore) {
    globalStore.__haggleNodeStore = (async () => {
      const fs = await import("node:fs");
      const path = await import("node:path");
      const { DatabaseSync } = await import("node:sqlite");
      const dbPath =
        process.env.HAGGLE_DB_PATH?.trim() ||
        path.join(process.cwd(), "data", "haggle.db");
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      const db = new DatabaseSync(dbPath);
      db.exec("PRAGMA journal_mode = WAL;");
      db.exec("PRAGMA busy_timeout = 4000;");
      db.exec(CREATE_TABLE_SQL);
      return {
        saveMission(mission: Mission) {
          db.prepare(
            `INSERT INTO missions (id, created_at, updated_at, status, data)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               updated_at = excluded.updated_at,
               status = excluded.status,
               data = excluded.data`,
          ).run(
            mission.id,
            mission.createdAt,
            mission.updatedAt,
            mission.status,
            JSON.stringify(mission),
          );
        },
        getMission(id: string) {
          const row = db
            .prepare("SELECT data FROM missions WHERE id = ?")
            .get(id) as MissionRow | undefined;
          return parseMission(row?.data, id);
        },
        listMissions() {
          const rows = db
            .prepare("SELECT data FROM missions ORDER BY created_at DESC")
            .all() as MissionRow[];
          const missions: Mission[] = [];
          for (const row of rows) {
            const mission = parseMission(row.data, "list");
            if (mission) missions.push(mission);
          }
          return missions;
        },
      };
    })();
  }
  try {
    return await globalStore.__haggleNodeStore;
  } catch (error) {
    globalStore.__haggleNodeStore = undefined;
    throw error;
  }
}

export async function saveMission(mission: Mission): Promise<void> {
  const d1 = await getD1();
  if (d1) {
    await prepareD1(d1);
    await d1
      .prepare(
        `INSERT INTO missions (id, created_at, updated_at, status, data)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           updated_at = excluded.updated_at,
           status = excluded.status,
           data = excluded.data`,
      )
      .bind(
        mission.id,
        mission.createdAt,
        mission.updatedAt,
        mission.status,
        JSON.stringify(mission),
      )
      .run();
    return;
  }
  const store = await getNodeStore();
  store.saveMission(mission);
}

export async function getMission(id: string): Promise<Mission | null> {
  const d1 = await getD1();
  if (d1) {
    await prepareD1(d1);
    const row = await d1
      .prepare("SELECT data FROM missions WHERE id = ?")
      .bind(id)
      .first<MissionRow>();
    return parseMission(row?.data, id);
  }
  const store = await getNodeStore();
  return store.getMission(id);
}

export async function listMissions(): Promise<Mission[]> {
  const d1 = await getD1();
  if (d1) {
    await prepareD1(d1);
    const result = await d1
      .prepare("SELECT data FROM missions ORDER BY created_at DESC")
      .all<MissionRow>();
    const missions: Mission[] = [];
    for (const row of result.results ?? []) {
      const mission = parseMission(row.data, "list");
      if (mission) missions.push(mission);
    }
    return missions;
  }
  const store = await getNodeStore();
  return store.listMissions();
}
