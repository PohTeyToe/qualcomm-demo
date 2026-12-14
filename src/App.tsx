import { Hero } from "./components/Hero.tsx";
import { Playground } from "./components/Playground.tsx";
import { Fool } from "./components/Fool.tsx";
import { Loop } from "./components/Loop.tsx";
import { PAPER, TABLE3 } from "./data/paper.ts";

export function App() {
  return (
    <>
      <nav className="top">
        <span className="brand">
          <span className="mark" aria-hidden="true" />
          Chain-of-Edits <i>live</i>
        </span>
        <span className="links">
          <a href="#play">Play</a>
          <a href="#fool">Fool it</a>
          <a href="#loop">Reward</a>
          <a href="#about">About</a>
        </span>
      </nav>
      <main>
        <Hero />
        <Playground />
        <Fool />
        <Loop />
        <About />
      </main>
    </>
  );
}

function About() {
  return (
    <section className="about" id="about">
      <div className="sec-head">
        <p className="kicker">How this page works</p>
        <h2>What's real here, and what isn't</h2>
      </div>
      <div className="about-grid">
        <details open>
          <summary>Real, and runs in your browser</summary>
          <p>
            The editor, its five commands and its feedback messages follow the paper. Every test result comes from running the code with Python
            (Pyodide) in your browser, or at build time with the same test file for the two fixed traces. The broken code in "Your turn" comes from the
            paper's corruption recipe (Table 2, Appendix B.1), run here on real MBPP functions or on yours.
          </p>
        </details>
        <details>
          <summary>Quoted from the paper</summary>
          <p>
            Pass rates from Table 3 ({PAPER.testSize.toLocaleString()} test tasks, pass@1; pass@4 for 1B is {TABLE3["1B"].edit.p4}% editing vs{" "}
            {TABLE3["1B"].direct.p4}% direct). The 1B model's trace is Box 5, and the note that its fix ignores commas and dots is in the text that introduces it (Appendix B.2). The
            reward terms are from Section 4.2 and Appendix C.3. Appendix Table 6's 3-shot "repair dataset" numbers match Table 3's s1K column, not its
            direct-answer column; this page follows Table 3, which the text agrees with.
          </p>
        </details>
        <details>
          <summary>Not real, or not public</summary>
          <p>
            No model runs on this page. The trained models, the Llama-written test bugs and the training code aren't public, so you play the model
            yourself. The fix-break loop is my own trace, scored with the reward as the paper describes it. Typos and donor lines follow Appendix B.1; the typo alphabet (letters, digits and underscore) is mine. Error messages for cases the paper doesn't
            show are mine. The phone is a drawing: Meta sized Llama 3.2 1B for phones, but the paper ran it on a GPU.
          </p>
        </details>
        <details>
          <summary>Sources</summary>
          <ul>
            <li>
              Rainone, Bakker, Memisevic, <a href={PAPER.url}>{PAPER.title}</a>, arXiv 2507.05065v1, CC BY 4.0.
            </li>
            <li>
              Austin et al., <a href="https://github.com/google-research/google-research/tree/master/mbpp">MBPP</a>, CC BY 4.0. Tasks 542, 586, 781, 175,
              632, 873, 22, 217, 227, 591, 270, 479.
            </li>
            <li>
              Meta, <a href="https://ai.meta.com/blog/llama-3-2-connect-2024-vision-edge-mobile-devices/">Llama 3.2</a>: the 1B and 3B models "fit onto
              edge and mobile devices".
            </li>
            <li>
              <a href="https://pyodide.org">Pyodide</a> runs Python in the browser.
            </li>
          </ul>
        </details>
      </div>
      <footer>
        Built by Abdallah Safi as an application demo, from public work. Qualcomm didn't ask for it and isn't involved.{" "}
        <a href="https://github.com/PohTeyToe/qualcomm-demo">Code</a>
      </footer>
    </section>
  );
}
