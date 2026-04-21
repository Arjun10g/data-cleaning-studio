import { useDatasets } from '@/store/datasets';
import { Loader2 } from 'lucide-react';

export function BusyOverlay() {
  const { busy, busyMessage } = useDatasets();
  if (!busy || !busyMessage) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-end justify-center pb-16">
      <div className="pointer-events-auto flex items-center gap-3 rounded-md border bg-card/95 px-4 py-2.5 shadow-lg backdrop-blur">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <div className="flex flex-col">
          <span className="text-sm font-medium">{busyMessage}</span>
          <div className="mt-1 h-1 w-64 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-1/3 animate-[slide_1.1s_ease-in-out_infinite] bg-primary/70" />
          </div>
        </div>
      </div>
      <style>{`@keyframes slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(300%); } }`}</style>
    </div>
  );
}
