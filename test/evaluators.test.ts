import { describe, expect, it } from "vitest";
import { fakeModel } from "@langchain/core/testing";
import { answerLength, fuzzyMatch, grounding, requirementsRecall, type TargetOutputs } from "../evals/evaluators.js";
import { FIXTURE_DIR, loadExamples } from "../evals/examples.js";
import { createTarget } from "../evals/target.js";
import { EXTRACT_REQUIREMENTS } from "../src/tools/extractRequirements.js";
import { SAVE_APPLICATION } from "../src/tools/saveApplication.js";
import { exampleEntries, goodReport, sampleRequirements } from "./helpers.js";

const outputs = (over: Partial<TargetOutputs> = {}): TargetOutputs => ({
  requirements: sampleRequirements,
  report: goodReport,
  citationIssues: [],
  citedEntries: {},
  ...over,
});

describe("fuzzyMatch", () => {
  it.each([
    ["TypeScript", "Strong TypeScript skills", true],
    ["Node.js", "node", true],
    ["team leadership", "leading a small team", true],
    ["Kubernetes", "Docker and ECS", false],
    ["API design", "REST API design experience", true],
    ["Go", "TypeScript", false],
  ])("%s ~ %s → %s", (a, b, expected) => {
    expect(fuzzyMatch(a, b)).toBe(expected);
  });
});

describe("requirementsRecall", () => {
  it("scores the share of labelled must-haves found", () => {
    const r = requirementsRecall(outputs(), { mustHaves: ["TypeScript", "Postgres", "Kubernetes", "API design"] });
    expect(r.score).toBe(0.75);
    expect(r.comment).toBe("FAIL; missed: Kubernetes");
  });

  it("passes at 80% or more", () => {
    expect(requirementsRecall(outputs(), { mustHaves: ["TypeScript", "Node"] }).comment).toBe("PASS");
  });

  it("scores 0 when extraction failed", () => {
    expect(requirementsRecall(outputs({ requirements: undefined }), { mustHaves: ["x"] }).score).toBe(0);
  });
});

describe("answerLength", () => {
  it("passes short answers and fails long ones", () => {
    expect(answerLength(outputs()).score).toBe(1);
    const long = { ...goodReport, answers: [{ ...goodReport.answers[0]!, answer: "word ".repeat(10) }] };
    expect(answerLength(outputs({ report: long }), 5)).toMatchObject({ score: 0, comment: "answer 1: 10 words" });
  });
});

describe("grounding", () => {
  it("maps the judge's verdict to a score", async () => {
    const judge = fakeModel().structuredResponse({ ungroundedClaims: ['"led a team of 40"'], grounded: false });
    const r = await grounding(outputs({ citedEntries: { "payments-api": "Led a team of four." } }), judge);
    expect(r).toEqual({ key: "grounding", score: 0, comment: '"led a team of 40"' });
  });
});

describe("eval target", () => {
  it("runs the agent, auto-approves the save and returns evaluator inputs", async () => {
    const model = fakeModel()
      .structuredResponse(sampleRequirements)
      .respondWithTools([{ name: EXTRACT_REQUIREMENTS, args: { adText: "ad" } }])
      .respondWithTools([{ name: SAVE_APPLICATION, args: { company: "Acme", role: "Eng", status: "drafted" } }])
      .respondWithTools([{ name: "FitReport", args: goodReport }]);
    const target = createTarget({ model, experience: exampleEntries() });

    const out = await target({ adText: "ad" });

    expect(out.requirements).toEqual(sampleRequirements);
    expect(out.report).toEqual(goodReport);
    expect(Object.keys(out.citedEntries)).toEqual(["payments-api"]);
  });
});

describe("fixtures", () => {
  it("are valid and made up", () => {
    const examples = loadExamples(FIXTURE_DIR);
    expect(examples.map((e) => e.id)).toEqual(["fake-backend-role", "fake-data-role"]);
  });
});
