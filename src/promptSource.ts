import type { ChatPromptTemplate } from "@langchain/core/prompts";
import { pull } from "langchain/hub/node";
import { SYSTEM_PROMPT } from "./prompts.js";

export const PROMPT_REPO = "job-copilot-system";

export interface ResolvedPrompt {
  text: string;
  /** "local" or the hub reference it came from, e.g. "job-copilot-system:dev". */
  source: string;
}

/**
 * Resolves the system prompt. PROMPT_SOURCE=hub pulls PROMPT_REF from the
 * LangSmith prompt hub (a tag such as :dev or :prod picks the environment);
 * anything else uses the prompt in src/prompts.ts. A failed pull falls back to
 * the local prompt with a warning, so a hub outage never stops the agent.
 */
export async function resolveSystemPrompt(env: NodeJS.ProcessEnv = process.env): Promise<ResolvedPrompt> {
  if (env.PROMPT_SOURCE !== "hub") return { text: SYSTEM_PROMPT, source: "local" };
  const ref = env.PROMPT_REF || `${PROMPT_REPO}:dev`;
  try {
    const prompt = await pull<ChatPromptTemplate>(ref);
    const [system] = await prompt.formatMessages({});
    if (!system?.text) throw new Error("prompt has no system message");
    return { text: system.text, source: ref };
  } catch (err) {
    console.warn(`[prompt] couldn't pull ${ref} (${(err as Error).message}); using the local prompt.`);
    return { text: SYSTEM_PROMPT, source: "local" };
  }
}
