import { z } from "zod";

/**
 * Runtime configuration, read from environment variables.
 *
 * The model key is read from APP_ANTHROPIC_API_KEY first, then ANTHROPIC_API_KEY.
 * Claude's cloud environment reserves ANTHROPIC_API_KEY, so the key is stored
 * there as APP_ANTHROPIC_API_KEY. Locally either name works.
 */
const ConfigSchema = z.object({
  model: z.string().min(1),
  anthropicApiKey: z.string().min(1).optional(),
  experiencePath: z.string().min(1),
  trackerPath: z.string().min(1),
  structuredOutput: z.enum(["tool", "provider"]),
  langsmithTracing: z.boolean(),
  langsmithProject: z.string().optional(),
});

export type Config = z.infer<typeof ConfigSchema>;

export const DEFAULT_MODEL = "anthropic:claude-haiku-5-5";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = ConfigSchema.safeParse({
    model: env.MODEL || DEFAULT_MODEL,
    anthropicApiKey: env.APP_ANTHROPIC_API_KEY || env.ANTHROPIC_API_KEY || undefined,
    experiencePath: env.EXPERIENCE_PATH || "data/experience.md",
    trackerPath: env.TRACKER_PATH || "data/tracker.db",
    structuredOutput: env.STRUCTURED_OUTPUT || "tool",
    langsmithTracing: env.LANGSMITH_TRACING === "true",
    langsmithProject: env.LANGSMITH_PROJECT || undefined,
  });
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
