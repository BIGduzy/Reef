import { Component } from "react";

/**
 * Catches errors thrown while rendering its children
 *
 * Shows the fallback instead of the children until the reset key changes, so new data gets a new
 * try. Without a fallback, it shows the error with a button that reloads the app.
 *
 * @param {Object} props
 * @param {JSX.Element} props.children Content to render
 * @param {*} [props.resetKey] Value whose change renders the children again (if any)
 * @param {(error: Error) => JSX.Element} [props.fallback] Shown instead of the children after an error (if any)
 */
export class ErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey === state.resetKey) return null;
    return { error: null, resetKey: props.resetKey };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error);

    return (
      <div className="crash-screen">
        <p>Something went wrong: {error.message ?? String(error)}</p>
        <button onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
