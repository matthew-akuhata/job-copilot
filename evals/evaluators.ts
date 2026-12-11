import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { ANSWER_WORD_LIMIT, COVER_LETTER_WORD_LIMIT } from "../src/prompts.js";
import type { FitReport, JobRequirements } from "../src/schemas.js";

/** What the eval target returns for one ad. */
export interface TargetOutputs {
  requirements?: JobRequirements;
  report?: FitReport;
  citationIssues: string[];
  /** Text of every entry the report cites, keyed by id, for the grounding judge. */
  citedEntries: Record<string, string>;
}

export interface EvalResult {
  key: string;
  score: number;
  comment?: string;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/node\.js/g, "node")
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1);

/**
 * Case-insensitive fuzzy match: one phrase contains the other, or at least
 * half of the labelled phrase's words appear in the extracted phrase.
 */
export function fuzzyMatch(label: string, candidate: string): boolean {
  const a = label.toLowerCase().trim();
  const b = candidate.toLowerCase().trim();
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const lw = words(a);
  const cw = new Set(words(b));
  return lw.length > 0 && lw.filter((w) => cw.has(w)).length / lw.length >= 0.5;
}

export const RECALL_PASS = 0.8;

/** Share of labelled must-haves found anywhere in the extracted requirements. */
export function requirementsRecall(outputs: TargetOutputs, reference: { mustHaves: string[] }): EvalResult {
  const r = outputs.requirements;
  const extracted = r ? [...r.mustHaves, ...r.stack, ...r.niceToHaves] : [];
  const missed = reference.mustHaves.filter((label) => !extracted.some((c) => fuzzyMatch(label, c)));
  const score = (reference.mustHaves.length - missed.length) / reference.mustHaves.length;
  return {
    key: "requirements_recall",
    score,
    comment: `${score >= RECALL_PASS ? "PASS" : "FAIL"}${missed.length ? `; missed: ${missed.join(", ")}` : ""}`,
  };
}

/** 1 when every drafted answer is within the prompt's word limit. */
export function answerLength(outputs: TargetOutputs, limit = ANSWER_WORD_LIMIT): EvalResult {
  const answers = outputs.report?.answers ?? [];
  const over = answers
    .map((a, i) => ({ i: i + 1, n: a.answer.split(/\s+/).filter(Boolean).length }))
    .filter((a) => a.n > limit);
  return {
    key: "answer_length",
    score: over.length === 0 ? 1 : 0,
    comment: over.length ? over.map((a) => `answer ${a.i}: ${a.n} words`).join("; ") : `all ≤ ${limit} words`,
  };
}

/** 1 when the cover letter (if any) is within its word limit. */
export function letterLength(outputs: TargetOutputs, limit = COVER_LETTER_WORD_LIMIT): EvalResult {
  const letter = outputs.report?.coverLetter;
  if (!letter) return { key: "letter_length", score: 1, comment: "no cover letter" };
  const n = letter.paragraphs.map((p) => p.text).join(" ").split(/\s+/).filter(Boolean).length;
  return { key: "letter_length", score: n <= limit ? 1 : 0, comment: `${n} words (limit ${limit})` };
}

export const GroundingVerdict = z.object({
  ungroundedClaims: z.array(z.string()).describe("Claims not supported by the cited entries, quoted"),
  grounded: z.boolean().describe("True only if every claim is supported by a cited entry"),
});

export const GROUNDING_PROMPT = `You check job application answers for invented claims.
For each answer you get the text of the experience entries it cites.
A claim is grounded only if a cited entry states it or directly implies it.
Numbers, employers, technologies and outcomes must appear in the cited entries.
General statements of motivation or style don't need support.
List every ungrounded claim, quoted. grounded is true only if the list is empty.`;

/**
 * Hand-scored judge corrections from aligning the judge (experiment 3).
 * They quote real answers, so they live in the git-ignored evals/data/.
 */
export const JudgeExample = z.object({
  input: z.string().describe("The answer and cited entries, as the judge saw them"),
  verdict: GroundingVerdict,
  note: z.string().optional().describe("Why the human score differs from the judge's"),
});
export type JudgeExample = z.infer<typeof JudgeExample>;

export const JUDGE_EXAMPLES_PATH = "evals/data/judge-examples.json";

export function loadJudgeExamples(path = JUDGE_EXAMPLES_PATH): JudgeExample[] {
  if (!existsSync(path)) return [];
  return z.array(JudgeExample).parse(JSON.parse(readFileSync(path, "utf8")));
}

export function judgeSystemPrompt(examples: JudgeExample[]): string {
  if (examples.length === 0) return GROUNDING_PROMPT;
  const shots = examples
    .map((e, i) => `Example ${i + 1}:
${e.input}
Correct verdict: ${JSON.stringify(e.verdict)}${e.note ? `
Why: ${e.note}` : ""}`)
    .join("\n\n");
  return `${GROUNDING_PROMPT}\n\nCalibrated examples from the candidate's own scoring:\n\n${shots}`;
}

/** LLM-as-judge: every claim in the drafted answers maps to a cited entry. */
export async function grounding(
  outputs: TargetOutputs,
  judge: BaseChatModel,
  examples: JudgeExample[] = [],
): Promise<EvalResult> {
  // Cover-letter body paragraphs are checked exactly like screening answers.
  const answers = [
    ...(outputs.report?.answers ?? []),
    ...(outputs.report?.coverLetter?.paragraphs ?? [])
      .filter((p) => p.kind === "body")
      .map((p, i) => ({ question: `cover letter body paragraph ${i + 1}`, answer: p.text, citedIds: p.citedIds })),
  ];
  if (answers.length === 0) return { key: "grounding", score: 1, comment: "no answers to check" };

  const body = answers
    .map((a, i) => {
      const cited = a.citedIds.map((id) => `[${id}] ${outputs.citedEntries[id] ?? "(unknown id)"}`).join("\n");
      return `Answer ${i + 1} to "${a.question}":\n${a.answer}\n\nCited entries:\n${cited || "(none)"}`;
    })
    .join("\n\n---\n\n");

  const verdict = await judge
    .withStructuredOutput(GroundingVerdict, { name: "GroundingVerdict" })
    .invoke([
      { role: "system", content: judgeSystemPrompt(examples) },
      { role: "user", content: body },
    ]);
  const v = GroundingVerdict.parse(verdict);
  return {
    key: "grounding",
    score: v.grounded && v.ungroundedClaims.length === 0 ? 1 : 0,
    comment: v.ungroundedClaims.length ? v.ungroundedClaims.join(" | ") : "all claims grounded",
  };
}

/** Summary evaluator: mean fit score across the dataset. */
export function avgFitScore(all: TargetOutputs[]): EvalResult {
  const scores = all.map((o) => o.report?.fitScore).filter((s): s is number => typeof s === "number");
  const mean = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  return { key: "avg_fit_score", score: Math.round(mean * 100) / 100, comment: `${scores.length} reports` };
}

/**
 * Summary evaluator: share of runs whose answers stayed unverified after the
 * citationGuard retry. A deterministic stand-in for "share with ungrounded
 * claims"; the per-run grounding judge covers claims that cite real ids.
 */
export function unverifiedShare(all: TargetOutputs[]): EvalResult {
  const bad = all.filter((o) => o.citationIssues.length > 0).length;
  return { key: "unverified_share", score: all.length ? bad / all.length : 0, comment: `${bad}/${all.length} runs` };
}
