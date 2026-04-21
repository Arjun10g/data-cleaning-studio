import { create } from 'zustand';
import * as XLSX from 'xlsx';
import type { Dataset, DatasetId } from '@/engine/types';
import type { Recipe, RecipeStep } from '@/engine/recipe/types';
import { getEngine } from '@/engine/client';

interface DatasetsState {
  datasets: Dataset[];
  recipe: Recipe;
  busy: boolean;
  busyMessage: string | null;
  error: string | null;
  refresh: () => Promise<void>;
  importFile: (file: File) => Promise<DatasetId>;
  importSheet: (file: File, sheetName: string) => Promise<DatasetId>;
  importUrl: (url: string) => Promise<DatasetId>;
  deleteDataset: (id: DatasetId) => Promise<void>;
  promoteHeader: (id: DatasetId, rowIndex: number) => Promise<void>;
  dropRows: (id: DatasetId, indices: number[]) => Promise<void>;
  applyStep: (step: RecipeStep) => Promise<void>;
  toggleStep: (index: number, enabled: boolean) => Promise<void>;
  removeStep: (index: number) => Promise<void>;
  replaceStep: (index: number, step: RecipeStep) => Promise<void>;
  reorderSteps: (order: number[]) => Promise<void>;
  replaceRecipe: (r: Recipe) => Promise<void>;
}

/**
 * XLSX is handled in the main thread (SheetJS) per the spec. We convert the
 * active sheet to a CSV `File` before handing it to the worker.
 */
async function looksLikeExcel(file: File): Promise<boolean> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.xlsm') || name.endsWith('.xlsb') || name.endsWith('.xlxs')) {
    return true;
  }
  // Signature sniff: xlsx is a zip (PK\x03\x04), legacy xls is OLE (D0CF11E0).
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const isOle =
    head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0 &&
    head[4] === 0xa1 && head[5] === 0xb1 && head[6] === 0x1a && head[7] === 0xe1;
  return isZip || isOle;
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

async function excelSheetToCSVFile(file: File, sheetName: string): Promise<File> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`Sheet "${sheetName}" not found`);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([csv], `${base} - ${sheetName}.csv`, { type: 'text/csv' });
}

async function normalizeFile(file: File): Promise<File> {
  if (!(await looksLikeExcel(file))) return file;
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('Workbook has no sheets');
  const ws = wb.Sheets[sheetName]!;
  const csv = XLSX.utils.sheet_to_csv(ws);
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([csv], `${base}.csv`, { type: 'text/csv' });
}

export const useDatasets = create<DatasetsState>((set, get) => ({
  datasets: [],
  recipe: { version: 1, steps: [], enabled: [] },
  busy: false,
  busyMessage: null,
  error: null,

  async refresh() {
    const e = getEngine();
    const [ds, rc] = await Promise.all([e.listDatasets(), e.getRecipe()]);
    set({ datasets: ds, recipe: rc });
  },

  async importFile(file) {
    const isExcel = await looksLikeExcel(file);
    set({
      busy: true,
      error: null,
      busyMessage: isExcel
        ? `Parsing "${file.name}" (Excel → CSV)…`
        : `Importing "${file.name}"…`,
    });
    try {
      const normalized = await normalizeFile(file);
      set({ busyMessage: `Loading into DuckDB (${fmtBytes(normalized.size)})…` });
      const d = await getEngine().importFile(normalized, {});
      set({ busyMessage: 'Finalizing…' });
      await get().refresh();
      return d.id;
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async importSheet(file, sheetName) {
    set({ busy: true, error: null, busyMessage: `Parsing "${sheetName}" → CSV…` });
    try {
      const csvFile = await excelSheetToCSVFile(file, sheetName);
      set({ busyMessage: `Loading "${sheetName}" (${fmtBytes(csvFile.size)})…` });
      const d = await getEngine().importFile(csvFile, {});
      await get().refresh();
      return d.id;
    } catch (err) {
      set({ error: `${sheetName}: ${(err as Error).message}` });
      throw err;
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async deleteDataset(id) {
    set({ busy: true, busyMessage: 'Deleting…' });
    try {
      await getEngine().deleteDataset(id);
      await get().refresh();
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async promoteHeader(id, rowIndex) {
    set({ busy: true, error: null, busyMessage: `Promoting row ${rowIndex + 1} to headers…` });
    try {
      await getEngine().promoteHeader(id, rowIndex);
      await get().refresh();
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async dropRows(id, indices) {
    if (!indices.length) return;
    set({ busy: true, busyMessage: `Dropping ${indices.length} row${indices.length === 1 ? '' : 's'}…` });
    try {
      await getEngine().dropRows(id, indices);
      await get().refresh();
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async importUrl(url) {
    set({ busy: true, error: null, busyMessage: `Fetching ${url}…` });
    try {
      const d = await getEngine().importUrl(url, {});
      await get().refresh();
      return d.id;
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    } finally {
      set({ busy: false, busyMessage: null });
    }
  },

  async applyStep(step) {
    set({ busy: true });
    try {
      await getEngine().applyStep(step);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
  async toggleStep(index, enabled) {
    set({ busy: true });
    try {
      await getEngine().setStepEnabled(index, enabled);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
  async removeStep(index) {
    set({ busy: true });
    try {
      await getEngine().removeStep(index);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
  async replaceStep(index, step) {
    set({ busy: true });
    try {
      await getEngine().replaceStep(index, step);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
  async reorderSteps(order) {
    set({ busy: true });
    try {
      await getEngine().reorderSteps(order);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
  async replaceRecipe(r) {
    set({ busy: true });
    try {
      await getEngine().replaceRecipe(r);
      await get().refresh();
    } finally {
      set({ busy: false });
    }
  },
}));
