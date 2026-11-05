import { ErrorBanner } from "../ui/ErrorBanner";
import { MermaidView } from "../renderer/MermaidView";

/**
 * Strategy that shows read-only badge, errors (if any) and the MermaidView
 *
 * Uses MermaidView to parse and render diagrams
 *
 * @param {Object} props
 * @param {Object} props.diagram Diagram to show
 * @returns {JSX.Element}
 */
export function FallbackStrategy({ diagram }) {
  return (
    <>
      <span className="read-only-badge">Read-only</span>
      <ErrorBanner />
      <MermaidView source={diagram.source} />
    </>
  );
}
