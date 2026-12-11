import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "langsmith";
import { DATASET_NAME, EvalExample, REAL_DIR } from "./examples.js";

/** Rebuilds evals/data/ from the LangSmith dataset (LangSmith is the shared copy). */
const client = new Client();
mkdirSync(REAL_DIR, { recursive: true });
let n = 0;
for await (const ex of client.listExamples({ datasetName: DATASET_NAME })) {
  const id = (ex.metadata?.localId as string | undefined) ?? `example-${ex.id.slice(0, 8)}`;
  const parsed = EvalExample.parse({ id, inputs: ex.inputs, referenceOutputs: ex.outputs });
  writeFileSync(join(REAL_DIR, `${id}.json`), JSON.stringify(parsed, null, 2) + "\n");
  n++;
}
console.log(`Wrote ${n} examples to ${REAL_DIR}/.`);
