import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { SchemaEditor } from '@/features/schema/SchemaEditor';
import { DerivePanel } from '@/features/derive/DerivePanel';
import { TransformPanel } from '@/features/transform/TransformPanel';
import { OutliersPanel } from '@/features/outliers/OutliersPanel';
import { DuplicatesPanel } from '@/features/duplicates/DuplicatesPanel';
import { StepEditor } from '@/features/recipe/StepEditor';
import { useSelection } from '@/store/selection';

export function RightPanel() {
  const { activeStep } = useSelection();
  return (
    <aside className="flex w-80 flex-col border-l bg-card">
      {activeStep !== null ? (
        <StepEditor stepIndex={activeStep} />
      ) : (
        <Tabs defaultValue="schema" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b px-2 py-1.5">
            <TabsList className="w-full justify-start overflow-auto">
              <TabsTrigger value="schema">Schema</TabsTrigger>
              <TabsTrigger value="derive">Derive</TabsTrigger>
              <TabsTrigger value="transform">Transform</TabsTrigger>
              <TabsTrigger value="outliers">Outliers</TabsTrigger>
              <TabsTrigger value="duplicates">Duplicates</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="schema" className="flex-1 overflow-auto p-3">
            <SchemaEditor />
          </TabsContent>
          <TabsContent value="derive" className="flex-1 overflow-auto p-3">
            <DerivePanel />
          </TabsContent>
          <TabsContent value="transform" className="flex-1 overflow-auto p-3">
            <TransformPanel />
          </TabsContent>
          <TabsContent value="outliers" className="flex-1 overflow-auto p-3">
            <OutliersPanel />
          </TabsContent>
          <TabsContent value="duplicates" className="flex-1 overflow-auto p-3">
            <DuplicatesPanel />
          </TabsContent>
        </Tabs>
      )}
    </aside>
  );
}
