import "dotenv/config";
import { Client } from "langsmith";
import { parseArgs } from "node:util";

/**
 * Experiment 2: send the runs of two experiments to an annotation queue so you
 * can judge them yourself.
 *   pnpm eval:queue <experimentA> <experimentB>
 * LangSmith's side-by-side pairwise queue view is set up in the UI; see
 * docs/experiments.md. This script creates the queue with the rubric and adds the runs.
 */
export const QUEUE_NAME = "job-copilot-pairwise";

export const RUBRIC = `Compare the drafted answers for the same ad.
- Grounded: every claim is backed by a cited experience entry.
- Specific: names this company's needs, not generic praise.
- Right length: within the word limit, nothing padded.
Prefer the set that wins on grounded first, then specific, then length.`;

const { positionals } = parseArgs({ allowPositionals: true });
if (positionals.length !== 2) {
  console.error("Usage: pnpm eval:queue <experimentA> <experimentB>");
  process.exit(1);
}

const client = new Client();
const existing = [];
for await (const q of client.listAnnotationQueues({ name: QUEUE_NAME })) existing.push(q);
const queue =
  existing[0] ?? (await client.createAnnotationQueue({ name: QUEUE_NAME, description: "Pairwise review", rubricInstructions: RUBRIC }));

for (const experiment of positionals) {
  const project = await client.readProject({ projectName: experiment });
  const runIds: string[] = [];
  for await (const run of client.listRuns({ projectId: project.id, isRoot: true })) runIds.push(run.id);
  await client.addRunsToAnnotationQueue(queue.id, runIds);
  console.log(`Added ${runIds.length} runs from ${experiment} to ${QUEUE_NAME}.`);
}
