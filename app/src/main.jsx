import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./components/App";
import { startDiskSync } from "./pipeline/diskSync";
import { openProject } from "./pipeline/openProject";

// Starts reading the working directory before the first render, and writes every diagram that
// changes to its file from then on.
openProject();
startDiskSync();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
