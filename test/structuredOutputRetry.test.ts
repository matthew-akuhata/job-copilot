import { describe, expect, it } from "vitest";
import { HumanMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import { exampleEntries, goodReport } from "./helpers.js";

const FIT_REPORT = "FitReport";

describe("structuredOutputRetry", () => {
  it("retries an invalid FitReport inside the model node, without forking the graph", async () => {
    const model = fakeModel()
      .respondWithTools([{ name: FIT_REPORT, args: { ...goodReport, fitScore: 9 } }])
      .respondWithTools([{ name: FIT_REPORT, args: goodReport }]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    const result = await agent.invoke({ messages: [new HumanMessage("ad text")] });

    expect(result.structuredResponse).toEqual(goodReport);
    expect(model.calls).toHaveLength(2);
    expect(model.calls[1]!.messages.at(-1)!.text).toMatch(/failed validation/);
  });

  it("gives up after two retries", async () => {
    const bad = { name: FIT_REPORT, args: { ...goodReport, fitScore: 9 } };
    const model = fakeModel().respondWithTools([bad]).respondWithTools([bad]).respondWithTools([bad]);

    const agent = buildAgent({ model, experience: exampleEntries(), tracker: new Tracker(":memory:") });
    await expect(agent.invoke({ messages: [new HumanMessage("ad text")] })).rejects.toThrow(/FitReport/);
    expect(model.calls).toHaveLength(3);
  });
});
