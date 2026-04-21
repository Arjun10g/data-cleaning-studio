import * as d3 from 'd3';

export function beeswarm(data: number[], opts: { width?: number; height?: number } = {}): SVGSVGElement {
  const width = opts.width ?? 320;
  const height = opts.height ?? 120;
  const margin = { left: 24, right: 16, top: 10, bottom: 24 };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));

  const x = d3.scaleLinear().domain(d3.extent(data) as [number, number]).range([margin.left, width - margin.right]);
  const nodes = data.map((v) => ({ x0: x(v), y: height / 2, r: 2.5, v }));
  type Node = (typeof nodes)[number] & { x?: number; y?: number; vx?: number; vy?: number };
  const sim = d3
    .forceSimulation(nodes as unknown as Node[])
    .force('x', d3.forceX<Node>((d) => d.x0).strength(1))
    .force('y', d3.forceY(height / 2).strength(0.2))
    .force('collide', d3.forceCollide(3))
    .stop();
  for (let i = 0; i < 120; i++) sim.tick();

  const xAxis = d3.axisBottom(x).ticks(5);
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('transform', `translate(0, ${height - margin.bottom})`);
  d3.select(g as unknown as SVGElement).call(xAxis as never);
  svg.appendChild(g);

  for (const n of nodes) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const sn = n as typeof n & { x?: number; y?: number };
    c.setAttribute('cx', String(sn.x ?? sn.x0));
    c.setAttribute('cy', String(sn.y ?? height / 2));
    c.setAttribute('r', String(n.r));
    c.setAttribute('fill', 'currentColor');
    c.setAttribute('fill-opacity', '0.6');
    svg.appendChild(c);
  }
  return svg;
}
