export function ViewLoadingFallback({
  error,
  retryLabel,
  onRetry
}: {
  error?: string | null;
  retryLabel?: string;
  onRetry?: () => void;
} = {}) {
  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
        <p className="text-xs font-mono text-danger max-w-md break-words">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-1.5 rounded-lg bg-surface hover:bg-elevated border border-line text-xs font-semibold text-ink transition"
          >
            {retryLabel || 'Retry'}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="flex-1 flex items-center justify-center py-16 text-xs text-ink-muted">
      <div className="w-5 h-5 rounded-full border-2 border-line border-t-brand animate-spin" />
    </div>
  );
}
