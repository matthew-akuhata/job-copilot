import { describe, expect, it } from "vitest";
import { AIMessage, HumanMessage, ToolMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent } from "../src/graph.js";
import { EXTRACT_REQUIREMENTS } from "../src/tools/extractRequirements.js";
import { SEARCH_EXPERIENCE } from "../src/tools/searchExperience.js";
import { exampleEntries, SAMPLE_AD, sampleRequirements } from "./helpers.js";

describe("agent with read-only tools", () => {
  it("extracts requirements, then searches the experience bank", async () => {
    const model = fakeModel()
      .structuredResponse(sampleRequirements)
      .respondWithTools([{ name: EXTRACT_REQUIREMENTS, args: { adText: SAMPLE_AD } }])
      .respondWithTools([{ name: SEARCH_EXPERIENCE, args: { keywords: ["TypeScript", "API design"] } }])
      .respond(new AIMessage("Strong match: [payments-api]."));

    const agent = buildAgent({ model, experience: exampleEntries() });
    const result = await agent.invoke({ messages: [new HumanMessage(SAMPLE_AD)] });

    const tools = result.messages.filter((m): m is ToolMessage => ToolMessage.isInstance(m));
    expect(tools.map((t) => t.name)).toEqual([EXTRACT_REQUIREMENTS, SEARCH_EXPERIENCE]);
    expect(JSON.parse(tools[0]!.text)).toEqual(sampleRequirements);
    expect(JSON.parse(tools[1]!.text)[0].id).toBe("payments-api");
    expect(result.messages.at(-1)!.text).toBe("Strong match: [payments-api].");
  });
});
