import { create } from 'zustand';
import { useDatasets } from '@/store/datasets';
import { probeWorkbook } from './SheetPicker';

interface ImportQueueState {
  pendingFile: File | null;
  pendingSheets: string[] | null;
  open: (file: File) => Promise<void>;
  confirmSheets: (chosen: string[]) => Promise<void>;
  cancelSheets: () => void;
}

export const useImportQueue = create<ImportQueueState>((set, get) => ({
  pendingFile: null,
  pendingSheets: null,

  async open(file) {
    const sheets = await probeWorkbook(file).catch(() => null);
    if (sheets && sheets.length > 1) {
      set({ pendingFile: file, pendingSheets: sheets });
      return;
    }
    // Single-sheet workbooks and non-Excel files go straight through the normal path.
    await useDatasets.getState().importFile(file);
  },

  async confirmSheets(chosen) {
    const file = get().pendingFile;
    if (!file) return;
    set({ pendingFile: null, pendingSheets: null });
    for (const s of chosen) {
      try {
        await useDatasets.getState().importSheet(file, s);
      } catch {
        /* error already surfaced on the store */
      }
    }
  },

  cancelSheets() {
    set({ pendingFile: null, pendingSheets: null });
  },
}));
