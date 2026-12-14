# Chain-of-Edits, live

A playable version of the editor from Qualcomm AI Research's paper
[Replacing thinking with tool usage enables reasoning in small language models](https://arxiv.org/abs/2507.05065)
(Corrado Rainone, Tim Bakker, Roland Memisevic, 2025). In the paper, a small Llama model repairs
broken Python by sending one editing command per turn to a text editor that runs the unit tests,
and it is trained with SFT and then RL on that loop.

Live: https://qualcomm-demo.vercel.app

Built by Abdallah Safi as an application demo, from public work. Qualcomm didn't ask for it and
isn't involved.

## What the page does

- **Hero.** Replays the trained 1B model's own repair trace (the paper's Box 5) inside the editor,
  with test results from running the code. A size dial (1B, 3B, 8B) shows Table 3's pass@1 rates
  for editing, answering directly and thinking in words.
- **Your turn.** Breaks a real MBPP function, or your own, with the paper's corruption recipe
  (Table 2, Appendix B.1): 1 to 5 corruptions, kinds drawn uniformly. You repair it with the
  paper's commands (ADDL, REPL, REPW, DELL, EXIT) in at most 10 turns. Each turn is scored with the
  paper's reward. "Watch the training-data fix" plays the demonstration the recipe would train on.
- **Fool it.** Runs the 1B model's fix and MBPP's reference answer on any text you type. The fix
  passes all three tests but ignores commas and dots, as the paper notes in the text that introduces Box 5 (Appendix B.2).
- **Reward loop.** Scores two traces on the Box 5 task, a clean fix (2 turns) and a fix, break, fix loop (10 turns, the limit), with the reward as Section 4.2 and
  Appendix C.3 describe it. As written, OnlyWhenSolved pays a fix, break, fix loop 3.0 and a
  clean fix 1.0; UnitTestFraction pays the loop -1.0 (fixes and breaks cancel, four missed EXITs cost 2.0). This assumes the model can keep editing after a fix.

## What is real and what is not

Real:
- Every test result. Python runs in your browser with Pyodide (`src/lib/py.worker.ts`), or at
  build time with CPython for the two fixed traces (`scripts/bake.ts`). Both use the same file,
  `src/py/verifier.py`.
- The editing commands, their semantics and the feedback wording for syntax errors, failed asserts
  and wrong arguments, which follow the paper (Table 1, Boxes 1 to 4).
- The corruption recipe and the reward terms, implemented from the paper's text.
- The numbers in `src/data/paper.ts`, copied from Table 3, with the section each comes from.
- MBPP tasks 542, 586, 781, 175, 632, 873, 22, 217, 227, 591, 270, 479 (CC BY 4.0).

Not real, or not public:
- No model runs here. The trained models, the Llama-written test bugs and the training code are
  not public. The visitor plays the model.
- The fix, break, fix trace is this demo's own, scored with the reward as written. The real
  environment may stop it, for example by ending an episode at the first fix.
- Typos are drawn uniformly from every string one Damerau-Levenshtein edit away, and added or
  replacing lines come from other functions, as Appendix B.1 says.
- Choices the paper leaves open: line 1 (the empty line) is never corrupted; typos use lowercase
  letters, digits and `_`; an out-of-range line number counts as a bad command; in the game, a
  broken start that still passes every test is drawn again. Feedback wording for errors the paper
  doesn't show is this demo's.
- The phone is a drawing. Meta sized Llama 3.2 1B for phones; the paper trained and ran it on a GPU.

One note on the paper: Appendix Table 6's 3-shot "repair dataset" numbers equal Table 3's s1K
column, not its direct-answer column. This page uses Table 3, which the text agrees with.

## Run it

```
npm install
npm test        # DSL, corruption recipe and reward checks (node --test)
node scripts/bake.ts   # re-run the fixed traces through CPython
npm run dev
```

Licences: the paper is CC BY 4.0, MBPP is CC BY 4.0. Pyodide loads from jsDelivr.
