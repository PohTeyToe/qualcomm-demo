// Runs the fixed traces on this page through the real verifier (CPython) and writes
// src/data/baked.json, so the hero and the loop section show real test results before
// Pyodide has loaded in the browser. Run: node scripts/bake.ts
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { apply, toCode, type Action } from "../src/lib/dsl.ts";
import { MODEL_TRACE, LOOP_TRACES } from "../src/data/paper.ts";

function states(start: string[], actions: Action[]) {
  const out = [start];
  let cur = start;
  for (const a of actions) {
    const r = apply(cur, a);
    if (!r.ok) throw new Error(r.error);
    cur = r.lines;
    out.push(cur);
  }
  return out;
}

const traces = {
  model: states(MODEL_TRACE.start, MODEL_TRACE.actions),
  clean: states(MODEL_TRACE.start, LOOP_TRACES.clean),
  loop: states(MODEL_TRACE.start, LOOP_TRACES.loop),
};
const jobs = Object.values(traces).flat().map((l) => ({ code: toCode(l), tests: MODEL_TRACE.tests }));
const py = process.platform === "win32" ? "python" : "python3";
const res = JSON.parse(execFileSync(py, ["-I", "scripts/verify_batch.py"], { input: JSON.stringify(jobs) }).toString());
let i = 0;
const baked: Record<string, unknown> = { python: res.python };
for (const [k, ls] of Object.entries(traces)) baked[k] = ls.map((lines) => ({ lines, result: res.results[i++] }));
writeFileSync("src/data/baked.json", JSON.stringify(baked, null, 1) + "\n");
console.log("baked", i, "states with CPython", res.python);
