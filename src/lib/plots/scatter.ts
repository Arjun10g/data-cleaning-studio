import * as Plot from '@observablehq/plot';

export function scatter(points: { x: number; y: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 240,
    marginLeft: 40,
    marks: [Plot.dot(points, { x: 'x', y: 'y', r: 1.5, fillOpacity: 0.5 })],
  }) as SVGElement;
}

export function hexbin(points: { x: number; y: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 240,
    marginLeft: 40,
    marks: [Plot.hexagon(points, Plot.hexbin({ fill: 'count' }, { x: 'x', y: 'y' }))],
  }) as SVGElement;
}
