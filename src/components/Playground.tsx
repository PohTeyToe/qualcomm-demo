import { useEffect, useMemo, useRef, useState } from "react";
import { Editor } from "./Editor.tsx";
import { apply, format, parse, toCode, toLines, type Action } from "../lib/dsl.ts";
import { breakCode, rng, type Broken } from "../lib/corrupt.ts";
import { reward, type Turn } from "../lib/reward.ts";
import { usePython, verify, type Result } from "../lib/py.ts";
import { testLines } from "../lib/testLines.ts";
import { PAPER } from "../data/paper.ts";
import TASKS from "../data/mbpp_tasks.json";

type Task = { task_id: number | "yours"; text: string; code: string; tests: string[] };
type Logged = { cmd: string; turn: Turn; r: number; result: Result | null; note?: string };
type Mode = "REPL" | "REPW" | "DELL" | "ADDL-above" | "ADDL-below" | "raw";

// Appendix B.1: added and replacing lines come from a different ground-truth snippet.
const donorsFor = (id: Task["task_id"]) =>
  (TASKS as Task[]).filter((t) => t.task_id !== id).flatMap((t) => t.code.split("\n").filter((l) => l.trim()));
const fname = (code: string) => /def\s+(\w+)/.exec(code)?.[1] ?? "your function";
const frac = (r: Result | null) => (r ? r.passed.filter(Boolean).length / Math.max(1, r.passed.length) : 0);
const solved = (r: Result | null) => r?.kind === "pass";
const sign = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "±") + Math.abs(x).toFixed(1);

