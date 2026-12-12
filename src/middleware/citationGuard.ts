import { createMiddleware, HumanMessage } from "langchain";
import { z } from "zod";
import type { FitReport } from "../schemas.js";

/** Returns a list of problems; empty means every answer is properly cited. */
export function checkCitations(
  report: Pick<FitReport, "answers" | "matched" | "coverLetter">,
  validIds: Set<string>,
): string[] {
  const issues: string[] = [];
  report.answers.forEach((a, i) => {
    const label = `Answer ${i + 1} ("${a.question.slice(0, 60)}")`;
    if (a.citedIds.length === 0) issues.push(`${label} cites no experience ids.`);
    for (const id of a.citedIds) {
      if (!validIds.has(id)) issues.push(`${label} cites unknown id "${id}".`);
    }
  });
  report.matched.forEach((m) => {
    for (const id of m.experienceIds) {
      if (!validIds.has(id)) issues.push(`Matched requirement "${m.requirement}" cites unknown id "${id}".`);
    }
  });
  report.coverLetter?.paragraphs.forEach((p, i) => {
    const label = `Cover letter paragraph ${i + 1} (${p.kind})`;
    if (p.kind === "body" && p.citedIds.length === 0) issues.push(`${label} cites no experience ids.`);
    for (const id of p.citedIds) {
      if (!validIds.has(id)) issues.push(`${label} cites unknown id "${id}".`);
    }
  });
  return issues;
}

/**
 * Runtime grounding guard. After the model produces the FitReport, checks that
 * every answer and cover-letter body paragraph cites at least one id and that every cited id exists. On the
 * first failure it sends the model back with the problems; if the retry still
 * fails, it records the problems in `citationIssues` so the answers are shown
 * as unverified instead of looping.
 */
export function createCitationGuardMiddleware(validIds: Iterable<string>, maxRetries = 1) {
  const ids = new Set(validIds);
  return createMiddleware({
    name: "citationGuard",
    stateSchema: z.object({
      citationRetries: z.number().default(0),
      citationIssues: z.array(z.string()).default([]),
    }),
    afterModel: {
      canJumpTo: ["model"],
      hook: (state) => {
        const report = state.structuredResponse as FitReport | undefined;
        if (!report) return undefined;

        const issues = checkCitations(report, ids);
        if (issues.length === 0) return { citationIssues: [] };

        if (state.citationRetries < maxRetries) {
          return {
            citationRetries: state.citationRetries + 1,
            messages: [
              new HumanMessage(
                `Citation check failed:\n- ${issues.join("\n- ")}\n` +
                  `Valid ids: ${[...ids].join(", ")}.\n` +
                  "Return the FitReport again. Cite only valid ids, and drop any claim you can't support.",
              ),
            ],
            jumpTo: "model",
          };
        }
        return { citationIssues: issues };
      },
    },
  });
}
