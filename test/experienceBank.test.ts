import { describe, expect, it } from "vitest";
import { parseExperienceBank, searchExperience } from "../src/lib/experienceBank.js";
import { exampleEntries } from "./helpers.js";

const entry = (id: string, tags = "[a]", body = "Body text.") =>
  `### ${id}\n---\nid: ${id}\nperiod: 2024\ntags: ${tags}\n---\n${body}\n`;

describe("parseExperienceBank", () => {
  it("parses the committed example bank", () => {
    const entries = exampleEntries();
    expect(entries.map((e) => e.id)).toEqual([
      "payments-api",
      "support-chatbot",
      "data-platform",
      "mentoring",
      "react-dashboard",
    ]);
    expect(entries[0]!.tags).toContain("typescript");
    expect(entries[0]!.period).toBe("2023");
  });

  it("ignores text before the first entry and keeps multi-line bodies", () => {
    const [e] = parseExperienceBank(`# Title\nintro\n\n${entry("one", "[x]", "Line 1.\nLine 2.")}`);
    expect(e!.body).toBe("Line 1.\nLine 2.");
  });

  it("rejects duplicate ids", () => {
    expect(() => parseExperienceBank(entry("dup") + entry("dup"))).toThrow(/Duplicate/);
  });

  it("rejects an entry without a YAML block", () => {
    expect(() => parseExperienceBank("### Oops\nno yaml here\n")).toThrow(/YAML/);
  });

  it("rejects an entry without an id", () => {
    expect(() => parseExperienceBank("### X\n---\ntags: [a]\n---\nbody\n")).toThrow(/invalid/);
  });
});

describe("searchExperience", () => {
  const entries = exampleEntries();

  it("ranks tag matches above body matches", () => {
    const results = searchExperience(entries, ["TypeScript", "Postgres"]);
    expect(results[0]!.entry.id).toBe("payments-api");
    expect(results[0]!.score).toBe(6);
  });

  it("matches multi-word keywords against hyphenated tags", () => {
    const results = searchExperience(entries, ["tool calling"]);
    expect(results.map((r) => r.entry.id)).toEqual(["support-chatbot"]);
  });

  it("finds body-only matches with a lower score", () => {
    const results = searchExperience(entries, ["Playwright"]);
    expect(results).toHaveLength(1);
    expect(results[0]!.score).toBe(1);
  });

  it("is deterministic on ties and respects the limit", () => {
    const results = searchExperience(entries, ["typescript"], 1);
    expect(results.map((r) => r.entry.id)).toEqual(["payments-api"]);
  });

  it("returns nothing for unknown keywords", () => {
    expect(searchExperience(entries, ["COBOL"])).toEqual([]);
  });
});
