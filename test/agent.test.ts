import { describe, expect, it } from "vitest";
import { AIMessage, HumanMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent } from "../src/graph.js";
import { SYSTEM_PROMPT } from "../src/prompts.js";

describe("skeleton agent", () => {
  it("returns the model's reply and sends the system prompt", async () => {
    const model = fakeModel().respond(new AIMessage("G'day, paste a job ad to start."));
    const agent = buildAgent({ model });

    const result = await agent.invoke({ messages: [new HumanMessage("hello")] });

    expect(result.messages.at(-1)?.content).toBe("G'day, paste a job ad to start.");
    expect(model.callCount).toBe(1);
    const sent = model.calls[0]!.messages;
    expect(sent[0]!.text).toContain(SYSTEM_PROMPT.split("\n")[0]);
  });
});
