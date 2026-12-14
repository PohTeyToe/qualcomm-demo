// The paper's recipe for training data (Section 4.1.1, Table 2 and Appendix B.1 of
// arXiv 2507.05065): break a correct snippet with up to five random corruptions, then
// write the fix as the same corruptions undone in reverse order, one command each.
//
// Choices the paper leaves open, made here: line 1 (the empty line) is never touched;
// typos use lowercase letters, digits and "_"; a start that still passes every test is
// thrown away and drawn again (in the game only, see Playground). Donor lines for "add"
// and "replace" must come from other functions; the caller passes only those.
import { type Action, apply } from "./dsl.ts";

export type Rng = () => number;

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T,>(r: Rng, xs: T[]) => xs[Math.floor(r() * xs.length)];

export const KINDS = ["delete a line", "add a line", "replace a line", "typo in a word", "change one character"] as const;
export type Kind = (typeof KINDS)[number];

const ALPHA = "abcdefghijklmnopqrstuvwxyz0123456789_";
const PRINTABLE = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_()[]{}:;.,=+-*/<>!'\" ";

// Every distinct string at Damerau-Levenshtein distance 1 from w (deletions, insertions,
// substitutions, adjacent swaps), using ALPHA for new characters.
export function neighbours(w: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i <= w.length; i++) {
    for (const c of ALPHA) out.add(w.slice(0, i) + c + w.slice(i));
    if (i < w.length) {
      out.add(w.slice(0, i) + w.slice(i + 1));
      for (const c of ALPHA) out.add(w.slice(0, i) + c + w.slice(i + 1));
    }
    if (i < w.length - 1) out.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2));
  }
  out.delete(w);
  out.delete("");
  return [...out];
}

// Appendix B.1: the typo is "selected uniformly at random from the set of strings that
// have Levenshtein-Damerau distance of 1 to the selected word".
export function typo(r: Rng, w: string): string {
  return pick(r, neighbours(w));
}

type Step = { kind: Kind; lines: string[]; undo: Action };

// Tries one corruption of the given kind. Returns null when the kind doesn't fit.
function corruptOnce(r: Rng, lines: string[], kind: Kind, donors: string[]): Step | null {
  const n = lines.length;
  const editable = Array.from({ length: n - 1 }, (_, i) => i + 2).filter((l) => lines[l - 1].trim() !== "");
  if (kind === "delete a line") {
    if (editable.length < 2) return null;
    const l = pick(r, editable);
    const out = lines.slice();
    const [orig] = out.splice(l - 1, 1);
    return { kind, lines: out, undo: { op: "ADDL", line: l, text: orig } };
  }
  if (kind === "add a line") {
    const l = int(r, 2, n + 1);
    const out = lines.slice();
    out.splice(l - 1, 0, pick(r, donors));
    return { kind, lines: out, undo: { op: "DELL", line: l } };
  }
  if (kind === "replace a line") {
    if (!editable.length) return null;
    const l = pick(r, editable);
    const d = donors.filter((x) => x !== lines[l - 1]);
    const out = lines.slice();
    out[l - 1] = pick(r, d);
    return { kind, lines: out, undo: { op: "REPL", line: l, text: lines[l - 1] } };
  }
  if (kind === "typo in a word") {
    for (let tries = 0; tries < 20; tries++) {
      if (!editable.length) return null;
      const l = pick(r, editable);
      const line = lines[l - 1];
      const words = [...line.matchAll(/\S+/g)];
      const m = pick(r, words);
      const t = typo(r, m[0]);
      const bad = line.slice(0, m.index) + t + line.slice(m.index! + m[0].length);
      const undo: Action = { op: "REPW", line: l, old: t, text: m[0] };
      const out = lines.slice();
      out[l - 1] = bad;
      // REPW replaces every copy in the line, so it doesn't always undo a typo exactly.
      // The paper skips those cases; so does this.
      const back = apply(out, undo);
      if (back.ok && back.lines[l - 1] === line) return { kind, lines: out, undo };
    }
    return null;
  }
  // change one character
  if (!editable.length) return null;
  const l = pick(r, editable);
  const line = lines[l - 1];
  const i = int(r, 0, line.length - 1);
  let c = pick(r, [...PRINTABLE]);
  while (c === line[i]) c = pick(r, [...PRINTABLE]);
  const out = lines.slice();
  out[l - 1] = line.slice(0, i) + c + line.slice(i + 1);
  return { kind, lines: out, undo: { op: "REPL", line: l, text: line } };
}

export type Broken = { start: string[]; kinds: Kind[]; demo: Action[] };

// Breaks `lines` with `count` corruptions (kinds drawn uniformly, with replacement) and
// returns the broken start plus the demonstration that repairs it.
export function breakCode(lines: string[], donors: string[], count: number, r: Rng): Broken {
  let cur = lines;
  const steps: Step[] = [];
  while (steps.length < count) {
    const s = corruptOnce(r, cur, pick(r, [...KINDS]), donors);
    if (!s) continue;
    steps.push(s);
    cur = s.lines;
  }
  const demo: Action[] = steps.map((s) => s.undo).reverse();
  demo.push({ op: "EXIT" });
  return { start: cur, kinds: steps.map((s) => s.kind), demo };
}
