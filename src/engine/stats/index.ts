export function mean(xs: number[]): number {
  if (!xs.length) return NaN;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function variance(xs: number[]): number {
  if (xs.length < 2) return NaN;
  const m = mean(xs);
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
}

export function stddev(xs: number[]): number {
  return Math.sqrt(variance(xs));
}

export function quantile(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (h - lo) * (sorted[hi]! - sorted[lo]!);
}

/** Freedman–Diaconis bin width → returns number of bins. */
export function freedmanDiaconis(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const q1 = quantile(s, 0.25);
  const q3 = quantile(s, 0.75);
  const iqr = q3 - q1;
  const n = s.length;
  const h = (2 * iqr) / Math.cbrt(n);
  if (!Number.isFinite(h) || h <= 0) return Math.min(50, Math.max(5, Math.round(Math.sqrt(n))));
  const range = s[n - 1]! - s[0]!;
  return Math.max(5, Math.min(200, Math.ceil(range / h)));
}

/** Silverman's rule bandwidth. */
export function silvermanBandwidth(xs: number[]): number {
  const n = xs.length;
  if (!n) return 1;
  const sd = stddev(xs);
  const sorted = [...xs].sort((a, b) => a - b);
  const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
  const sigma = Math.min(sd || 1, (iqr || sd || 1) / 1.34);
  return 0.9 * sigma * Math.pow(n, -1 / 5) || 1;
}

/** Simple MLE for Box–Cox lambda via coarse grid search. */
export function boxcoxLambdaMLE(xs: number[], grid: number[] = defaultLambdaGrid()): number {
  const positive = xs.filter((x) => x > 0);
  if (positive.length < 2) return 0;
  let best = 0;
  let bestLL = -Infinity;
  for (const lam of grid) {
    const ll = boxcoxLL(positive, lam);
    if (ll > bestLL) {
      bestLL = ll;
      best = lam;
    }
  }
  return best;
}

function boxcoxLL(xs: number[], lam: number): number {
  const n = xs.length;
  let logSum = 0;
  const transformed: number[] = [];
  for (const x of xs) {
    logSum += Math.log(x);
    transformed.push(lam === 0 ? Math.log(x) : (Math.pow(x, lam) - 1) / lam);
  }
  const m = mean(transformed);
  let ss = 0;
  for (const t of transformed) ss += (t - m) ** 2;
  const sigma2 = ss / n;
  return (-n / 2) * Math.log(sigma2) + (lam - 1) * logSum;
}

function defaultLambdaGrid(): number[] {
  const out: number[] = [];
  for (let l = -2; l <= 2.01; l += 0.05) out.push(Math.round(l * 100) / 100);
  return out;
}

export function phi(a: number, b: number, c: number, d: number): number {
  const n1 = a + b;
  const n2 = c + d;
  const n3 = a + c;
  const n4 = b + d;
  const denom = Math.sqrt(n1 * n2 * n3 * n4);
  return denom === 0 ? 0 : (a * d - b * c) / denom;
}

export function ecdfSteps(xs: number[]): { x: number; p: number }[] {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return s.map((x, i) => ({ x, p: (i + 1) / n }));
}
