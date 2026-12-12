import { loadConfig } from "./config.js";
import { buildAgent } from "./graph.js";
import { createModel } from "./model.js";

// Entry point for the LangGraph dev server (see langgraph.json).
const config = loadConfig();

export const agent = buildAgent({ model: createModel(config) });
