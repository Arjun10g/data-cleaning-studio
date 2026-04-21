import { create } from 'zustand';
import type { DatasetId } from '@/engine/types';

type PanelKey =
  | 'grid'
  | 'schema'
  | 'derive'
  | 'transform'
  | 'filter'
  | 'missingness'
  | 'distributions'
  | 'outliers'
  | 'duplicates'
  | 'join'
  | 'export';

interface SelectionState {
  activeDataset: DatasetId | null;
  activeColumn: string | null;
  activeStep: number | null;
  panel: PanelKey;
  darkMode: boolean;
  /** Per-dataset: columns explicitly hidden by the user. UI-only, not persisted in the recipe. */
  hiddenColumns: Record<DatasetId, string[]>;
  /** Rows per grid page. Defaults small so wide datasets stay responsive. */
  pageSize: number;
  setPageSize: (n: number) => void;
  setActiveDataset: (id: DatasetId | null) => void;
  setActiveColumn: (c: string | null) => void;
  setActiveStep: (i: number | null) => void;
  setPanel: (p: PanelKey) => void;
  toggleDark: () => void;
  setHiddenColumns: (id: DatasetId, hidden: string[]) => void;
  toggleColumnVisibility: (id: DatasetId, name: string) => void;
  showAllColumns: (id: DatasetId) => void;
  showOnlyColumns: (id: DatasetId, schemaNames: string[], keepNames: string[]) => void;
}

export const useSelection = create<SelectionState>((set) => ({
  activeDataset: null,
  activeColumn: null,
  activeStep: null,
  panel: 'grid',
  darkMode: true,
  hiddenColumns: {},
  pageSize: 10,
  setPageSize: (n) => set({ pageSize: Math.max(1, Math.min(10_000, Math.floor(n))) }),
  setActiveDataset: (id) => set({ activeDataset: id, activeColumn: null }),
  setActiveColumn: (c) => set({ activeColumn: c }),
  setActiveStep: (i) => set({ activeStep: i }),
  setPanel: (p) => set({ panel: p }),
  toggleDark: () => {
    set((s) => {
      const v = !s.darkMode;
      document.documentElement.classList.toggle('dark', v);
      return { darkMode: v };
    });
  },
  setHiddenColumns: (id, hidden) =>
    set((s) => ({ hiddenColumns: { ...s.hiddenColumns, [id]: hidden } })),
  toggleColumnVisibility: (id, name) =>
    set((s) => {
      const cur = new Set(s.hiddenColumns[id] ?? []);
      if (cur.has(name)) cur.delete(name);
      else cur.add(name);
      return { hiddenColumns: { ...s.hiddenColumns, [id]: Array.from(cur) } };
    }),
  showAllColumns: (id) =>
    set((s) => {
      const next = { ...s.hiddenColumns };
      delete next[id];
      return { hiddenColumns: next };
    }),
  showOnlyColumns: (id, schemaNames, keepNames) => {
    const keep = new Set(keepNames);
    const hidden = schemaNames.filter((n) => !keep.has(n));
    set((s) => ({ hiddenColumns: { ...s.hiddenColumns, [id]: hidden } }));
  },
}));
