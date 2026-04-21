import { cn } from '@/lib/utils/cn';

export function StatPill({
  label,
  value,
  className,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  className?: string;
  tone?: 'default' | 'warn' | 'ok';
}) {
  const toneCls =
    tone === 'warn'
      ? 'bg-destructive/10 text-destructive border-destructive/30'
      : tone === 'ok'
        ? 'bg-primary/10 text-primary border-primary/30'
        : 'bg-muted text-foreground border-border';
  return (
    <div className={cn('inline-flex items-baseline gap-1 rounded-md border px-2 py-0.5 text-xs', toneCls, className)}>
      <span className="uppercase tracking-wide text-[0.625rem] opacity-70">{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}
