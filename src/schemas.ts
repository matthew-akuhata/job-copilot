import { z } from "zod";

/** What extract_requirements pulls out of a pasted job ad. */
export const JobRequirements = z.object({
  company: z.string().describe("Hiring company, or 'Unknown' if the ad doesn't say"),
  title: z.string().describe("Role title as written in the ad"),
  seniority: z
    .enum(["junior", "mid", "senior", "lead", "principal", "unknown"])
    .describe("Seniority level implied by the ad"),
  stack: z.array(z.string()).describe("Languages, frameworks, tools and platforms named in the ad"),
  mustHaves: z.array(z.string()).describe("Requirements the ad marks as essential"),
  niceToHaves: z.array(z.string()).describe("Requirements the ad marks as desirable or a bonus"),
  location: z.string().describe("Location and work arrangement, e.g. 'Melbourne, hybrid'"),
  screeningQuestions: z
    .array(z.string())
    .describe("Questions the applicant must answer, copied verbatim; empty if none"),
});
export type JobRequirements = z.infer<typeof JobRequirements>;

/** One `###` section of the experience bank. */
export const ExperienceEntry = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "ids are lowercase kebab-case"),
  period: z.union([z.string(), z.number()]).transform(String).optional(),
  tags: z.array(z.string()).default([]),
  body: z.string(),
});
export type ExperienceEntry = z.infer<typeof ExperienceEntry>;
