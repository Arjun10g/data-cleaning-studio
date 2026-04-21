import { useState } from 'react';
import { Rows3, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const PRESETS = [10, 25, 50, 100, 500, 1000];
const HARD_MAX = 10_000;

export function PageSizePicker({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const [custom, setCustom] = useState(String(value));
  const effectiveMax = Math.min(HARD_MAX, Math.max(1, max || HARD_MAX));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
          <Rows3 className="h-3 w-3" />
          {value.toLocaleString()} / page
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-56" align="end">
        <div className="flex flex-col gap-2">
          <div className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
            Rows per page
          </div>
          <div className="grid grid-cols-3 gap-1">
            {PRESETS.filter((n) => n <= effectiveMax).map((n) => (
              <button
                key={n}
                onClick={() => {
                  onChange(n);
                  setCustom(String(n));
                }}
                className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-xs ${
                  n === value ? 'border-primary bg-primary/10' : 'hover:bg-accent'
                }`}
              >
                {n === value && <Check className="h-3 w-3" />}
                {n}
              </button>
            ))}
            <button
              onClick={() => onChange(effectiveMax)}
              className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1 text-xs ${
                value === effectiveMax ? 'border-primary bg-primary/10' : 'hover:bg-accent'
              }`}
              title={`All rows (capped at ${HARD_MAX.toLocaleString()})`}
            >
              {value === effectiveMax && <Check className="h-3 w-3" />}
              All
            </button>
          </div>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={1}
              max={HARD_MAX}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              className="h-7 flex-1 text-xs"
              placeholder="custom"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => {
                const n = parseInt(custom);
                if (Number.isFinite(n) && n > 0) onChange(Math.min(HARD_MAX, n));
              }}
            >
              Set
            </Button>
          </div>
          <div className="text-[0.65rem] text-muted-foreground">
            Hard cap: {HARD_MAX.toLocaleString()} rows per page.
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
