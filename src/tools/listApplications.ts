import { tool } from "langchain";
import { z } from "zod";
import type { Tracker } from "../lib/tracker.js";
import { ApplicationStatus } from "../schemas.js";

export const LIST_APPLICATIONS = "list_applications";

export function createListApplicationsTool(tracker: Tracker) {
  return tool(({ status }) => JSON.stringify(tracker.list(status)), {
    name: LIST_APPLICATIONS,
    description: "List tracked applications, newest first, optionally filtered by status.",
    schema: z.object({ status: ApplicationStatus.optional() }),
  });
}
