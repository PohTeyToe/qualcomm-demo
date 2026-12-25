import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apply, format, parse, toLines, type Action } from "../src/lib/dsl.ts";
import { breakCode, neighbours, rng, typo } from "../src/lib/corrupt.ts";
import { reward, total, type Turn } from "../src/lib/reward.ts";
import { testLines } from "../src/lib/testLines.ts";
import { LOOP_TRACES, MODEL_TRACE } from "../src/data/paper.ts";

const tasks = JSON.parse(readFileSync("src/data/mbpp_tasks.json", "utf8"));

test("parse reads the paper's own commands, and format writes them back", () => {
  assert.deepEqual(parse('### REPL 4 >>>    s = s.replace (" ", ":");'), { op: "REPL", line: 4, text: '    s = s.replace (" ", ":")' });
  assert.deepEqual(parse("### REPW 3 >>>ronge >>>range"), { op: "REPW", line: 3, old: "ronge", text: "range" });
  assert.deepEqual(parse("### DELL 3"), { op: "DELL", line: 3 });
  assert.deepEqual(parse("### EXIT;"), { op: "EXIT" });
  assert.equal(parse("REPLACE line 4 please"), null);
  assert.equal(parse("### REPW 3 >>>nothing"), null);
  for (const a of [...LOOP_TRACES.loop, { op: "ADDL", line: 2, text: "  x = 1" } as Action]) assert.deepEqual(parse(format(a)), a);
});

test("apply follows the paper: ADDL inserts at the line, REPW replaces every copy", () => {
  const l = ["", "a b a", "c"];
  assert.deepEqual((apply(l, { op: "ADDL", line: 2, text: "x" }) as any).lines, ["", "x", "a b a", "c"]);
  assert.deepEqual((apply(l, { op: "ADDL", line: 4, text: "x" }) as any).lines, ["", "a b a", "c", "x"]);
  assert.deepEqual((apply(l, { op: "REPW", line: 2, old: "a", text: "z" }) as any).lines, ["", "z b z", "c"]);
  assert.deepEqual((apply(l, { op: "DELL", line: 3 }) as any).lines, ["", "a b a"]);
  assert.equal(apply(l, { op: "REPL", line: 9, text: "x" }).ok, false);
  assert.equal(apply(l, { op: "ADDL", line: 5, text: "x" }).ok, false);
});

test("typo draws uniformly from every distinct one-edit neighbour", () => {
  const n = neighbours("x");
  assert.ok(n.includes("x_") && n.includes("_x") && n.includes("xx"));
  assert.equal(new Set(n).size, n.length);
  const seen = new Set<string>();
  const r = rng(1);
  for (let i = 0; i < 20000; i++) seen.add(typo(r, "x"));
  assert.equal(seen.size, n.length);
});

test("typo is always one edit away", () => {
  const r = rng(7);
  for (let i = 0; i < 500; i++) {
    const w = ["range", "x", "return", "(n", "==", "ab"][i % 6];
    const t = typo(r, w);
    assert.notEqual(t, w);
    assert.ok(dl(w, t) === 1, `${w} -> ${t}`);
  }
});

test("every generated demonstration repairs its broken start exactly", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const task = tasks[seed % tasks.length];
    const donors = tasks.filter((t: any) => t !== task).flatMap((t: any) => t.code.split("\n").filter((x: string) => x.trim()));
    const lines = toLines(task.code);
    const count = 1 + (seed % 5);
    const b = breakCode(lines, donors, count, rng(seed));
    assert.equal(b.kinds.length, count);
    assert.equal(b.demo.length, count + 1);
    assert.deepEqual(b.demo.at(-1), { op: "EXIT" });
    let cur = b.start;
    for (const a of b.demo) {
      const r = apply(cur, a);
      assert.ok(r.ok);
      cur = r.lines;
    }
    assert.deepEqual(cur, lines, `seed ${seed}`);
  }
});

test("reward: as written, a fix-break-fix loop earns 3.0 and a clean fix 1.0", () => {
  const baked = JSON.parse(readFileSync("src/data/baked.json", "utf8"));
  const turns = (key: "clean" | "loop"): Turn[] =>
    LOOP_TRACES[key].map((a, i) => {
      const b = baked[key][i].result, c = baked[key][i + 1].result;
      const f = (x: any) => x.passed.filter(Boolean).length / x.passed.length;
      return { valid: true, exit: a.op === "EXIT", solvedBefore: b.kind === "pass", solvedAfter: c.kind === "pass", fracBefore: f(b), fracAfter: f(c) };
    });
  assert.equal(total(turns("clean"), "OnlyWhenSolved"), 1);
  assert.equal(total(turns("loop"), "OnlyWhenSolved"), 3);
  assert.equal(total(turns("clean"), "UnitTestFraction"), 1);
  assert.equal(total(turns("loop"), "UnitTestFraction"), -1);
  assert.equal(LOOP_TRACES.loop.length, 10);
  // A command with bad syntax costs 0.5 and earns nothing.
  assert.equal(reward({ valid: false, exit: false, solvedBefore: false, solvedAfter: true, fracBefore: 0, fracAfter: 1 }, "OnlyWhenSolved"), -0.5);
  // The model's own trace: fail, then pass, then EXIT.
  assert.deepEqual(baked.model.map((s: any) => s.result.kind), ["fail", "pass", "pass"]);
  assert.equal(MODEL_TRACE.actions.length, 2);
});

test("a player's tests count only if at least one line is an assert", () => {
  for (const none of ["", " \n", "add_tax(100, 0.13) == 113.0", "# assert add_tax(0, 1) == 0", "assert_tax(100)"]) assert.deepEqual(testLines(none), [], none);
  assert.deepEqual(testLines("r = add_tax(100, 0.13)\r\n\n  assert r == 113.0\n"), ["r = add_tax(100, 0.13)", "assert r == 113.0"]);
  for (const one of ["assert(add_tax(0, 1) == 0)", "r = add_tax(0, 1); assert r == 0", "for p in [0, 1]: assert add_tax(p, 0) == p"]) assert.deepEqual(testLines(one), [one]);
});

function dl(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
