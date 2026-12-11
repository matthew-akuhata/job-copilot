import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Command } from "@langchain/langgraph";
import { SqliteSaver } from "@langchain/langgraph-checkpoint-sqlite";
import { HumanMessage } from "langchain";
import { formatProposal, formatReport, threadIdFor } from "./cliFormat.js";
import { loadConfig } from "./config.js";
import { buildAgent } from "./graph.js";
import { loadExperienceBank } from "./lib/experienceBank.js";
import { Tracker } from "./lib/tracker.js";
import { createModel } from "./model.js";
import { resolveSystemPrompt } from "./promptSource.js";
import type { FitReport } from "./schemas.js";

const config = loadConfig();
const { entries, source } = loadExperienceBank(config.experiencePath);
const tracker = new Tracker(config.trackerPath);
const prompt = await resolveSystemPrompt();
const agent = buildAgent({
  model: createModel(config),
  experience: entries,
  structuredOutput: config.structuredOutput,
  tracker,
  checkpointer: SqliteSaver.fromConnString("data/checkpoints.db"),
  systemPrompt: prompt.text,
});

const rl = createInterface({ input: stdin, output: stdout });
rl.on("close", () => {
  tracker.close();
  process.exit(0);
});

/** Reads lines until one that is just "." (or EOF). */
async function readBlock(prompt: string): Promise<string> {
  console.log(prompt);
  const lines: string[] = [];
  for (;;) {
    const line = await rl.question("");
    if (line.trim() === ".") break;
    lines.push(line);
  }
  return lines.join("\n").trim();
}

interface PendingAction {
  name: string;
  args: Record<string, unknown>;
}

/** Streams one run, printing tool activity. Returns any interrupt's pending actions. */
async function run(input: unknown, runConfig: { configurable: { thread_id: string } }) {
  let pending: PendingAction[] = [];
  const stream = await agent.stream(input as never, { ...runConfig, streamMode: "updates" });
  for await (const chunk of stream) {
    for (const [node, update] of Object.entries(chunk as Record<string, any>)) {
      if (node === "__interrupt__") {
        pending = update.flatMap((i: any) => i.value?.actionRequests ?? []);
        continue;
      }
      for (const m of update?.messages ?? []) {
        for (const call of m.tool_calls ?? []) {
          if (call.name !== "FitReport") console.log(`  → ${call.name}`);
        }
        if (m.getType?.() === "tool" && m.name !== "FitReport") console.log(`  ← ${m.name} done`);
      }
    }
  }
  return pending;
}

async function main() {
  console.log(`job-copilot CLI · experience bank: ${source} (${entries.length} entries) · prompt: ${prompt.source}`);
  const company = await rl.question("Company: ");
  const role = await rl.question("Role: ");
  const threadId = threadIdFor(company, role);
  const runConfig = { configurable: { thread_id: threadId } };
  console.log(`Thread ${threadId}. Paste the job ad (or a follow-up), then a line with just "." to send. Ctrl+C to quit.`);

  for (;;) {
    const text = await readBlock("\nYou:");
    if (!text) continue;
    let pending = await run({ messages: [new HumanMessage(text)] }, runConfig);

    while (pending.length) {
      const decisions = [];
      for (const action of pending) {
        console.log(`\nApprove ${action.name}?\n${formatProposal(action.args)}`);
        const answer = (await rl.question("[y]es / [e]dit status / [n]o: ")).trim().toLowerCase();
        if (answer.startsWith("y")) {
          decisions.push({ type: "approve" });
        } else if (answer.startsWith("e")) {
          const status = (await rl.question("New status: ")).trim();
          decisions.push({ type: "edit", editedAction: { name: action.name, args: { ...action.args, status } } });
        } else {
          const message = (await rl.question("Reason (optional): ")).trim() || "The user rejected this.";
          decisions.push({ type: "reject", message });
        }
      }
      pending = await run(new Command({ resume: { decisions } }), runConfig);
    }

    const state = (await agent.getState(runConfig)) as unknown as {
      values: { structuredResponse?: FitReport; citationIssues?: string[] };
    };
    const report = state.values.structuredResponse;
    if (report) console.log(formatReport(report, state.values.citationIssues ?? []));
  }
}

main().catch((err) => {
  console.error(err);
  tracker.close();
  process.exit(1);
});
