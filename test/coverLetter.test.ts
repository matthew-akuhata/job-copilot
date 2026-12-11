import { describe, expect, it } from "vitest";
import { HumanMessage } from "langchain";
import { MemorySaver } from "@langchain/langgraph";
import { fakeModel } from "@langchain/core/testing";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { grounding, letterLength } from "../evals/evaluators.js";
import { formatReport } from "../src/cliFormat.js";
import { buildAgent } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import { checkCitations } from "../src/middleware/citationGuard.js";
import { exampleEntries, goodReport, reportWithLetter } from "./helpers.js";

const ids = new Set(["payments-api"]);

describe("cover letter citations", () => {
  it("accepts uncited opening and closing paragraphs", () => {
    expect(checkCitations(reportWithLetter, ids)).toEqual([]);
  });

  it("requires body paragraphs to cite, and ids to exist", () => {
    const letter = {
      paragraphs: [
        { kind: "body" as const, text: "Claim.", citedIds: [] },
        { kind: "closing" as const, text: "Thanks.", citedIds: ["ghost"] },
      ],
    };
    expect(checkCitations({ ...goodReport, coverLetter: letter }, ids)).toEqual([
      "Cover letter paragraph 1 (body) cites no experience ids.",
      'Cover letter paragraph 2 (closing) cites unknown id "ghost".',
    ]);
  });
});

describe("letterLength", () => {
  const outputs = (report = reportWithLetter) => ({ report, citationIssues: [], citedEntries: {} });
  it("passes without a letter or within the limit", () => {
    expect(letterLength(outputs(goodReport)).score).toBe(1);
    expect(letterLength(outputs()).score).toBe(1);
  });
  it("fails over the limit", () => {
    expect(letterLength(outputs(), 10)).toMatchObject({ score: 0, comment: "22 words (limit 10)" });
  });
});

describe("grounding judge", () => {
  it("sees cover-letter body paragraphs", async () => {
    let sent = "";
    const judge = {
      withStructuredOutput: () => ({
        invoke: async (msgs: { content: string }[]) => {
          sent = msgs.map((m) => m.content).join("\n");
          return { ungroundedClaims: [], grounded: true };
        },
      }),
    } as unknown as BaseChatModel;
    await grounding({ report: reportWithLetter, citationIssues: [], citedEntries: {} }, judge);
    expect(sent).toContain("cover letter body paragraph 1");
    expect(sent).toContain("I led the payments API rebuild in TypeScript.");
    expect(sent).not.toContain("I'd welcome a chat.");
  });
});

describe("agent follow-up", () => {
  it("returns a report with a cover letter on a second turn", async () => {
    const model = fakeModel()
      .respondWithTools([{ name: "FitReport", args: goodReport }])
      .respondWithTools([{ name: "FitReport", args: reportWithLetter }]);
    const agent = buildAgent({
      model,
      experience: exampleEntries(),
      tracker: new Tracker(":memory:"),
      checkpointer: new MemorySaver(),
    });
    const config = { configurable: { thread_id: "t" } };
    await agent.invoke({ messages: [new HumanMessage("ad")] }, config);
    const second = await agent.invoke({ messages: [new HumanMessage("Write a cover letter.")] }, config);
    expect(second.structuredResponse.coverLetter).toEqual(reportWithLetter.coverLetter);
    expect(second.citationIssues).toEqual([]);
  });
});

describe("formatReport", () => {
  it("prints the letter with citations", () => {
    const text = formatReport(reportWithLetter);
    expect(text).toContain("Cover letter (22 words):");
    expect(text).toContain("cites: payments-api");
  });
});
