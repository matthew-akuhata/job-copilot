import { describe, expect, it } from "vitest";
import { checkCitations } from "../src/middleware/citationGuard.js";
import { goodReport } from "./helpers.js";

const ids = new Set(["payments-api", "mentoring"]);

describe("checkCitations", () => {
  it("passes a fully cited report", () => {
    expect(checkCitations(goodReport, ids)).toEqual([]);
  });

  it("flags answers with no citations", () => {
    const report = { ...goodReport, answers: [{ ...goodReport.answers[0]!, citedIds: [] }] };
    expect(checkCitations(report, ids)[0]).toMatch(/cites no experience ids/);
  });

  it("flags unknown ids in answers and matched requirements", () => {
    const report = {
      answers: [{ question: "Q", answer: "A", citedIds: ["nope"] }],
      matched: [{ requirement: "Go", experienceIds: ["ghost"] }],
    };
    expect(checkCitations(report, ids)).toEqual([
      'Answer 1 ("Q") cites unknown id "nope".',
      'Matched requirement "Go" cites unknown id "ghost".',
    ]);
  });
});
