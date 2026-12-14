// Per-turn reward as arXiv 2507.05065v1 describes it (Section 4.2 and Appendix C.3).
//   OnlyWhenSolved:   1.0 if the task is solved this turn and was not solved last turn.
//   UnitTestFraction: the change in the share of unit tests passing since last turn.
//   Format penalty:   -0.5 for a command that isn't valid DSL syntax.
//   EXIT penalty:     -0.5 for not answering EXIT once the code is repaired.
// The paper's training code is not public, so this follows the text only.

export type RewardKind = "OnlyWhenSolved" | "UnitTestFraction";

export type Turn = {
  valid: boolean; // the command parsed and applied
  exit: boolean;
  solvedBefore: boolean;
  solvedAfter: boolean;
  fracBefore: number;
  fracAfter: number;
};

export function taskReward(t: Turn, kind: RewardKind): number {
  if (!t.valid || t.exit) return 0;
  if (kind === "OnlyWhenSolved") return t.solvedAfter && !t.solvedBefore ? 1 : 0;
  return t.fracAfter - t.fracBefore;
}

export function penalty(t: Turn): number {
  let p = 0;
  if (!t.valid) p -= 0.5;
  if (t.solvedBefore && !t.exit) p -= 0.5;
  return p;
}

export function reward(t: Turn, kind: RewardKind): number {
  return taskReward(t, kind) + penalty(t);
}

export function total(turns: Turn[], kind: RewardKind): number {
  return Math.round(turns.reduce((s, t) => s + reward(t, kind), 0) * 1000) / 1000;
}
