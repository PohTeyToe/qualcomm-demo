import { useEffect, useState } from "react";
import { call, usePython, verify, type Result } from "../lib/py.ts";
import { toCode } from "../lib/dsl.ts";
import { MODEL_TRACE } from "../data/paper.ts";
import baked from "../data/baked.json";

const FIXED = toCode(baked.model[1].lines);
const SAMPLES = ["Ready, set. Go", "Wait... what?", "Mon, Tue, Wed"];

function Ticket({ title, value, other, tone }: { title: string; value: string | null; other: string | null; tone: "model" | "task" }) {
  return (
    <figure className={"ticket " + tone}>
      <figcaption>{title}</figcaption>
      <div className="tiles" aria-label={value ?? "running"}>
        {value === null ? (
          <span className="wait">…</span>
        ) : (
          [...value].map((c, i) => (
            <span key={i} className={(c === ":" ? "colon " : "") + (other !== null && other[i] !== c ? "diff" : "")}>
              {c === " " ? "·" : c}
            </span>
          ))
        )}
      </div>
    </figure>
  );
}

export function Fool() {
  const py = usePython();
  const [input, setInput] = useState(SAMPLES[0]);
  const [mine, setMine] = useState<string | null>(null);
  const [ref, setRef] = useState<string | null>(null);
  const [fourth, setFourth] = useState<Result | null>(null);

  useEffect(() => {
    if (py !== "ready") return;
    let live = true;
    setFourth(null);
    Promise.all([call(FIXED, MODEL_TRACE.fname, input), call(MODEL_TRACE.reference, MODEL_TRACE.fname, input)]).then(([a, b]) => {
      if (!live) return;
      setMine(String(a.value));
      setRef(String(b.value));
    }, () => {});
    return () => {
      live = false;
    };
  }, [py, input]);

  const same = mine !== null && mine === ref;
  const test = `assert fill_spaces(${JSON.stringify(input)}) == ${JSON.stringify(ref ?? "")}`;

  return (
    <section className="fool" id="fool">
      <div className="sec-head">
        <p className="kicker">Passing isn't the same as working</p>
        <h2>The fix passes all 3 tests. Does it do the job?</h2>
        <p>
          The task says spaces, commas <i>and</i> dots become colons. The tests only use spaces. The paper points this out itself, right before Box 5. Type anything.
        </p>
      </div>
      <div className="fool-body">
        <label className="say">
          <span>Your text</span>
          <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={60} spellCheck={false} />
        </label>
        <div className="samples">
          {SAMPLES.map((s) => (
            <button key={s} type="button" className={s === input ? "on" : ""} onClick={() => setInput(s)}>
              {s}
            </button>
          ))}
        </div>
        {py !== "ready" ? (
          <div className="loading">Loading Python in your browser…</div>
        ) : (
          <div className="tickets">
            <Ticket title="The 1B model's fix" value={mine} other={ref} tone="model" />
            <Ticket title="What the task asks (MBPP's own answer)" value={ref} other={mine} tone="task" />
          </div>
        )}
        <p className={"verdict " + (mine === null ? "" : same ? "ok" : "bad")} aria-live="polite">
          {mine === null ? "" : same ? "Same answer. Try a comma or a dot." : "Different. Three tests weren't enough to catch it."}
        </p>
        {!same && mine !== null && (
          <div className="row">
            <button type="button" onClick={() => verify(FIXED, [...MODEL_TRACE.tests, test]).then(setFourth)}>
              Add this as a 4th test
            </button>
            {fourth && (
              <span className="fine">
                <code>{test}</code> → {fourth.passed.filter(Boolean).length} of {fourth.passed.length} pass. With it in the set, that edit earns 0 instead of 1.0.
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
