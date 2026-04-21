import * as Plot from '@observablehq/plot';

export function heatmap(
  data: { x: string; y: string; v: number }[],
  opts: { width?: number; height?: number; xDomain?: string[]; yDomain?: string[]; scheme?: string } = {},
) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 240,
    marginLeft: 100,
    marginBottom: 60,
    x: { domain: opts.xDomain, label: null, tickRotate: -45 },
    y: { domain: opts.yDomain, label: null },
    color: { scheme: (opts.scheme ?? 'blues') as 'blues' },
    marks: [
      Plot.cell(data, { x: 'x', y: 'y', fill: 'v', inset: 0.5 }),
      Plot.text(data, { x: 'x', y: 'y', text: (d) => d.v.toFixed(2), fill: 'black', fontSize: 8 }),
    ],
  }) as SVGElement;
}
