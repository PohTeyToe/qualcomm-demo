import { useEffect, useState, type CSSProperties } from "react";
import { format, type Action } from "../lib/dsl.ts";
import { reward, type RewardKind, type Turn } from "../lib/reward.ts";
import { LOOP_TRACES, PAPER } from "../data/paper.ts";
import baked from "../data/baked.json";

type State = { lines: string[]; result: { kind: string; passed: boolean[] } };
const frac = (s: State) => s.result.passed.filter(Boolean).length / s.result.passed.length;

function turns(key: "clean" | "loop"): { a: Action; turn: Turn; state: State }[] {
  const st = baked[key] as State[];
  return LOOP_TRACES[key].map((a, i) => ({
    a,
    state: st[i + 1],
    turn: {
      valid: true,
      exit: a.op === "EXIT",
      solvedBefore: st[i].result.kind === "pass",
      solvedAfter: st[i + 1].result.kind === "pass",
      fracBefore: frac(st[i]),
      fracAfter: frac(st[i + 1]),
    },
  }));
}

const LANES = { clean: turns("clean"), loop: turns("loop") };
const tag = (t: Turn, _a: Action) => (t.exit ? "EXIT" : t.solvedAfter ? "fix" : "break");
const sign = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(1);
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Loop() {
  const [kind, setKind] = useState<RewardKind>("OnlyWhenSolved");
  const [step, setStep] = useState(() => (reduced() ? PAPER.maxTurns : 0));
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (step >= PAPER.maxTurns) return setPlaying(false);
    const id = setTimeout(() => setStep((s) => s + 1), 650);
    return () => clearTimeout(id);
  }, [playing, step]);

  // Start once the section scrolls into view.
  useEffect(() => {
    if (reduced()) return;
    const el = document.getElementById("loop");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setPlaying(true), io.disconnect()), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const totals = Object.fromEntries(
    (["clean", "loop"] as const).map((k) => [k, LANES[k].slice(0, step).reduce((s, x) => s + reward(x.turn, kind), 0)]),
  ) as Record<"clean" | "loop", number>;
  const ows = (k: "clean" | "loop") => LANES[k].reduce((s, x) => s + reward(x.turn, "OnlyWhenSolved"), 0);
  const ratio = Math.round(ows("loop") / ows("clean"));
  const line4 = (LANES.loop[Math.max(0, Math.min(step, LANES.loop.length) - 1)]?.state ?? (baked.loop[0] as State)).lines[3];
  const scale = 4; // bar width per reward point, in rem

  return (
    <section className="loop" id="loop">
      <div className="sec-head">
        <p className="kicker">A question for the authors</p>
        <h2>As written, the reward pays a fix-break loop {ratio}× a clean fix</h2>
        <p>
          The reward the paper picked pays 1.0 when the code becomes fixed. Not saying EXIT after a fix costs 0.5. So a model that fixes, breaks and fixes
          again earns more than one that stops.
        </p>
      </div>

      <div className="loop-controls">
        <div className="chips" role="group" aria-label="Reward">
          {(["OnlyWhenSolved", "UnitTestFraction"] as RewardKind[]).map((k) => (
            <button key={k} type="button" className={k === kind ? "on" : ""} aria-pressed={k === kind} onClick={() => setKind(k)}>
              {k}
              {k === "OnlyWhenSolved" ? " (the paper's pick)" : ""}
            </button>
          ))}
        </div>
        <label className="slider">
          <span>
            Turn <b>{step}</b> of {PAPER.maxTurns}
          </span>
          <input
            type="range"
            min={0}
            max={PAPER.maxTurns}
            value={step}
            onChange={(e) => (setPlaying(false), setStep(Number(e.target.value)))}
          />
        </label>
        <button type="button" onClick={() => (step >= PAPER.maxTurns ? (setStep(0), setPlaying(true)) : setPlaying((p) => !p))} aria-pressed={playing}>
          {playing ? "❚❚ Pause" : step >= PAPER.maxTurns ? "↻ Replay" : "▶ Play"}
        </button>
      </div>

      <div className="lanes">
        {(["clean", "loop"] as const).map((k) => (
          <div key={k} className={"lane " + k}>
            <div className="lane-head">
              <b>{k === "clean" ? "Fix, then EXIT" : "Fix, break, fix… then EXIT"}</b>
              <span className="fine">{k === "clean" ? "the model's own trace" : "same task, 10 turns"}</span>
            </div>
            <ol className="tiles-row">
              {LANES[k].map((x, i) => {
                const r = reward(x.turn, kind);
                return (
                  <li key={i} className={(i < step ? "shown " : "") + tag(x.turn, x.a)} title={format(x.a)}>
                    <span className="tg">{tag(x.turn, x.a)}</span>
                    <span className={"coin " + (r > 0 ? "up" : r < 0 ? "down" : "")}>{sign(r)}</span>
                  </li>
                );
              })}
            </ol>
            <div className="bar" aria-label={`Total reward ${totals[k].toFixed(1)}`}>
              <span className="zero" />
              <span
                className={"fill " + (totals[k] >= 0 ? "pos" : "neg")}
                style={{ width: `${Math.abs(totals[k]) * scale}rem`, [totals[k] >= 0 ? "left" : "right"]: "50%" } as CSSProperties}
              />
              <b className="tot">{sign(totals[k])}</b>
            </div>
          </div>
        ))}
      </div>

      <div className="loop-foot">
        <div className="strip" aria-label="Line 4 of the looping trace">
          <span className="num">L  4</span>
          <code>{line4}</code>
        </div>
        <p className="fine">
          Worked out from the reward as Section 4.2 and Appendix C.3 describe it, on the paper's own Box 5 task, assuming the model can keep editing
          after a fix. The training code isn't public, so the real environment may already stop this, say by ending the episode at the first fix. With
          UnitTestFraction the fixes and breaks cancel out, and the four missed EXITs cost 2.0, so the loop ends at −1.0.
        </p>
      </div>
    </section>
  );
}
