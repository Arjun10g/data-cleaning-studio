import * as Plot from '@observablehq/plot';

export function histogram(bins: { x0: number; x1: number; count: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 160,
    marginLeft: 36,
    marginBottom: 28,
    x: { label: null },
    y: { label: 'count' },
    marks: [
      Plot.rectY(bins, { x1: 'x0', x2: 'x1', y: 'count', fill: 'currentColor', fillOpacity: 0.6 }),
      Plot.ruleY([0]),
    ],
  }) as SVGElement;
}
