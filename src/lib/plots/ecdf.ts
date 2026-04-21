import * as Plot from '@observablehq/plot';

export function ecdf(points: { x: number; p: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 160,
    marginLeft: 36,
    marks: [Plot.line(points, { x: 'x', y: 'p' }), Plot.ruleY([0])],
  }) as SVGElement;
}
