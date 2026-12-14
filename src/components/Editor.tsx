// The paper's editor state: numbered lines, then the tests. Line 1 is the empty line
// every box in the paper starts with.

type Props = {
  lines: string[];
  tests: (boolean | null)[]; // null = not run yet
  hot?: number; // line just edited
  selected?: number;
  onPick?: (line: number) => void;
  label?: string;
};

export function Editor({ lines, tests, hot, selected, onPick, label }: Props) {
  const passed = tests.filter((t) => t === true).length;
  const ran = tests.some((t) => t !== null);
  return (
    <div className="editor" aria-label={label}>
      <ol className="code">
        {lines.map((l, i) => {
          const n = i + 1;
          const cls = ["ln", n === hot ? "hot" : "", n === selected ? "sel" : ""].join(" ");
          const body = (
            <>
              <span className="num">L{String(n).padStart(3, " ")}</span>
              <span className="txt">{l || " "}</span>
            </>
          );
          return (
            <li key={i + ":" + l} className={cls}>
              {onPick ? (
                <button type="button" onClick={() => onPick(n)} aria-label={`Line ${n}: ${l || "empty"}`}>
                  {body}
                </button>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>
      <div className="tests" aria-live="polite">
        <span className="dots">
          {tests.map((t, i) => (
            <i key={i} className={t === null ? "dot" : t ? "dot ok" : "dot bad"} title={`Test ${i + 1}`} />
          ))}
        </span>
        <span>{ran ? `${passed} of ${tests.length} tests pass` : `${tests.length} tests`}</span>
      </div>
    </div>
  );
}
