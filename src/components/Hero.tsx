import { useEffect, useRef, useState } from "react";
import { Editor } from "./Editor.tsx";
import { format } from "../lib/dsl.ts";
import { MODEL_NAME, MODEL_TRACE, PAPER, TABLE3, type Method, type Size } from "../data/paper.ts";
import baked from "../data/baked.json";

const CMD = format(MODEL_TRACE.actions[0]) + ";";
const EXIT = format(MODEL_TRACE.actions[1]) + ";";
// Timeline in ms.
const T = { red: 700, type: 1700, typeEnd: 1700 + CMD.length * 32, run: 0, green: 0, exit: 0, end: 0 };
T.run = T.typeEnd + 250;
T.green = T.run + 450;
T.exit = T.green + 3 * 260 + 300;
T.end = T.exit + EXIT.length * 45 + 200;

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function useClock() {
  const [t, setT] = useState(() => (reduced() ? T.end : 0));
  const [paused, setPaused] = useState(() => reduced());
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (paused || t >= T.end) return;
    let raf = 0;
    const step = (now: number) => {
      if (last.current !== null) setT((x) => Math.min(T.end, x + (now - last.current!)));
      last.current = now;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [paused, t >= T.end]);
  return { t, paused, setPaused, replay: () => (setT(0), setPaused(false)) };
}

const LABEL: Record<Method, string> = { edit: "Editing", direct: "Answering directly", think: "Thinking in words" };

export function Hero() {
  const { t, paused, setPaused, replay } = useClock();
  const [size, setSize] = useState<Size>("1B");
  const s0 = baked.model[0];
  const s1 = baked.model[1];
  const fixed = t >= T.run;
  const lines = fixed ? s1.lines : s0.lines;
  const tests: (boolean | null)[] = !fixed
    ? t >= T.red
      ? s0.result.passed
      : [null, null, null]
    : s1.result.passed.map((p: boolean, i: number) => (t >= T.green + i * 260 ? p : null));
  const typed = t < T.type ? "" : t < T.run ? CMD.slice(0, Math.floor((t - T.type) / 32)) : t < T.exit ? CMD : EXIT.slice(0, Math.max(0, Math.floor((t - T.exit) / 45)));
  const times = Math.round(TABLE3["1B"].edit.p1 / TABLE3["1B"].direct.p1);
  const row = TABLE3[size];
  const winner = (Object.keys(row) as Method[]).reduce((a, b) => (row[a].p1 >= row[b].p1 ? a : b));
  const done = t >= T.end;

  return (
    <header className="hero">
      <div className="hero-copy">
        <p className="kicker">Chain-of-Edits, running in your browser</p>
        <h1>
          A 1B model fixes {times}× as many bugs by editing them
        </h1>
        <p className="src">
          {PAPER.authors} (Qualcomm AI Research), <a href={PAPER.url}>Table 3</a>: {TABLE3["1B"].edit.p1}% vs {TABLE3["1B"].direct.p1}% of{" "}
          {PAPER.testSize.toLocaleString()} broken programs, pass@1.
        </p>
        <p className="lede">Watch their 1B model repair a real bug, then fool its fix.</p>
      </div>

      <div className="hero-dial">
        <div className="dial" role="group" aria-label="Model size">
          <span className="dial-label">Model size</span>
          {(["1B", "3B", "8B"] as Size[]).map((s) => (
            <button key={s} type="button" className={s === size ? "on" : ""} aria-pressed={s === size} onClick={() => setSize(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="grids">
          {(["edit", "direct", "think"] as Method[]).map((m) => (
            <figure key={m} className={"grid-card " + m + (m === winner ? " win" : "")}>
              <div className="grid" aria-hidden="true">
                {Array.from({ length: 100 }, (_, i) => (
                  <i key={i} className={i < Math.round(row[m].p1) ? "f" : ""} style={{ transitionDelay: `${i * 6}ms` }} />
                ))}
              </div>
              <figcaption>
                <b>{row[m].p1}%</b> {LABEL[m]}
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="fine">
          Each square is one in 100 broken programs, rounded. {MODEL_NAME[size]}.{" "}
          {winner === "edit" ? "Editing wins at this size." : "At 8B the order flips: answering directly wins."}
        </p>
      </div>

      <div className="hero-stage">
        <div className="phone" aria-label="The 1B model's repair, replayed">
          <div className="phone-top">
            <span className="cam" />
          </div>
          <div className="phone-screen">
            <div className="task">
              <b>{MODEL_TRACE.fname}</b> · replace spaces, commas and dots with “:”
            </div>
            <Editor lines={lines} tests={tests} hot={fixed ? 4 : undefined} label="Editor state" />
            <ul className="asserts" aria-label="Unit tests">
              {MODEL_TRACE.tests.map((a, i) => (
                <li key={i} className={tests[i] === null ? "" : tests[i] ? "ok" : "bad"}>
                  <i>{tests[i] === null ? "·" : tests[i] ? "✓" : "✗"}</i>
                  <code>{a.replace(/^assert fill_spaces/, "")}</code>
                </li>
              ))}
            </ul>
            <div className={"bubble" + (typed ? " show" : "")} aria-live="off">
              <span className="who">1B model, turn {t < T.exit ? 1 : 2} of {PAPER.maxTurns}</span>
              <code>
                {typed}
                {!done && typed && <span className="caret" />}
              </code>
              {done && <span className="stamp">✓ Fixed in one edit, then EXIT</span>}
            </div>
            {t >= T.green + 3 * 260 && (
              <div className="reward-pop" aria-hidden="true">
                +1.0 reward
              </div>
            )}
          </div>
        </div>
        <div className="stage-controls">
          {done ? (
            <button type="button" onClick={replay}>
              ↻ Replay
            </button>
          ) : (
            <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>
              {paused ? "▶ Play" : "❚❚ Pause"}
            </button>
          )}
          <a href="#fool">Try to fool the fix ↓</a>
        </div>
        <p className="fine stage-note">
          The model's real output, from Box 5 of the paper, run again here. It's drawn on a phone because Meta built Llama 3.2 1B for phones; the paper ran
          it on a GPU.
        </p>
      </div>
    </header>
  );
}
