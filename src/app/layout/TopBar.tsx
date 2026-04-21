import { Moon, Sun, Database, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSelection } from '@/store/selection';
import { useDatasets } from '@/store/datasets';
import { ImportButton } from '@/features/import/ImportButton';
import { ExportButton } from '@/features/export/ExportButton';

export function TopBar() {
  const { darkMode, toggleDark } = useSelection();
  const { datasets, busy } = useDatasets();
  return (
    <header className="flex h-11 items-center justify-between border-b bg-card px-3">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 font-semibold">
          <Database className="h-4 w-4 text-primary" />
          <span>Data Cleaning Studio</span>
        </div>
        {busy && <span className="text-xs text-muted-foreground animate-pulse">working…</span>}
      </div>
      <div className="flex items-center gap-2">
        <ImportButton />
        {datasets.length > 0 && <ExportButton />}
        <Button variant="ghost" size="icon" onClick={toggleDark} aria-label="Toggle dark mode">
          {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>
    </header>
  );
}

// Unused imports below kept for tree-shaking clarity; referenced by feature files.
void Upload;
void Download;
