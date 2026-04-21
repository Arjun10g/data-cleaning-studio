import * as Plot from '@observablehq/plot';

/** Data: { group: string, x: number }[]  — ridgeline across groups. */
export function ridgeline(data: { group: string; x: number }[], opts: { width?: number; height?: number } = {}) {
  const groups = Array.from(new Set(data.map((d) => d.group)));
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? Math.max(160, 26 * groups.length),
    marginLeft: 80,
    y: { domain: groups, label: null },
    marks: [Plot.density(data, { x: 'x', fy: 'group', fill: 'currentColor', fillOpacity: 0.4 })],
  }) as SVGElement;
}
