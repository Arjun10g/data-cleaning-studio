import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { stepLabel } from './stepLabels';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils/cn';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function RecipeTimeline() {
  const { recipe, toggleStep, removeStep, reorderSteps } = useDatasets();
  const { activeStep, setActiveStep } = useSelection();

  if (recipe.steps.length === 0) return null;

  function moveStep(from: number, to: number) {
    if (to < 0 || to >= recipe.steps.length) return;
    const order = recipe.steps.map((_, i) => i);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved!);
    void reorderSteps(order);
  }

  return (
    <footer className="flex items-center gap-1 overflow-x-auto border-t bg-card px-2 py-1.5 scrollbar-thin">
      <span className="mr-2 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Recipe
      </span>
      {recipe.steps.map((s, i) => (
        <div
          key={i}
          className={cn(
            'group flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs',
            activeStep === i ? 'border-primary bg-primary/10' : 'bg-background',
            !recipe.enabled[i] && 'opacity-40',
          )}
        >
          <Switch
            className="h-3 w-6"
            checked={recipe.enabled[i]}
            onCheckedChange={(v) => toggleStep(i, v)}
          />
          <button
            className="font-mono"
            onClick={() => setActiveStep(activeStep === i ? null : i)}
            title={JSON.stringify(s)}
          >
            {i + 1}. {stepLabel(s)}
          </button>
          <button
            className="opacity-40 hover:opacity-100"
            onClick={() => moveStep(i, i - 1)}
            aria-label="Move earlier"
          >
            <ChevronLeft className="h-3 w-3" />
          </button>
          <button
            className="opacity-40 hover:opacity-100"
            onClick={() => moveStep(i, i + 1)}
            aria-label="Move later"
          >
            <ChevronRight className="h-3 w-3" />
          </button>
          <button
            className="opacity-40 hover:opacity-100"
            onClick={() => removeStep(i)}
            aria-label="Remove"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ))}
      {activeStep !== null && (
        <Button variant="ghost" size="sm" className="ml-auto text-xs" onClick={() => setActiveStep(null)}>
          Close editor
        </Button>
      )}
    </footer>
  );
}
