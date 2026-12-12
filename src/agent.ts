import { loadConfig } from "./config.js";
import { buildAgent } from "./graph.js";
import { loadExperienceBank } from "./lib/experienceBank.js";
import { Tracker } from "./lib/tracker.js";
import { createModel } from "./model.js";

// Entry point for the LangGraph dev server (see langgraph.json).
const config = loadConfig();

const { entries } = loadExperienceBank(config.experiencePath);

export const agent = buildAgent({
  model: createModel(config),
  experience: entries,
  structuredOutput: config.structuredOutput,
  tracker: new Tracker(config.trackerPath),
});
