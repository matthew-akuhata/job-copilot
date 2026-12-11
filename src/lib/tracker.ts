import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Application, type ApplicationStatus } from "../schemas.js";

export interface TrackerRow extends Application {
  id: number;
  threadId: string | null;
  createdAt: string;
  updatedAt: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  url TEXT,
  fit_score INTEGER CHECK (fit_score BETWEEN 1 AND 5),
  status TEXT NOT NULL,
  thread_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (company, role)
);`;

/** The local application tracker (data/tracker.db). Pass ":memory:" in tests. */
export class Tracker {
  private db: Database.Database;

  constructor(path: string, private now: () => Date = () => new Date()) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(SCHEMA);
  }

  /** Inserts, or updates the existing row for the same company and role. */
  upsert(app: Application, threadId?: string): TrackerRow {
    const a = Application.parse(app);
    const ts = this.now().toISOString();
    this.db
      .prepare(
        `INSERT INTO applications (company, role, url, fit_score, status, thread_id, notes, created_at, updated_at)
         VALUES (@company, @role, @url, @fitScore, @status, @threadId, @notes, @ts, @ts)
         ON CONFLICT (company, role) DO UPDATE SET
           url = COALESCE(excluded.url, url),
           fit_score = COALESCE(excluded.fit_score, fit_score),
           status = excluded.status,
           thread_id = COALESCE(excluded.thread_id, thread_id),
           notes = COALESCE(excluded.notes, notes),
           updated_at = excluded.updated_at`,
      )
      .run({
        company: a.company,
        role: a.role,
        url: a.url ?? null,
        fitScore: a.fitScore ?? null,
        status: a.status,
        threadId: threadId ?? null,
        notes: a.notes ?? null,
        ts,
      });
    return this.get(a.company, a.role)!;
  }

  get(company: string, role: string): TrackerRow | undefined {
    const row = this.db
      .prepare("SELECT * FROM applications WHERE company = ? AND role = ?")
      .get(company, role) as DbRow | undefined;
    return row && toRow(row);
  }

  list(status?: ApplicationStatus): TrackerRow[] {
    const rows = (
      status
        ? this.db.prepare("SELECT * FROM applications WHERE status = ? ORDER BY updated_at DESC").all(status)
        : this.db.prepare("SELECT * FROM applications ORDER BY updated_at DESC").all()
    ) as DbRow[];
    return rows.map(toRow);
  }

  close() {
    this.db.close();
  }
}

interface DbRow {
  id: number;
  company: string;
  role: string;
  url: string | null;
  fit_score: number | null;
  status: ApplicationStatus;
  thread_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

const toRow = (r: DbRow): TrackerRow => ({
  id: r.id,
  company: r.company,
  role: r.role,
  url: r.url ?? undefined,
  fitScore: r.fit_score ?? undefined,
  status: r.status,
  threadId: r.thread_id,
  notes: r.notes ?? undefined,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
