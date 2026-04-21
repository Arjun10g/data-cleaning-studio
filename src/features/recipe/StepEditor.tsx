import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { stepLabel } from './stepLabels';

export function StepEditor({ stepIndex }: { stepIndex: number }) {
  const { recipe, replaceStep } = useDatasets();
  const { setActiveStep } = useSelection();
  const step = recipe.steps[stepIndex];
  const [text, setText] = useState(() => JSON.stringify(step, null, 2));
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setText(JSON.stringify(step, null, 2));
    setErr(null);
  }, [step, stepIndex]);

  if (!step) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-sm font-semibold">Step #{stepIndex + 1}: {stepLabel(step)}</div>
        <Button variant="ghost" size="sm" onClick={() => setActiveStep(null)}>
          Close
        </Button>
      </div>
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-0 flex-1 font-mono" />
      {err && <p className="mt-1 text-xs text-destructive">{err}</p>}
      <div className="mt-2 flex justify-end">
        <Button
          size="sm"
          onClick={async () => {
            try {
              const parsed = JSON.parse(text);
              setErr(null);
              await replaceStep(stepIndex, parsed);
            } catch (e) {
              setErr((e as Error).message);
            }
          }}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
