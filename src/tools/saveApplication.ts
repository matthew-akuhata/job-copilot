import { tool } from "langchain";
import type { Tracker } from "../lib/tracker.js";
import { Application } from "../schemas.js";

export const SAVE_APPLICATION = "save_application";

/** Writes to the tracker. Gated by humanInTheLoopMiddleware, so it only runs after approval. */
export function createSaveApplicationTool(tracker: Tracker) {
  return tool(
    (app, config) => {
      const threadId = config?.configurable?.thread_id as string | undefined;
      const row = tracker.upsert(app, threadId);
      return JSON.stringify({ saved: true, id: row.id, status: row.status });
    },
    {
      name: SAVE_APPLICATION,
      description:
        "Save or update this application in the tracker (one row per company and role). " +
        "The user must approve it before it's written.",
      schema: Application,
    },
  );
}
