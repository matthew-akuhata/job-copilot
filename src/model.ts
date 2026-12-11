import { ChatAnthropic } from "@langchain/anthropic";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import type { Config } from "./config.js";

/**
 * Builds the chat model named by MODEL ("anthropic:<model id>" or a bare id).
 * The key is passed explicitly so APP_ANTHROPIC_API_KEY works too.
 */
export function createModel(config: Config): BaseChatModel {
  const [provider, ...rest] = config.model.includes(":")
    ? config.model.split(":")
    : ["anthropic", config.model];
  const modelId = rest.join(":");
  if (provider !== "anthropic") {
    throw new Error(
      `Unsupported provider "${provider}". Only anthropic is wired up; see the plan's model section.`,
    );
  }
  if (!config.anthropicApiKey) {
    throw new Error("Set APP_ANTHROPIC_API_KEY or ANTHROPIC_API_KEY in .env.");
  }
  return new ChatAnthropic({ model: modelId, apiKey: config.anthropicApiKey });
}
