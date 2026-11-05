import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./components/App";
import { applyAllSources } from "./pipeline/applySource";

// Runs the source of every diagram through the pipeline before the first render.
applyAllSources();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
