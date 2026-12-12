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
