// The tests a player typed, one per line, or none if no line asserts anything. verifier.py
// passes every line that doesn't raise, so without an assert any code would count as solved.
export function testLines(text: string): string[] {
  const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
  // An assert may follow set-up on its own line ("r = f(2); assert r == 4"), but not a "#".
  return lines.some((l) => /^(?:[^#]*[;:])?\s*assert\b/.test(l)) ? lines : [];
}
