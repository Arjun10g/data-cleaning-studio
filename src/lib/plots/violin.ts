import * as Plot from '@observablehq/plot';

/** Mirrored density; data is an array of numbers. */
export function violin(data: number[], opts: { width?: number; height?: number; label?: string } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 160,
    marginLeft: 36,
    marks: [
      Plot.density(data.map((v) => ({ v, g: 0 })), {
        x: 'g',
        y: 'v',
        fill: 'currentColor',
        fillOpacity: 0.35,
      }),
      Plot.ruleX([0]),
    ],
  }) as SVGElement;
}
