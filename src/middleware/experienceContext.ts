import { createMiddleware, SystemMessage, ToolMessage } from "langchain";
import type { BaseMessage } from "langchain";
import { z } from "zod";
import { searchExperience } from "../lib/experienceBank.js";
import { JobRequirements, type ExperienceEntry } from "../schemas.js";
import { EXTRACT_REQUIREMENTS } from "../tools/extractRequirements.js";

/** Finds the requirements returned by the latest extract_requirements call, if any. */
export function latestRequirements(messages: BaseMessage[]): JobRequirements | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (ToolMessage.isInstance(m) && m.name === EXTRACT_REQUIREMENTS) {
      const parsed = JobRequirements.safeParse(safeJson(m.text));
      return parsed.success ? parsed.data : undefined;
    }
  }
  return undefined;
}

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export function formatEntries(entries: ExperienceEntry[]): string {
  return entries
    .map((e) => `[${e.id}] (${e.period ?? "undated"}; ${e.tags.join(", ")})\n${e.body}`)
    .join("\n\n");
}

/**
 * Injects the experience entries that match the current job's requirements
 * into the system message before every model call.
 *
 * beforeModel copies the latest extracted requirements into state
 * (`jobRequirements`), so they survive summarisation trimming the original
 * tool message. wrapModelCall then adds the matching entries to the prompt.
 */
export function createExperienceContextMiddleware(entries: ExperienceEntry[], limit = 8) {
  return createMiddleware({
    name: "experienceContext",
    stateSchema: z.object({ jobRequirements: JobRequirements.optional() }),
    beforeModel: (state) => {
      const latest = latestRequirements(state.messages);
      if (latest && JSON.stringify(latest) !== JSON.stringify(state.jobRequirements)) {
        return { jobRequirements: latest };
      }
      return undefined;
    },
    wrapModelCall: (request, handler) => {
      const requirements = request.state.jobRequirements ?? latestRequirements(request.messages);
      if (!requirements) return handler(request);

      const keywords = [...requirements.mustHaves, ...requirements.stack, ...requirements.niceToHaves];
      const matches = searchExperience(entries, keywords, limit).map((s) => s.entry);
      const context = matches.length
        ? `Experience entries matching this role (cite by id):\n\n${formatEntries(matches)}`
        : "No experience entries match this role's requirements. Treat them as gaps.";

      return handler({
        ...request,
        systemMessage: request.systemMessage.concat(new SystemMessage(`\n\n${context}`)),
      });
    },
  });
}
