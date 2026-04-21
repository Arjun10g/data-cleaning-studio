import * as Plot from '@observablehq/plot';

export function bar(data: { value: string; count: number }[], opts: { width?: number; height?: number } = {}) {
  return Plot.plot({
    width: opts.width ?? 320,
    height: opts.height ?? 160,
    marginLeft: 80,
    x: { label: 'count' },
    y: { label: null, domain: data.map((d) => d.value) },
    marks: [Plot.barX(data, { x: 'count', y: 'value', fill: 'currentColor', fillOpacity: 0.6 }), Plot.ruleX([0])],
  }) as SVGElement;
}
