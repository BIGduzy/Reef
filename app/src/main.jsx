import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./components/App";
import { startDiskSync } from "./pipeline/diskSync";
import { startFileWatch } from "./pipeline/fileWatch";
import { openProject } from "./pipeline/openProject";
import { startReviewDiff } from "./pipeline/review";

// Starts reading the working directory before the first render. From then on every diagram that
// changes is written to its file, and every file changed outside Reef is brought in for review.
openProject();
startDiskSync();
startFileWatch();
startReviewDiff();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
