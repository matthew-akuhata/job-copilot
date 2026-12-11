import { readFileSync } from "node:fs";
import { parseExperienceBank, EXAMPLE_BANK_PATH } from "../src/lib/experienceBank.js";
import type { JobRequirements } from "../src/schemas.js";

export const exampleEntries = () => parseExperienceBank(readFileSync(EXAMPLE_BANK_PATH, "utf8"));

export const sampleRequirements: JobRequirements = {
  company: "Acme Pty Ltd",
  title: "Senior Backend Engineer",
  seniority: "senior",
  stack: ["TypeScript", "Node", "Postgres"],
  mustHaves: ["TypeScript", "API design"],
  niceToHaves: ["LLM agents"],
  location: "Melbourne, hybrid",
  screeningQuestions: ["Describe a system you led end to end."],
};

export const SAMPLE_AD = `Acme Pty Ltd is hiring a Senior Backend Engineer (Melbourne, hybrid).
Must have: TypeScript, API design. Nice to have: LLM agents.
Screening question: Describe a system you led end to end.`;

import type { FitReport } from "../src/schemas.js";

export const goodReport: FitReport = {
  company: "Acme Pty Ltd",
  role: "Senior Backend Engineer",
  fitScore: 4,
  summary: "Strong backend and leadership match; light on LLM agents in production.",
  matched: [{ requirement: "TypeScript", experienceIds: ["payments-api"] }],
  gaps: [],
  answers: [
    {
      question: "Describe a system you led end to end.",
      answer: "I led the payments API rebuild, cutting p95 latency from 800 ms to 120 ms.",
      citedIds: ["payments-api"],
    },
  ],
};

export const badReport: FitReport = {
  ...goodReport,
  answers: [{ ...goodReport.answers[0]!, citedIds: ["made-up-id"] }],
};
