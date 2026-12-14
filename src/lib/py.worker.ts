// Python in the browser. Loads Pyodide from the jsDelivr CDN and runs the editor's
// verifier (src/py/verifier.py) on whatever code the page sends.
import VERIFIER from "../py/verifier.py?raw";

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

const ready = (async () => {
  const { loadPyodide } = await import(/* @vite-ignore */ PYODIDE);
  const py = await loadPyodide();
  py.runPython(VERIFIER);
  return py;
})();

ready.then(
  () => self.postMessage({ type: "ready" }),
  (e) => self.postMessage({ type: "failed", error: String(e) }),
);

self.onmessage = async (ev: MessageEvent) => {
  const { id, fn, args } = ev.data as { id: number; fn: "verify" | "call"; args: unknown[] };
  try {
    const py = await ready;
    const f = py.globals.get(fn);
    const res = f(...args.map((a) => py.toPy(a)));
    const out = res.toJs({ dict_converter: Object.fromEntries });
    res.destroy?.();
    f.destroy?.();
    self.postMessage({ id, ok: true, out });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e) });
  }
};
