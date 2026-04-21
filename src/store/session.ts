import type { Recipe } from '@/engine/recipe/types';

const KEY = 'recipe.json';

async function opfsRoot(): Promise<FileSystemDirectoryHandle | null> {
  const nav = navigator as Navigator & { storage?: { getDirectory?: () => Promise<FileSystemDirectoryHandle> } };
  if (!nav.storage?.getDirectory) return null;
  try {
    return await nav.storage.getDirectory();
  } catch {
    return null;
  }
}

export async function saveRecipe(recipe: Recipe): Promise<void> {
  const root = await opfsRoot();
  if (!root) {
    localStorage.setItem(KEY, JSON.stringify(recipe));
    return;
  }
  const file = await root.getFileHandle(KEY, { create: true });
  const writable = await file.createWritable();
  await writable.write(new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' }));
  await writable.close();
}

export async function loadRecipe(): Promise<Recipe | null> {
  const root = await opfsRoot();
  if (!root) {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Recipe;
    } catch {
      return null;
    }
  }
  try {
    const file = await root.getFileHandle(KEY);
    const f = await file.getFile();
    return JSON.parse(await f.text()) as Recipe;
  } catch {
    return null;
  }
}

export async function clearRecipe(): Promise<void> {
  const root = await opfsRoot();
  if (!root) {
    localStorage.removeItem(KEY);
    return;
  }
  try {
    await root.removeEntry(KEY);
  } catch {
    /* noop */
  }
}
