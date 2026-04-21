import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useSelection } from '@/store/selection';
import { DataGrid } from '@/features/grid/DataGrid';
import { MissingnessPanel } from '@/features/missingness/MissingnessPanel';
import { DistributionsPanel } from '@/features/distributions/DistributionsPanel';
import { FilterBar } from '@/features/filter/FilterBar';

export function WorkPane() {
  const { panel, setPanel } = useSelection();
  return (
    <section className="flex min-w-0 flex-1 flex-col">
      <FilterBar />
      <Tabs
        value={panel === 'missingness' || panel === 'distributions' ? panel : 'grid'}
        onValueChange={(v) => setPanel(v as 'grid' | 'missingness' | 'distributions')}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-center border-b px-3 py-1.5">
          <TabsList>
            <TabsTrigger value="grid">Grid</TabsTrigger>
            <TabsTrigger value="distributions">Distributions</TabsTrigger>
            <TabsTrigger value="missingness">Missingness</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="grid" className="flex min-h-0 flex-1 flex-col">
          <DataGrid />
        </TabsContent>
        <TabsContent value="distributions" className="flex min-h-0 flex-1 flex-col overflow-auto">
          <DistributionsPanel />
        </TabsContent>
        <TabsContent value="missingness" className="flex min-h-0 flex-1 flex-col overflow-auto">
          <MissingnessPanel />
        </TabsContent>
      </Tabs>
    </section>
  );
}
