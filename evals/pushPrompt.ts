import "dotenv/config";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { push } from "langchain/hub/node";
import { parseArgs } from "node:util";
import { PROMPT_REPO } from "../src/promptSource.js";
import { SYSTEM_PROMPT } from "../src/prompts.js";

/**
 * Experiment 5: version the system prompt in the LangSmith prompt hub.
 *   pnpm prompt:push --tag dev
 * Then run with PROMPT_SOURCE=hub PROMPT_REF=job-copilot-system:dev.
 * Promote to prod by tagging that commit "prod" in the LangSmith UI.
 */
const { values } = parseArgs({ options: { tag: { type: "string", default: "dev" } } });

const prompt = ChatPromptTemplate.fromMessages([["system", SYSTEM_PROMPT.replaceAll("{", "{{").replaceAll("}", "}}")]]);
const url = await push(PROMPT_REPO, prompt, { tags: [values.tag!], description: "job-copilot system prompt" });
console.log(`Pushed ${PROMPT_REPO} with tag "${values.tag}": ${url}`);
