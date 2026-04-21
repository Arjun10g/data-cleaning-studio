export function MissingSparkline({ rate, width = 60, height = 8 }: { rate: number; width?: number; height?: number }) {
  const w = Math.max(0, Math.min(width, width * rate));
  return (
    <svg width={width} height={height} className="inline-block">
      <rect x={0} y={0} width={width} height={height} className="fill-muted" rx={2} />
      <rect x={0} y={0} width={w} height={height} className="fill-destructive/80" rx={2} />
    </svg>
  );
}
