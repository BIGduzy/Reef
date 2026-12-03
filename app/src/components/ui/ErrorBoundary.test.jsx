import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";

/**
 * Child that throws while drawing when told to
 *
 * @param {Object} props
 * @param {boolean} props.fails Whether it throws
 * @returns {JSX.Element}
 */
function Drawing({ fails }) {
  if (fails) throw new Error("broken");
  return <p>drawn</p>;
}

const fallback = (error) => <p>fallback {error.message}</p>;

beforeEach(() => {
  // React logs every caught error.
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("error boundary", () => {
  it("shows the fallback in place of children that throw, and nothing around it changes", () => {
    render(
      <>
        <p>beside</p>
        <ErrorBoundary resetKey={1} fallback={fallback}>
          <Drawing fails />
        </ErrorBoundary>
      </>,
    );
    expect(screen.getByText("fallback broken")).toBeTruthy();
    expect(screen.getByText("beside")).toBeTruthy();
  });

  it("draws the children again once the reset key changes", () => {
    const { rerender } = render(
      <ErrorBoundary resetKey={1} fallback={fallback}>
        <Drawing fails />
      </ErrorBoundary>,
    );
    rerender(
      <ErrorBoundary resetKey={2} fallback={fallback}>
        <Drawing fails={false} />
      </ErrorBoundary>,
    );
    expect(screen.getByText("drawn")).toBeTruthy();
  });

  it("without a fallback, offers to reload the app", () => {
    render(
      <ErrorBoundary>
        <Drawing fails />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Reload")).toBeTruthy();
  });
});
