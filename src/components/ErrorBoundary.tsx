import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  label?: string;
  resetKey?: string;
  retryLabel?: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk \d+ failed/i;

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message || 'Error' };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error) {
    console.error(`[Trivial ErrorBoundary${this.props.label ? `:${this.props.label}` : ''}]`, error);
  }

  private handleRetry = () => {
    if (CHUNK_ERROR_RE.test(this.state.errorMessage) && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="max-w-lg mx-auto my-12 rounded-2xl bg-slate-900/95 border border-rose-500/50 p-6 text-center space-y-4 shadow-2xl"
        >
          <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-100">
              {this.props.label || 'Error'}
            </h2>
            <p className="text-xs font-mono text-rose-300/90 break-words">
              {this.state.errorMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-100 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{this.props.retryLabel || 'Retry'}</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
