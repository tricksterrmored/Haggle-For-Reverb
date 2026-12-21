import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Mission } from "./types";

const globalStore = globalThis as unknown as {
  __haggleDb?: DatabaseSync;
};

function openDatabase(): DatabaseSync {
  const dbPath =
    process.env.HAGGLE_DB_PATH?.trim() ||
    path.join(process.cwd(), "data", "haggle.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 4000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS missions (
      id TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      status TEXT NOT NULL,
      data TEXT NOT NULL
    );
  `);
  return db;
}

function getDb(): DatabaseSync {
  if (!globalStore.__haggleDb) {
    globalStore.__haggleDb = openDatabase();
  }
  return globalStore.__haggleDb;
}

export function saveMission(mission: Mission): void {
  const statement = getDb().prepare(`
    INSERT INTO missions (id, created_at, updated_at, status, data)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      updated_at = excluded.updated_at,
      status = excluded.status,
      data = excluded.data
  `);
  statement.run(
    mission.id,
    mission.createdAt,
    mission.updatedAt,
    mission.status,
    JSON.stringify(mission),
  );
}

export function getMission(id: string): Mission | null {
  const row = getDb()
    .prepare("SELECT data FROM missions WHERE id = ?")
    .get(id) as { data?: string } | undefined;
  if (!row?.data) return null;
  try {
    return JSON.parse(row.data) as Mission;
  } catch (error) {
    console.error("[haggle] Could not parse stored mission", id, error);
    return null;
  }
}

export function listMissions(): Mission[] {
  const rows = getDb()
    .prepare("SELECT data FROM missions ORDER BY created_at DESC")
    .all() as Array<{ data?: string }>;
  const missions: Mission[] = [];
  for (const row of rows) {
    if (!row.data) continue;
    try {
      missions.push(JSON.parse(row.data) as Mission);
    } catch (error) {
      console.error("[haggle] Skipping unreadable mission row", error);
    }
  }
  return missions;
}
