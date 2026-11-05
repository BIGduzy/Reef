import { Component } from "react";

/**
 * Catches errors thrown while rendering its children
 *
 * Shows the error with a button to render the children again.
 *
 * @param {Object} props
 * @param {JSX.Element} props.children Content to render
 */
export class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="crash-screen">
        <p>Something went wrong: {error.message ?? String(error)}</p>
        <button onClick={() => this.setState({ error: null })}>
          Try again
        </button>
      </div>
    );
  }
}
