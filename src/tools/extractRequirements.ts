import { tool } from "langchain";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { z } from "zod";
import { JobRequirements } from "../schemas.js";

export const EXTRACT_REQUIREMENTS = "extract_requirements";

const EXTRACTION_PROMPT = `Extract the hiring requirements from this job ad.
Copy screening questions verbatim. Only list requirements the ad actually states.`;

/**
 * A tool that calls the model again with structured output. Extraction runs
 * mid-loop, which is why it's a tool and not the agent's responseFormat.
 */
export function createExtractRequirementsTool(model: BaseChatModel) {
  const extractor = model.withStructuredOutput(JobRequirements, { name: "JobRequirements" });
  return tool(
    async ({ adText }) => {
      const requirements = await extractor.invoke([
        { role: "system", content: EXTRACTION_PROMPT },
        { role: "user", content: adText },
      ]);
      return JSON.stringify(JobRequirements.parse(requirements));
    },
    {
      name: EXTRACT_REQUIREMENTS,
      description:
        "Extract structured requirements (company, title, stack, must-haves, nice-to-haves, " +
        "screening questions) from the full text of a job ad. Call this first for any new ad.",
      schema: z.object({
        adText: z.string().min(1).describe("The full job ad text, exactly as pasted"),
      }),
    },
  );
}
