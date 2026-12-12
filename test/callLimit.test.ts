import { describe, expect, it } from "vitest";
import { AIMessage, HumanMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent, MODEL_CALL_LIMIT } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import { SEARCH_EXPERIENCE } from "../src/tools/searchExperience.js";
import { exampleEntries } from "./helpers.js";

describe("modelCallLimitMiddleware", () => {
  it(`ends a looping run after ${MODEL_CALL_LIMIT} model calls`, async () => {
    const model = fakeModel();
    for (let i = 0; i < MODEL_CALL_LIMIT + 5; i++) {
      // Explicit empty content: respondWithTools echoes its input, which grows each turn.
      model.respond(
        new AIMessage({
          content: "",
          tool_calls: [{ id: `call-${i}`, name: SEARCH_EXPERIENCE, args: { keywords: ["cobol"] } }],
        }),
      );
    }
    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    await agent.invoke({ messages: [new HumanMessage("loop forever")] }, { recursionLimit: 100 });
    expect(model.callCount).toBe(MODEL_CALL_LIMIT);
  });
});
