import { describe, expect, it } from "vitest";
import { Tracker } from "../src/lib/tracker.js";

const clock = () => {
  let t = Date.parse("2026-12-11T00:00:00Z");
  return () => new Date((t += 60_000));
};

describe("Tracker", () => {
  it("inserts with defaults and timestamps", () => {
    const tracker = new Tracker(":memory:", clock());
    const row = tracker.upsert({ company: "Acme", role: "Engineer", fitScore: 4, status: "drafted" }, "thread-1");
    expect(row).toMatchObject({ id: 1, company: "Acme", status: "drafted", fitScore: 4, threadId: "thread-1" });
    expect(row.createdAt).toBe(row.updatedAt);
  });

  it("upserts on (company, role), keeping created_at and earlier values", () => {
    const tracker = new Tracker(":memory:", clock());
    const first = tracker.upsert({ company: "Acme", role: "Engineer", url: "https://acme.example/job", status: "drafted" });
    const second = tracker.upsert({ company: "Acme", role: "Engineer", status: "applied" });
    expect(tracker.list()).toHaveLength(1);
    expect(second.id).toBe(first.id);
    expect(second.status).toBe("applied");
    expect(second.url).toBe("https://acme.example/job");
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.updatedAt > first.updatedAt).toBe(true);
  });

  it("lists newest first and filters by status", () => {
    const tracker = new Tracker(":memory:", clock());
    tracker.upsert({ company: "A", role: "R", status: "drafted" });
    tracker.upsert({ company: "B", role: "R", status: "applied" });
    expect(tracker.list().map((r) => r.company)).toEqual(["B", "A"]);
    expect(tracker.list("applied").map((r) => r.company)).toEqual(["B"]);
  });
});