export function Playground() {
  const py = usePython();
  const [tasks, setTasks] = useState<Task[]>(TASKS as Task[]);
  const [ti, setTi] = useState(0);
  const [count, setCount] = useState(2);
  const [seed, setSeed] = useState(11);
  const task = tasks[ti];
  // A short function can't take five corruptions and still be about itself.
  const cap = Math.max(1, Math.min(5, task.code.split("\n").filter((l) => l.trim()).length - 1));
  const used = Math.min(count, cap);
  const [broken, setBroken] = useState<Broken | null>(null);
  const [lines, setLines] = useState<string[]>(() => toLines(task.code));
  const [result, setResult] = useState<Result | null>(null);
  const [log, setLog] = useState<Logged[]>([]);
  const [sel, setSel] = useState<number | undefined>();
  const [mode, setMode] = useState<Mode>("REPL");
  const [text, setText] = useState("");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [hot, setHot] = useState<number | undefined>();
  const [auto, setAuto] = useState(false);
  const [mine, setMine] = useState(false);
  const [myCode, setMyCode] = useState("def add_tax(price, rate):\n    total = price * (1 + rate)\n    return round(total, 2)");
  const [myTests, setMyTests] = useState("assert add_tax(100, 0.13) == 113.0\nassert add_tax(20, 0.05) == 21.0\nassert add_tax(0, 0.13) == 0.0");
  const [myErr, setMyErr] = useState("");
  const gen = useRef(0);

  // Break the task. A start that still passes every test is drawn again (up to 8 times).
  // Not tied to py: the restart after an endless edit must not deal again and wipe the turns.
  useEffect(() => {
    const g = ++gen.current;
    (async () => {
      setBusy(true);
      for (let k = 0; k < 8; k++) {
        const b = breakCode(toLines(task.code), donorsFor(task.task_id), used, rng(seed * 101 + k));
        const r = await verify(toCode(b.start), task.tests).catch(() => null);
        if (g !== gen.current) return;
        if (r && (r.kind !== "pass" || k === 7)) {
          setBroken(b);
          setText("");
          setFind("");
          setHot(undefined);
          setLines(b.start);
          setResult(r);
          setLog([]);
          setSel(undefined);
          setAuto(false);
          break;
        }
      }
      setBusy(false);
    })();
  }, [task, used, seed]);

  const over = log.length >= PAPER.maxTurns || log.at(-1)?.turn.exit;
  const score = useMemo(() => log.reduce((s, l) => s + l.r, 0), [log]);

  async function send(a: Action | null, cmd: string) {
    if (over || busy || !broken) return;
    setBusy(true);
    const before = result;
    let after = result;
    let next = lines;
    let valid = a !== null;
    let note: string | undefined;
    if (a && a.op !== "EXIT") {
      const ap = apply(lines, a);
      if (!ap.ok) {
        valid = false;
        note = ap.error;
      } else {
        next = ap.lines;
        after = await verify(toCode(next), task.tests).catch(() => before);
      }
    }
    if (!a) note = "Not a valid command, so the editor ignored it.";
    const turn: Turn = {
      valid,
      exit: a?.op === "EXIT",
      solvedBefore: solved(before),
      solvedAfter: solved(after),
      fracBefore: frac(before),
      fracAfter: frac(after),
    };
    setLines(next);
    setResult(after);
    setLog((l) => [...l, { cmd, turn, r: reward(turn, "OnlyWhenSolved"), result: after, note }]);
    setHot(a && a.op !== "EXIT" && a.op !== "DELL" && valid ? a.line : undefined);
    setSel(undefined);
    setText("");
    setFind("");
    setBusy(false);
  }

  // The fix the paper's recipe would train on: every corruption undone, newest first.
  useEffect(() => {
    if (!auto || busy || !broken || over) return;
    const a = broken.demo[log.length];
    if (!a) return setAuto(false);
    const id = setTimeout(() => send(a, format(a) + ";"), 900);
    return () => clearTimeout(id);
  }, [auto, busy, log.length, broken]);

  async function restart() {
    if (!broken) return;
    setAuto(false);
    setBusy(true);
    const r = await verify(toCode(broken.start), task.tests).catch(() => null);
    setLines(broken.start);
    setResult(r);
    setLog([]);
    setSel(undefined);
    setHot(undefined);
    setBusy(false);
  }

  // Prefill the inputs for the chosen line and command.
  function prefill(n: number, m: Mode) {
    const line = lines[n - 1];
    const word = (line.match(/\S+/) ?? [""])[0];
    setFind(word);
    if (m === "REPW") setText(word);
    else if (m === "REPL") setText(line);
    else if (m === "ADDL-above" || m === "ADDL-below") setText((line.match(/^\s*/) ?? [""])[0]);
  }

  function pick(n: number) {
    const m = mode === "raw" ? "REPL" : mode;
    setSel(n);
    setMode(m);
    prefill(n, m);
  }

  function choose(m: Mode) {
    setMode(m);
    if (m === "raw") setText(sel ? format({ op: "REPL", line: sel, text: lines[sel - 1] }) : "");
    else if (sel) prefill(sel, m);
  }

  const draft: Action | null = (() => {
    if (mode === "raw") return parse(text);
    if (!sel) return null;
    if (mode === "REPL") return { op: "REPL", line: sel, text };
    if (mode === "REPW") return find ? { op: "REPW", line: sel, old: find, text } : null;
    if (mode === "DELL") return { op: "DELL", line: sel };
    if (mode === "ADDL-above") return { op: "ADDL", line: sel, text };
    return { op: "ADDL", line: sel + 1, text };
  })();
  const draftText = mode === "raw" ? text : draft ? format(draft) + ";" : "Tap a line to edit it";

  async function useMine() {
    const tests = testLines(myTests);
    if (!tests.length) return setMyErr("Add at least one assert line.");
    const r = await verify(myCode, tests);
    if (r.kind !== "pass") return setMyErr("Your code has to pass its own tests first. " + r.feedback.split("\n").slice(0, 3).join(" "));
    setMyErr("");
    const t: Task = { task_id: "yours", text: "Your own function", code: myCode, tests };
    const rest = (TASKS as Task[]);
    setTasks([t, ...rest]);
    setTi(0);
    setSeed((s) => s + 1);
  }

  const tests = result ? result.passed : task.tests.map(() => null);

  return (
    <section className="play" id="play">
      <div className="sec-head">
        <p className="kicker">Your turn</p>
        <h2>Be the 1B model for ten turns</h2>
        <p>
          The slider breaks a real MBPP function the way the paper built its training data. Fix it with the paper's five commands. The reward is the one
          the paper trained with.
        </p>
      </div>

      <div className="play-controls">
        <div className="chips" role="group" aria-label="Function to repair">
          {tasks.slice(0, tasks[0].task_id === "yours" ? 8 : 7).map((t, i) => (
            <button key={String(t.task_id)} type="button" className={i === ti ? "on" : ""} aria-pressed={i === ti} onClick={() => setTi(i)}>
              {fname(t.code)}
            </button>
          ))}
          <button type="button" className={mine ? "on ghost sans" : "ghost sans"} aria-expanded={mine} onClick={() => setMine((m) => !m)}>
            ✎ Use my own code
          </button>
        </div>
        <label className="slider">
          <span>
            How broken: <b>{used}</b> {used === 1 ? "corruption" : "corruptions"}
          </span>
          <input type="range" min={1} max={cap} value={used} onChange={(e) => setCount(Number(e.target.value))} />
        </label>
        <button type="button" onClick={() => setSeed((s) => s + 1)} disabled={py !== "ready"}>
          ⟳ Break it differently
        </button>
      </div>

      {mine && (
        <div className="mine">
          <label>
            Your function
            <textarea value={myCode} onChange={(e) => setMyCode(e.target.value)} rows={5} spellCheck={false} />
          </label>
          <label>
            Its tests, one assert per line
            <textarea value={myTests} onChange={(e) => setMyTests(e.target.value)} rows={4} spellCheck={false} />
          </label>
          <div className="row">
            <button type="button" onClick={useMine} disabled={py !== "ready"}>
              Break my code
            </button>
            {myErr && <span className="err">{myErr}</span>}
          </div>
        </div>
      )}

      <div className="play-grid">
        <div className="play-editor">
          <p className="task-text">
            {task.task_id === "yours" ? <b>Your own function</b> : <><b>MBPP task {task.task_id}:</b> {task.text}</>}
          </p>
          {py !== "ready" ? (
            <div className="loading">{py === "failed" ? "Python didn't load in this browser." : "Loading Python in your browser (about 7 MB, once)…"}</div>
          ) : (
            <Editor lines={lines} tests={tests} hot={hot} selected={sel} onPick={over ? undefined : pick} label="Your editor" />
          )}
          {broken && (
            <div className="fine">
              Broken with: {broken.kinds.join(", ")}. {result && result.kind !== "pass" && result.feedback && <FeedbackPeek text={result.feedback} />}
              <details className="original">
                <summary>Show the original</summary>
                <pre>{task.code}</pre>
              </details>
            </div>
          )}
        </div>

        <div className="play-side">
          {!over && (
            <div className="composer">
              <div className="modes" role="group" aria-label="Command">
                {(
                  [
                    ["REPL", "Replace line"],
                    ["REPW", "Swap a word"],
                    ["DELL", "Delete line"],
                    ["ADDL-above", "Add above"],
                    ["ADDL-below", "Add below"],
                    ["raw", "Type a command"],
                  ] as [Mode, string][]
                ).map(([m, l]) => (
                  <button key={m} type="button" className={m === mode ? "on" : ""} aria-pressed={m === mode} onClick={() => choose(m)}>
                    {l}
                  </button>
                ))}
              </div>
              {mode === "REPW" && (
                <input aria-label="Text to find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="find" spellCheck={false} />
              )}
              {mode !== "DELL" && (
                <input
                  aria-label={mode === "raw" ? "DSL command" : "New text"}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={mode === "raw" ? "### REPL 3 >>>    return x" : mode === "REPW" ? "replace with" : "new line"}
                  spellCheck={false}
                />
              )}
              <code className="draft">{draftText}</code>
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  disabled={busy || py !== "ready" || (mode !== "raw" && !draft)}
                  onClick={() => send(draft, mode === "raw" ? text : draftText)}
                >
                  Send · turn {log.length + 1} of {PAPER.maxTurns}
                </button>
                <button type="button" disabled={busy || py !== "ready"} onClick={() => send({ op: "EXIT" }, "### EXIT;")}>
                  EXIT
                </button>
              </div>
            </div>
          )}

          <div className="meter" aria-live="polite">
            <span>Reward so far</span>
            <b className={score > 0 ? "up" : score < 0 ? "down" : ""}>{sign(score)}</b>
            <span className="fine">OnlyWhenSolved, −0.5 for a bad command or no EXIT after a fix</span>
          </div>

          <ol className="chain" aria-label="Your chain of edits">
            {log.map((l, i) => (
              <li key={i} className={l.turn.valid ? "" : "invalid"}>
                <span className="t">{i + 1}</span>
                <code>{l.cmd}</code>
                <span className={"coin " + (l.r > 0 ? "up" : l.r < 0 ? "down" : "")}>{sign(l.r)}</span>
                {l.note && <span className="note">{l.note}</span>}
              </li>
            ))}
          </ol>

          {over && (
            <p className="done">
              {log.at(-1)?.turn.exit && solved(result) ? `Solved and exited in ${log.length} turns.` : log.at(-1)?.turn.exit ? "Exited with tests still failing." : "Out of turns."}{" "}
              <button type="button" onClick={restart}>
                Start over
              </button>
            </p>
          )}
          <div className="row">
            <button type="button" className="ghost" disabled={!broken || auto || py !== "ready"} onClick={() => restart().then(() => setAuto(true))}>
              ▶ Watch the training-data fix
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function FeedbackPeek({ text }: { text: string }) {
  return (
    <details className="peek">
      <summary>What the editor tells the model</summary>
      <pre>{text}</pre>
    </details>
  );
}
