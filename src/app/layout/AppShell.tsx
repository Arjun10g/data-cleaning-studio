import { useEffect } from 'react';
import { DatasetSidebar } from './DatasetSidebar';
import { TopBar } from './TopBar';
import { WorkPane } from './WorkPane';
import { RightPanel } from './RightPanel';
import { RecipeTimeline } from '@/features/recipe/RecipeTimeline';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { ImportDropzone } from '@/features/import/ImportDropzone';
import { BusyOverlay } from '@/components/shared/BusyOverlay';
import { ErrorBanner } from '@/components/shared/ErrorBanner';
import { SheetPicker } from '@/features/import/SheetPicker';
import { useImportQueue } from '@/features/import/useImport';

export function AppShell() {
  const { datasets } = useDatasets();
  const { activeDataset, setActiveDataset, darkMode } = useSelection();
  const { pendingFile, pendingSheets, confirmSheets, cancelSheets } = useImportQueue();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (!activeDataset && datasets.length) setActiveDataset(datasets[0]!.id);
  }, [activeDataset, datasets, setActiveDataset]);

  if (datasets.length === 0) {
    return (
      <div className="flex h-screen w-screen flex-col">
        <TopBar />
        <main className="flex flex-1 items-center justify-center p-8">
          <ImportDropzone large />
        </main>
        <BusyOverlay />
        <ErrorBanner />
        <SheetPicker
          file={pendingFile}
          sheets={pendingSheets}
          onCancel={cancelSheets}
          onConfirm={(sel) => void confirmSheets(sel)}
        />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <DatasetSidebar />
        <WorkPane />
        <RightPanel />
      </div>
      <RecipeTimeline />
      <BusyOverlay />
      <ErrorBanner />
      <SheetPicker
        file={pendingFile}
        sheets={pendingSheets}
        onCancel={cancelSheets}
        onConfirm={(sel) => void confirmSheets(sel)}
      />
    </div>
  );
}
