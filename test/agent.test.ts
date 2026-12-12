import { describe, expect, it } from "vitest";
import { HumanMessage, SystemMessage, ToolMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import { EXTRACT_REQUIREMENTS } from "../src/tools/extractRequirements.js";
import { SEARCH_EXPERIENCE } from "../src/tools/searchExperience.js";
import { badReport, exampleEntries, goodReport, SAMPLE_AD, sampleRequirements } from "./helpers.js";

const FIT_REPORT = "FitReport";

describe("agent", () => {
  it("extracts requirements, searches, and returns a FitReport", async () => {
    const model = fakeModel()
      .structuredResponse(sampleRequirements)
      .respondWithTools([{ name: EXTRACT_REQUIREMENTS, args: { adText: SAMPLE_AD } }])
      .respondWithTools([{ name: SEARCH_EXPERIENCE, args: { keywords: ["TypeScript", "API design"] } }])
      .respondWithTools([{ name: FIT_REPORT, args: goodReport }]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    const result = await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });

    const tools = result.messages.filter((m) => ToolMessage.isInstance(m)).map((m) => (m as ToolMessage).name);
    expect(tools.slice(0, 2)).toEqual([EXTRACT_REQUIREMENTS, SEARCH_EXPERIENCE]);
    expect(result.structuredResponse).toEqual(goodReport);
    expect(result.citationIssues).toEqual([]);
  });

  it("experienceContext injects matching entries once requirements exist", async () => {
    const model = fakeModel()
      .structuredResponse(sampleRequirements)
      .respondWithTools([{ name: EXTRACT_REQUIREMENTS, args: { adText: SAMPLE_AD } }])
      .respondWithTools([{ name: FIT_REPORT, args: goodReport }]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });

    const systemText = (i: number) =>
      model.calls[i]!.messages.filter((m) => SystemMessage.isInstance(m)).map((m) => m.text).join("\n");
    expect(systemText(0)).not.toContain("[payments-api]");
    expect(systemText(1)).toContain("[payments-api]");
    expect(systemText(1)).not.toContain("[data-platform]");
  });

  it("citationGuard retries once and accepts a fixed report", async () => {
    const model = fakeModel()
      .respondWithTools([{ name: FIT_REPORT, args: badReport }])
      .respondWithTools([{ name: FIT_REPORT, args: goodReport }]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    const result = await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });

    expect(model.callCount).toBe(2);
    const retryPrompt = model.calls[1]!.messages.at(-1)!;
    expect(retryPrompt.text).toContain('unknown id "made-up-id"');
    expect(result.structuredResponse).toEqual(goodReport);
    expect(result.citationIssues).toEqual([]);
  });

  it("citationGuard flags the report after the retry also fails", async () => {
    const model = fakeModel()
      .respondWithTools([{ name: FIT_REPORT, args: badReport }])
      .respondWithTools([{ name: FIT_REPORT, args: badReport }]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    const result = await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });

    expect(model.callCount).toBe(2);
    expect(result.structuredResponse).toEqual(badReport);
    expect(result.citationIssues).toEqual([
      'Answer 1 ("Describe a system you led end to end.") cites unknown id "made-up-id".',
    ]);
  });
});

describe("experienceContext state", () => {
  it("copies the latest requirements into state", async () => {
    const model = fakeModel()
      .structuredResponse(sampleRequirements)
      .respondWithTools([{ name: EXTRACT_REQUIREMENTS, args: { adText: SAMPLE_AD } }])
      .respondWithTools([{ name: FIT_REPORT, args: goodReport }]);
    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    const result = await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });
    expect(result.jobRequirements).toEqual(sampleRequirements);
  });
});
