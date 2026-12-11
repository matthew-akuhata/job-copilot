import { createAgent } from "langchain";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { SYSTEM_PROMPT } from "./prompts.js";
import type { ExperienceEntry } from "./schemas.js";
import { createExtractRequirementsTool } from "./tools/extractRequirements.js";
import { createSearchExperienceTool } from "./tools/searchExperience.js";

export interface BuildAgentOptions {
  /** The chat model. Tests pass a fake model here. */
  model: BaseChatModel;
  /** Parsed experience bank entries. */
  experience: ExperienceEntry[];
}

/**
 * Builds the agent without a checkpointer: the LangGraph dev server provides
 * persistence, and the CLI and tests pass their own.
 */
export function buildAgent({ model, experience }: BuildAgentOptions) {
  return createAgent({
    model,
    tools: [createExtractRequirementsTool(model), createSearchExperienceTool(experience)],
    systemPrompt: SYSTEM_PROMPT,
  });
}
