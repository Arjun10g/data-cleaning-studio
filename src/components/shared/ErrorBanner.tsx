import { AlertTriangle, X } from 'lucide-react';
import { useDatasets } from '@/store/datasets';

export function ErrorBanner() {
  const error = useDatasets((s) => s.error);
  if (!error) return null;
  return (
    <div className="fixed right-4 top-14 z-[70] flex max-w-md items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm shadow-lg backdrop-blur">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <div className="flex-1 whitespace-pre-wrap break-words font-mono text-xs">{error}</div>
      <button
        onClick={() => useDatasets.setState({ error: null })}
        className="shrink-0 opacity-60 hover:opacity-100"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
