import { createAgent, providerStrategy, toolStrategy } from "langchain";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createCitationGuardMiddleware } from "./middleware/citationGuard.js";
import { createExperienceContextMiddleware } from "./middleware/experienceContext.js";
import { createStructuredOutputRetryMiddleware } from "./middleware/structuredOutputRetry.js";
import { SYSTEM_PROMPT } from "./prompts.js";
import { FitReport, type ExperienceEntry } from "./schemas.js";
import { createExtractRequirementsTool } from "./tools/extractRequirements.js";
import { createSearchExperienceTool } from "./tools/searchExperience.js";

// handleError: false makes a bad FitReport throw, so structuredOutputRetry can
// retry it inside the model node (see that file for why).
const fitReportToolStrategy = () => toolStrategy(FitReport, { handleError: false });

/**
 * Both strategies yield a FitReport. createAgent's types accept one strategy
 * type at a time, so the provider strategy is typed as the tool strategy.
 */
function fitReportFormat(strategy: StructuredOutputStrategy) {
  return strategy === "provider"
    ? (providerStrategy(FitReport) as unknown as ReturnType<typeof fitReportToolStrategy>)
    : fitReportToolStrategy();
}

export type StructuredOutputStrategy = "tool" | "provider";

export interface BuildAgentOptions {
  /** The chat model. Tests pass a fake model here. */
  model: BaseChatModel;
  /** Parsed experience bank entries. */
  experience: ExperienceEntry[];
  /** How the final FitReport is produced: a tool call (default) or provider-native JSON. */
  structuredOutput?: StructuredOutputStrategy;
}

/**
 * Builds the agent without a checkpointer: the LangGraph dev server provides
 * persistence, and the CLI and tests pass their own.
 */
export function buildAgent({ model, experience, structuredOutput = "tool" }: BuildAgentOptions) {
  return createAgent({
    model,
    tools: [createExtractRequirementsTool(model), createSearchExperienceTool(experience)],
    systemPrompt: SYSTEM_PROMPT,
    responseFormat: fitReportFormat(structuredOutput),
    middleware: [
      createExperienceContextMiddleware(experience),
      createCitationGuardMiddleware(experience.map((e) => e.id)),
      createStructuredOutputRetryMiddleware(),
    ],
  });
}
