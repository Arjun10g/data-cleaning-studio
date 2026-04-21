import * as Plot from '@observablehq/plot';

export function box(data: number[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 120,
    marginLeft: 36,
    marks: [Plot.boxY(data.map((v) => ({ v })), { y: 'v' })],
  }) as SVGElement;
}
