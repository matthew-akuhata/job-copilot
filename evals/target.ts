import { Command, MemorySaver } from "@langchain/langgraph";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { HumanMessage } from "langchain";
import { randomUUID } from "node:crypto";
import { buildAgent, type StructuredOutputStrategy } from "../src/graph.js";
import { Tracker } from "../src/lib/tracker.js";
import type { ExperienceEntry, FitReport, JobRequirements } from "../src/schemas.js";
import type { TargetOutputs } from "./evaluators.js";

/**
 * Builds the function evaluate() calls for each example: run the agent on the
 * ad, auto-approve any tracker write into a throwaway in-memory tracker, and
 * return what the evaluators need.
 */
export function createTarget(opts: {
  model: BaseChatModel;
  experience: ExperienceEntry[];
  structuredOutput?: StructuredOutputStrategy;
  systemPrompt?: string;
}) {
  const byId = new Map(opts.experience.map((e) => [e.id, e.body]));

  return async (inputs: { adText: string; followUp?: string }): Promise<TargetOutputs> => {
    const agent = buildAgent({
      ...opts,
      tracker: new Tracker(":memory:"),
      checkpointer: new MemorySaver(),
    });
    const config = { configurable: { thread_id: randomUUID() } };

    let state = (await agent.invoke({ messages: [new HumanMessage(inputs.adText)] }, config)) as any;
    for (let i = 0; state.__interrupt__?.length && i < 3; i++) {
      const n = state.__interrupt__.flatMap((x: any) => x.value?.actionRequests ?? []).length || 1;
      const decisions = Array.from({ length: n }, () => ({ type: "approve" }));
      state = await agent.invoke(new Command({ resume: { decisions } }), config);
    }

    // Optional second turn, e.g. "Write a cover letter for this role."
    if (inputs.followUp) {
      state = await agent.invoke({ messages: [new HumanMessage(inputs.followUp)] }, config);
      for (let i = 0; state.__interrupt__?.length && i < 3; i++) {
        const n = state.__interrupt__.flatMap((x: any) => x.value?.actionRequests ?? []).length || 1;
        state = await agent.invoke(
          new Command({ resume: { decisions: Array.from({ length: n }, () => ({ type: "approve" })) } }),
          config,
        );
      }
    }

    const report = state.structuredResponse as FitReport | undefined;
    const ids = new Set([
      ...(report?.answers.flatMap((a) => a.citedIds) ?? []),
      ...(report?.matched.flatMap((m) => m.experienceIds) ?? []),
      ...(report?.coverLetter?.paragraphs.flatMap((p) => p.citedIds) ?? []),
    ]);
    return {
      requirements: state.jobRequirements as JobRequirements | undefined,
      report,
      citationIssues: state.citationIssues ?? [],
      citedEntries: Object.fromEntries([...ids].filter((id) => byId.has(id)).map((id) => [id, byId.get(id)!])),
    };
  };
}
