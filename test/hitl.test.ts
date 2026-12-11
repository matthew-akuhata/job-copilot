import { describe, expect, it } from "vitest";
import { Command, MemorySaver } from "@langchain/langgraph";
import { HumanMessage } from "langchain";
import { fakeModel } from "@langchain/core/testing";
import { buildAgent } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import { SAVE_APPLICATION } from "../src/tools/saveApplication.js";
import { exampleEntries, goodReport } from "./helpers.js";

const proposed = { company: "Acme Pty Ltd", role: "Senior Backend Engineer", fitScore: 4, status: "drafted" };

function setup() {
  const tracker = new Tracker(":memory:");
  const model = fakeModel()
    .respondWithTools([{ name: SAVE_APPLICATION, args: proposed }])
    .respondWithTools([{ name: "FitReport", args: goodReport }]);
  const agent = buildAgent({ model, experience: exampleEntries(), tracker, checkpointer: new MemorySaver() });
  const config = { configurable: { thread_id: "acme-senior-backend" } };
  return { tracker, agent, config };
}

describe("save_application behind human-in-the-loop", () => {
  it("pauses before writing, then writes on approve", async () => {
    const { tracker, agent, config } = setup();

    const paused = await agent.invoke({ messages: [new HumanMessage("ad text")] }, config);
    expect(paused.__interrupt__).toHaveLength(1);
    expect(tracker.list()).toHaveLength(0);

    const done = await agent.invoke(new Command({ resume: { decisions: [{ type: "approve" }] } }), config);
    expect(tracker.list()).toEqual([expect.objectContaining({ ...proposed, threadId: "acme-senior-backend" })]);
    expect(done.structuredResponse).toEqual(goodReport);
  });

  it("writes the edited row on edit", async () => {
    const { tracker, agent, config } = setup();
    await agent.invoke({ messages: [new HumanMessage("ad text")] }, config);
    await agent.invoke(
      new Command({
        resume: {
          decisions: [
            { type: "edit", editedAction: { name: SAVE_APPLICATION, args: { ...proposed, status: "applied" } } },
          ],
        },
      }),
      config,
    );
    expect(tracker.list()[0]!.status).toBe("applied");
  });

  it("writes nothing on reject", async () => {
    const { tracker, agent, config } = setup();
    await agent.invoke({ messages: [new HumanMessage("ad text")] }, config);
    const done = await agent.invoke(
      new Command({ resume: { decisions: [{ type: "reject", message: "Not this one" }] } }),
      config,
    );
    expect(tracker.list()).toHaveLength(0);
    expect(done.structuredResponse).toEqual(goodReport);
  });
});
