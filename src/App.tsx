import { useEffect } from 'react';
import { AppShell } from './app/layout/AppShell';
import { useDatasets } from './store/datasets';
import { saveRecipe } from './store/session';

export default function App() {
  const { refresh, recipe } = useDatasets();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    // Persist the recipe so it can be downloaded/re-uploaded later.
    // Files themselves are not persisted — restoring a session requires the user
    // to re-import the source files and then Import Recipe.
    void saveRecipe(recipe);
  }, [recipe]);

  return <AppShell />;
}
