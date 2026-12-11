import { createAgent } from "langchain";
import { SYSTEM_PROMPT } from "./prompts.js";

// Milestone 1 (skeleton): a tool-less agent served by `pnpm dev`.
// No checkpointer here: the LangGraph dev server provides persistence.
// Tools, middleware and responseFormat arrive in milestones 2 to 4.
export const agent = createAgent({
  model: process.env.MODEL ?? "anthropic:claude-haiku-5-5",
  tools: [],
  systemPrompt: SYSTEM_PROMPT,
});
