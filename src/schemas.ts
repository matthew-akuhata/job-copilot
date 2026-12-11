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

/** A grounded cover letter: body paragraphs must cite experience entries. */
export const CoverLetter = z.object({
  paragraphs: z
    .array(
      z.object({
        kind: z.enum(["opening", "body", "closing"]),
        text: z.string(),
        citedIds: z.array(z.string()).describe("Ids of every entry this paragraph relies on; required for body paragraphs"),
      }),
    )
    .min(2),
});
export type CoverLetter = z.infer<typeof CoverLetter>;

/** The agent's final structured answer for one job ad. */
export const FitReport = z.object({
  company: z.string(),
  role: z.string(),
  fitScore: z.number().int().min(1).max(5).describe("1 = poor fit, 5 = excellent fit"),
  summary: z.string().describe("Two or three sentences on overall fit"),
  matched: z
    .array(
      z.object({
        requirement: z.string(),
        experienceIds: z.array(z.string()).min(1).describe("Ids of the entries that show this"),
      }),
    )
    .describe("Requirements the candidate meets, with the evidence"),
  gaps: z.array(z.string()).describe("Requirements with no supporting experience entry"),
  answers: z
    .array(
      z.object({
        question: z.string(),
        answer: z.string(),
        citedIds: z.array(z.string()).describe("Ids of every experience entry the answer relies on"),
      }),
    )
    .describe("Drafted answers to the ad's screening questions"),
  coverLetter: CoverLetter.optional().describe("Only when the user asks for a cover letter"),
}).meta({ title: "FitReport", description: "Final fit report for one job ad" });
export type FitReport = z.infer<typeof FitReport>;

export const APPLICATION_STATUSES = ["drafted", "applied", "screening", "interview", "offer", "closed"] as const;
export const ApplicationStatus = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = z.infer<typeof ApplicationStatus>;

/** A tracker row as the agent proposes it. */
export const Application = z.object({
  company: z.string().min(1),
  role: z.string().min(1),
  url: z.string().url().optional().describe("Link to the ad, if the user gave one"),
  fitScore: z.number().int().min(1).max(5).optional(),
  status: ApplicationStatus.default("drafted"),
  notes: z.string().optional().describe("One or two lines worth remembering about this application"),
});
export type Application = z.infer<typeof Application>;
