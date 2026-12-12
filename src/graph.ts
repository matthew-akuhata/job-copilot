import { createAgent } from "langchain";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { SYSTEM_PROMPT } from "./prompts.js";

export interface BuildAgentOptions {
  /** The chat model. Tests pass a fake model here. */
  model: BaseChatModel;
}

/**
 * Builds the agent without a checkpointer: the LangGraph dev server provides
 * persistence, and the CLI and tests pass their own.
 */
export function buildAgent({ model }: BuildAgentOptions) {
  return createAgent({
    model,
    tools: [],
    systemPrompt: SYSTEM_PROMPT,
  });
}
