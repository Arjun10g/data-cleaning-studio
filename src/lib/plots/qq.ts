import * as Plot from '@observablehq/plot';

export function qq(points: { theoretical: number; sample: number }[], opts: { width?: number; height?: number } = {}) {
  if (points.length === 0) return document.createElement('div');
  const xs = points.map((p) => p.theoretical);
  const ys = points.map((p) => p.sample);
  const mn = Math.min(Math.min(...xs), Math.min(...ys));
  const mx = Math.max(Math.max(...xs), Math.max(...ys));
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 220,
    marginLeft: 40,
    x: { label: 'theoretical' },
    y: { label: 'sample' },
    marks: [
      Plot.dot(points, { x: 'theoretical', y: 'sample', r: 1.5 }),
      Plot.line([{ x: mn, y: mn }, { x: mx, y: mx }], { x: 'x', y: 'y', stroke: 'currentColor', strokeOpacity: 0.4 }),
    ],
  }) as SVGElement;
}
