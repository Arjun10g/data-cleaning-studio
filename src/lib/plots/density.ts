import * as Plot from '@observablehq/plot';

export function density(points: { x: number; y: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 160,
    marginLeft: 36,
    marginBottom: 28,
    y: { label: 'density' },
    marks: [Plot.areaY(points, { x: 'x', y: 'y', fillOpacity: 0.4 }), Plot.line(points, { x: 'x', y: 'y' })],
  }) as SVGElement;
}
