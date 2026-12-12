import { describe, expect, it } from "vitest";
import { formatProposal, formatReport, threadIdFor } from "../src/cliFormat.js";
import { goodReport } from "./helpers.js";

describe("threadIdFor", () => {
  it("slugs company and role", () => {
    expect(threadIdFor("Acme Pty. Ltd", "Senior Backend Engineer (TS)")).toBe("acme-pty-ltd--senior-backend-engineer-ts");
  });
  it("is stable across case and spacing", () => {
    expect(threadIdFor(" acme ", "ENGINEER")).toBe(threadIdFor("Acme", "Engineer"));
  });
  it("rejects empty input", () => {
    expect(() => threadIdFor("", "")).toThrow();
  });
});

describe("formatReport", () => {
  it("shows the score, citations and word counts", () => {
    const text = formatReport(goodReport);
    expect(text).toContain("fit 4/5");
    expect(text).toContain("cites: payments-api");
    expect(text).not.toContain("UNVERIFIED");
  });
  it("flags unverified answers", () => {
    expect(formatReport(goodReport, ["Answer 1 cites unknown id"])).toContain("UNVERIFIED");
  });
});

describe("formatProposal", () => {
  it("defaults status to drafted", () => {
    expect(formatProposal({ company: "Acme", role: "Eng" })).toContain("status:    drafted");
  });
});
