import "dotenv/config";
import { Client } from "langsmith";
import { DATASET_NAME, loadExamples, REAL_DIR } from "./examples.js";

/**
 * Pushes evals/data/*.json (git-ignored) to the LangSmith dataset. Idempotent:
 * examples are matched by metadata.localId; new ones are created, changed ones updated.
 */
const client = new Client();
const examples = loadExamples(REAL_DIR);
if (examples.length === 0) {
  console.error(`No examples in ${REAL_DIR}/. Add <id>.json files (see evals/fixtures/ for the format).`);
  process.exit(1);
}

const dataset = (await client.hasDataset({ datasetName: DATASET_NAME }))
  ? await client.readDataset({ datasetName: DATASET_NAME })
  : await client.createDataset(DATASET_NAME, { description: "Real job ads with labelled must-haves (job-copilot)" });

const existing = new Map<string, { id: string; inputs: unknown; outputs: unknown }>();
for await (const ex of client.listExamples({ datasetId: dataset.id })) {
  const localId = ex.metadata?.localId as string | undefined;
  if (localId) existing.set(localId, { id: ex.id, inputs: ex.inputs, outputs: ex.outputs });
}

let created = 0;
let updated = 0;
for (const ex of examples) {
  const prev = existing.get(ex.id);
  if (!prev) {
    await client.createExamples([
      { dataset_id: dataset.id, inputs: ex.inputs, reference_outputs: ex.referenceOutputs, metadata: { localId: ex.id } },
    ]);
    created++;
  } else if (
    JSON.stringify(prev.inputs) !== JSON.stringify(ex.inputs) ||
    JSON.stringify(prev.outputs) !== JSON.stringify(ex.referenceOutputs)
  ) {
    await client.updateExample({ id: prev.id, inputs: ex.inputs, outputs: ex.referenceOutputs, metadata: { localId: ex.id } });
    updated++;
  }
}
console.log(`${DATASET_NAME}: ${created} created, ${updated} updated, ${examples.length - created - updated} unchanged.`);
