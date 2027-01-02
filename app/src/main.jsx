import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Icons of mindmap ideas, written as Font Awesome classes such as fa fa-book. The shims read
// the names of earlier Font Awesome versions, which Mermaid's examples use.
import "@fortawesome/fontawesome-free/css/all.min.css";
import "@fortawesome/fontawesome-free/css/v4-shims.min.css";
import "./index.css";
import App from "./components/App";
import { startRecovery } from "./pipeline/recovery";
import { startDiskSync } from "./pipeline/diskSync";
import { startFileWatch } from "./pipeline/fileWatch";
import { findLayoutPrograms } from "./pipeline/layoutPrograms";
import { startLayoutSync } from "./pipeline/layoutSync";
import { openProject } from "./pipeline/openProject";
import { startReviewDiff } from "./pipeline/review";

// Starts reading the working directory before the first render. From then on every diagram that
// changes is written to its file, every file changed outside Reef is brought in for review, and the
// diagram that is shown is laid out with the layout engine the user picked.
startRecovery();
openProject().then(() => startFileWatch());
findLayoutPrograms();
startLayoutSync();
startDiskSync();
startReviewDiff();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
