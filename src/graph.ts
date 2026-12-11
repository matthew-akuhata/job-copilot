import {
  createAgent,
  humanInTheLoopMiddleware,
  modelCallLimitMiddleware,
  providerStrategy,
  summarizationMiddleware,
  toolStrategy,
} from "langchain";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { createCitationGuardMiddleware } from "./middleware/citationGuard.js";
import { createExperienceContextMiddleware } from "./middleware/experienceContext.js";
import { createStructuredOutputRetryMiddleware } from "./middleware/structuredOutputRetry.js";
import type { Tracker } from "./lib/tracker.js";
import { SYSTEM_PROMPT } from "./prompts.js";
import { FitReport, type ExperienceEntry } from "./schemas.js";
import { createExtractRequirementsTool } from "./tools/extractRequirements.js";
import { createListApplicationsTool } from "./tools/listApplications.js";
import { createSaveApplicationTool, SAVE_APPLICATION } from "./tools/saveApplication.js";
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

export const MODEL_CALL_LIMIT = 12;

export type StructuredOutputStrategy = "tool" | "provider";

export interface BuildAgentOptions {
  /** The chat model. Tests pass a fake model here. */
  model: BaseChatModel;
  /** Parsed experience bank entries. */
  experience: ExperienceEntry[];
  /** How the final FitReport is produced: a tool call (default) or provider-native JSON. */
  structuredOutput?: StructuredOutputStrategy;
  /** The application tracker that save_application writes to. */
  tracker: Tracker;
  /** Defaults to the local prompt; see resolveSystemPrompt for the hub. */
  systemPrompt?: string;
  /** Only for the CLI and tests; the dev server brings its own persistence. */
  checkpointer?: BaseCheckpointSaver;
}

/**
 * Builds the agent without a checkpointer: the LangGraph dev server provides
 * persistence, and the CLI and tests pass their own.
 */
export function buildAgent({
  model,
  experience,
  structuredOutput = "tool",
  tracker,
  checkpointer,
  systemPrompt = SYSTEM_PROMPT,
}: BuildAgentOptions) {
  return createAgent({
    model,
    tools: [
      createExtractRequirementsTool(model),
      createSearchExperienceTool(experience),
      createSaveApplicationTool(tracker),
      createListApplicationsTool(tracker),
    ],
    systemPrompt,
    responseFormat: fitReportFormat(structuredOutput),
    // Order matters: before-hooks run first to last, after-hooks last to first.
    middleware: [
      // Captures requirements and injects matching entries before each call.
      createExperienceContextMiddleware(experience),
      // Keeps long drafting threads cheap. Runs after experienceContext has
      // copied the requirements into state, so trimming can't lose them.
      summarizationMiddleware({ model, trigger: { tokens: 6000 }, keep: { messages: 12 } }),
      // Pauses for approval before save_application writes to the tracker.
      humanInTheLoopMiddleware({
        interruptOn: {
          [SAVE_APPLICATION]: {
            allowedDecisions: ["approve", "edit", "reject"],
            description: "Review the tracker row before it's saved",
          },
        },
      }),
      // Stops a looping run after 12 model calls.
      modelCallLimitMiddleware({ runLimit: MODEL_CALL_LIMIT, exitBehavior: "end" }),
      // Checks the final report's citations; may send the model back once.
      createCitationGuardMiddleware(experience.map((e) => e.id)),
      createStructuredOutputRetryMiddleware(),
    ],
    checkpointer,
  });
}
