import { describe, expect, it } from "vitest";
import { avgFitScore, GROUNDING_PROMPT, judgeSystemPrompt, unverifiedShare, type TargetOutputs } from "../evals/evaluators.js";
import { preferenceScores } from "../evals/pairwise.js";
import { resolveSystemPrompt } from "../src/promptSource.js";
import { SYSTEM_PROMPT } from "../src/prompts.js";
import { goodReport } from "./helpers.js";

const out = (fitScore: number, issues: string[] = []): TargetOutputs => ({
  report: { ...goodReport, fitScore },
  citationIssues: issues,
  citedEntries: {},
});

describe("pairwise preferenceScores", () => {
  it("gives the preferred run 1", () => {
    expect(preferenceScores("B", "a", "b")).toEqual({ a: 0, b: 1 });
  });
  it("splits a tie", () => {
    expect(preferenceScores("tie", "a", "b")).toEqual({ a: 0.5, b: 0.5 });
  });
});

describe("summary evaluators", () => {
  it("averages fit scores", () => {
    expect(avgFitScore([out(3), out(4), out(4)]).score).toBe(3.67);
  });
  it("counts unverified runs", () => {
    expect(unverifiedShare([out(3), out(4, ["bad id"])])).toMatchObject({ score: 0.5, comment: "1/2 runs" });
  });
});

describe("judgeSystemPrompt", () => {
  it("is the base prompt without examples", () => {
    expect(judgeSystemPrompt([])).toBe(GROUNDING_PROMPT);
  });
  it("appends calibrated examples", () => {
    const p = judgeSystemPrompt([{ input: "Answer X", verdict: { ungroundedClaims: [], grounded: true }, note: "ok" }]);
    expect(p).toContain("Example 1:\nAnswer X");
    expect(p).toContain("Why: ok");
  });
});

describe("resolveSystemPrompt", () => {
  it("uses the local prompt by default", async () => {
    expect(await resolveSystemPrompt({})).toEqual({ text: SYSTEM_PROMPT, source: "local" });
  });
});
