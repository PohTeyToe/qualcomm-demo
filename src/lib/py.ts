// Talks to the Python worker. Code that runs longer than LIMIT_MS (an endless loop a
// corruption can create) gets its worker stopped and replaced.
import { useEffect, useState } from "react";

export type Result = { kind: "pass" | "fail" | "syntax" | "define" | "timeout"; passed: boolean[]; feedback: string };
export type Status = "loading" | "ready" | "failed";

const LIMIT_MS = 4000;
let worker: Worker | null = null;
let status: Status = "loading";
const listeners = new Set<(s: Status) => void>();
let seq = 0;
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();

function setStatus(s: Status) {
  status = s;
  listeners.forEach((l) => l(s));
}

function start() {
  worker = new Worker(new URL("./py.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (ev) => {
    const d = ev.data;
    if (d.type === "ready") return setStatus("ready");
    if (d.type === "failed") return setStatus("failed");
    const p = pending.get(d.id);
    if (!p) return;
    pending.delete(d.id);
    d.ok ? p.resolve(d.out) : p.reject(new Error(d.error));
  };
}

export function boot() {
  if (!worker) start();
}

function run<T>(fn: "verify" | "call", args: unknown[]): Promise<T | "timeout"> {
  boot();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    let timer = 0;
    pending.set(id, {
      resolve: (v) => (clearTimeout(timer), resolve(v)),
      reject: (e) => (clearTimeout(timer), reject(e)),
    });
    const arm = () => {
      timer = window.setTimeout(() => {
        pending.delete(id);
        // Every other call on this worker is lost with it; tell them to retry.
        for (const [, p] of pending) p.reject(new Error("restarted"));
        pending.clear();
        worker?.terminate();
        worker = null;
        setStatus("loading");
        start();
        resolve("timeout");
      }, LIMIT_MS);
    };
    // The clock starts once Python is loaded, so a slow download isn't a timeout.
    if (status === "ready") arm();
    else {
      const l = (s: Status) => s === "ready" && (listeners.delete(l), arm());
      listeners.add(l);
    }
    worker!.postMessage({ id, fn, args });
  });
}

export async function verify(code: string, tests: string[]): Promise<Result> {
  const r = await run<Result>("verify", [code, tests]);
  if (r === "timeout")
    return { kind: "timeout", passed: tests.map(() => false), feedback: `The code ran for over ${LIMIT_MS / 1000} seconds and was stopped.` };
  return r;
}

export async function call(code: string, fname: string, arg: string): Promise<{ ok: boolean; value: unknown }> {
  const r = await run<{ ok: boolean; value: unknown }>("call", [code, fname, arg]);
  return r === "timeout" ? { ok: false, value: "stopped after 4 seconds" } : r;
}

export function usePython(): Status {
  const [s, set] = useState<Status>(status);
  useEffect(() => {
    boot();
    listeners.add(set);
    set(status);
    return () => void listeners.delete(set);
  }, []);
  return s;
}
