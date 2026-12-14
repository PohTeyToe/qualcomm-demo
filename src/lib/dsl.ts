// The editing language from "Replacing thinking with tool usage enables reasoning in
// small language models" (Rainone, Bakker, Memisevic, arXiv 2507.05065v1), Table 1 and
// the prompt in Box 2. One command per turn. The code in the editor is a list of lines;
// line 1 is the empty line the paper's boxes start with.

export type Action =
  | { op: "ADDL"; line: number; text: string }
  | { op: "REPL"; line: number; text: string }
  | { op: "REPW"; line: number; old: string; text: string }
  | { op: "DELL"; line: number }
  | { op: "EXIT" };

export type Applied = { ok: true; lines: string[] } | { ok: false; lines: string[]; error: string };

export function toLines(code: string): string[] {
  return ["", ...code.split("\n")];
}

export function toCode(lines: string[]): string {
  return lines.join("\n");
}

// The command as the model writes it (without the ";\n" that ends each turn).
export function format(a: Action): string {
  switch (a.op) {
    case "EXIT":
      return "### EXIT";
    case "DELL":
      return `### DELL ${a.line}`;
    case "ADDL":
    case "REPL":
      return `### ${a.op} ${a.line} >>>${a.text}`;
    case "REPW":
      return `### REPW ${a.line} >>>${a.old} >>>${a.text}`;
  }
}

// Reads a command typed in the paper's syntax. Returns null when the syntax is wrong,
// which is what the paper's format penalty punishes.
export function parse(raw: string): Action | null {
  const s = raw.replace(/;\s*$/, "").replace(/^\s*(###\s*)?/, "");
  if (/^EXIT$/.test(s.trim())) return { op: "EXIT" };
  let m = /^DELL\s+(\d+)\s*$/.exec(s);
  if (m) return { op: "DELL", line: Number(m[1]) };
  m = /^(ADDL|REPL)\s+(\d+)\s+>>>(.*)$/.exec(s);
  if (m) return { op: m[1] as "ADDL" | "REPL", line: Number(m[2]), text: m[3] };
  m = /^REPW\s+(\d+)\s+>>>(.*)$/.exec(s);
  if (m) {
    const cut = m[2].indexOf(" >>>");
    if (cut <= 0) return null;
    return { op: "REPW", line: Number(m[1]), old: m[2].slice(0, cut), text: m[2].slice(cut + 4) };
  }
  return null;
}

export function apply(lines: string[], a: Action): Applied {
  const n = lines.length;
  const out = lines.slice();
  switch (a.op) {
    case "EXIT":
      return { ok: true, lines: out };
    case "ADDL":
      if (a.line < 1 || a.line > n + 1) return { ok: false, lines: out, error: `There is no line ${a.line} to add at.` };
      out.splice(a.line - 1, 0, a.text);
      return { ok: true, lines: out };
    case "REPL":
      if (a.line < 1 || a.line > n) return { ok: false, lines: out, error: `There is no line ${a.line}.` };
      out[a.line - 1] = a.text;
      return { ok: true, lines: out };
    case "DELL":
      if (a.line < 1 || a.line > n) return { ok: false, lines: out, error: `There is no line ${a.line}.` };
      out.splice(a.line - 1, 1);
      return { ok: true, lines: out };
    case "REPW":
      if (a.line < 1 || a.line > n) return { ok: false, lines: out, error: `There is no line ${a.line}.` };
      if (a.old === "") return { ok: false, lines: out, error: "REPW needs a string to replace." };
      // The paper: "replace all specified strings in the line at the line number".
      out[a.line - 1] = out[a.line - 1].split(a.old).join(a.text);
      return { ok: true, lines: out };
  }
}
