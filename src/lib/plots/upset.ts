import * as d3 from 'd3';

/**
 * UpSet plot: given rows [{ pattern: "0101", count: N }, ...] and column labels,
 * render a compact two-row layout (bars + dot matrix).
 */
export function upset(
  patterns: { pattern: string; count: number }[],
  columns: string[],
  opts: { width?: number; height?: number } = {},
): SVGSVGElement {
  const width = opts.width ?? 520;
  const rowHeight = 16;
  const matrixHeight = columns.length * rowHeight + 8;
  const barHeight = 80;
  const height = opts.height ?? barHeight + matrixHeight + 30;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));

  const marginLeft = 140;
  const innerWidth = width - marginLeft - 10;
  const n = patterns.length;
  const cellW = Math.max(12, innerWidth / Math.max(1, n));

  const x = d3
    .scaleBand<number>()
    .domain(d3.range(n))
    .range([marginLeft, marginLeft + n * cellW])
    .padding(0.15);
  const y = d3
    .scaleLinear()
    .domain([0, d3.max(patterns, (d) => d.count) ?? 1])
    .range([barHeight, 0]);

  // Bars
  patterns.forEach((p, i) => {
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const bx = x(i)!;
    const bw = x.bandwidth();
    bar.setAttribute('x', String(bx));
    bar.setAttribute('y', String(y(p.count)));
    bar.setAttribute('width', String(bw));
    bar.setAttribute('height', String(barHeight - y(p.count)));
    bar.setAttribute('fill', 'currentColor');
    bar.setAttribute('fill-opacity', '0.7');
    svg.appendChild(bar);
    const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('x', String(bx + bw / 2));
    txt.setAttribute('y', String(y(p.count) - 2));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '9');
    txt.setAttribute('fill', 'currentColor');
    txt.textContent = String(p.count);
    svg.appendChild(txt);
  });

  // Column labels (left) and dot matrix
  columns.forEach((col, ci) => {
    const cy = barHeight + 20 + ci * rowHeight + rowHeight / 2;
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', String(marginLeft - 8));
    label.setAttribute('y', String(cy + 3));
    label.setAttribute('text-anchor', 'end');
    label.setAttribute('font-size', '10');
    label.setAttribute('fill', 'currentColor');
    label.textContent = col;
    svg.appendChild(label);
    patterns.forEach((p, i) => {
      const filled = p.pattern[ci] === '1';
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', String(x(i)! + x.bandwidth() / 2));
      dot.setAttribute('cy', String(cy));
      dot.setAttribute('r', '3.5');
      dot.setAttribute('fill', filled ? 'currentColor' : 'none');
      dot.setAttribute('stroke', 'currentColor');
      dot.setAttribute('stroke-opacity', '0.4');
      svg.appendChild(dot);
    });
  });

  return svg;
}
