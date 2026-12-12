import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const DATASET_NAME = "job-copilot-ads";
export const REAL_DIR = "evals/data"; // git-ignored: real ads and labels
export const FIXTURE_DIR = "evals/fixtures"; // committed: made-up examples

/** One eval example, stored as evals/data/<id>.json. */
export const EvalExample = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  inputs: z.object({
    adText: z.string().min(1),
    followUp: z.string().optional().describe('A second user turn, e.g. "Write a cover letter for this role."'),
  }),
  referenceOutputs: z.object({
    mustHaves: z.array(z.string()).min(1).describe("Hand-labelled essential requirements"),
    goodAnswerNotes: z.array(z.string()).default([]).describe("What a good answer should mention"),
  }),
});
export type EvalExample = z.infer<typeof EvalExample>;

export function loadExamples(dir: string): EvalExample[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const parsed = EvalExample.safeParse(JSON.parse(readFileSync(join(dir, f), "utf8")));
      if (!parsed.success) throw new Error(`${dir}/${f}: ${parsed.error.issues[0]?.message}`);
      return parsed.data;
    });
}
