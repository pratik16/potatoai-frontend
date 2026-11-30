import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State { failed: boolean }

/**
 * Last-resort screen when rendering throws (a bug, or a page's code failing to download
 * after a deploy). Plain links, no router or store: either may be what broke. Points at the
 * status page (F025) so the user can tell an outage from a one-off.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled render error', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" data-testid="crash-screen" className="flex min-h-screen flex-col items-center justify-center bg-surface-0 px-4 text-center">
        <h1 className="mb-2 text-2xl font-bold text-white">Something went wrong</h1>
        <p className="mb-6 max-w-sm text-gray-400">This page hit a problem. Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mb-4 inline-flex h-11 items-center rounded-lg bg-potato-600 px-6 text-sm font-medium text-on-primary hover:bg-potato-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        >
          Reload
        </button>
        <a href="/status" className="text-sm text-potato-500 underline hover:text-potato-400">Check our status page</a>
      </div>
    );
  }
}
