import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { boot } from "./lib/py.ts";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
// Start loading Python once the page has painted.
const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
idle(() => boot());
