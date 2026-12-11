import { tool } from "langchain";
import { z } from "zod";
import { searchExperience } from "../lib/experienceBank.js";
import type { ExperienceEntry } from "../schemas.js";

export const SEARCH_EXPERIENCE = "search_experience";

export function createSearchExperienceTool(entries: ExperienceEntry[]) {
  return tool(
    ({ keywords, limit }) => {
      const results = searchExperience(entries, keywords, limit);
      return JSON.stringify(
        results.map(({ entry, score, matched }) => ({
          id: entry.id,
          period: entry.period,
          tags: entry.tags,
          score,
          matched,
          text: entry.body,
        })),
      );
    },
    {
      name: SEARCH_EXPERIENCE,
      description:
        "Search the candidate's experience bank. Pass the role's skills, technologies and " +
        "requirement keywords. Returns the best-matching entries with their ids; cite these ids.",
      schema: z.object({
        keywords: z.array(z.string()).min(1).describe("Skills or keywords, e.g. ['TypeScript', 'tech lead']"),
        limit: z.number().int().min(1).max(15).default(5).describe("Maximum entries to return"),
      }),
    },
  );
}
