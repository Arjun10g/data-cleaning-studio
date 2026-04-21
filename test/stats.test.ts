import { describe, expect, it } from 'vitest';
import { mean, quantile, stddev, freedmanDiaconis, boxcoxLambdaMLE, phi } from '@/engine/stats';

describe('stats', () => {
  it('mean/variance/stddev', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(Number(stddev([1, 2, 3, 4]).toFixed(3))).toBe(1.291);
  });
  it('quantile', () => {
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
  });
  it('freedman-diaconis returns a positive integer', () => {
    const n = freedmanDiaconis([...Array(200).keys()].map((i) => Math.sin(i)));
    expect(n).toBeGreaterThan(0);
    expect(Number.isInteger(n)).toBe(true);
  });
  it('boxcox MLE finds ~1 for linear data (no transform needed)', () => {
    const xs = [...Array(200).keys()].map((i) => i + 1);
    const lam = boxcoxLambdaMLE(xs);
    expect(Math.abs(lam - 1)).toBeLessThan(0.8);
  });
  it('phi is 0 for independent cells', () => {
    expect(phi(10, 10, 10, 10)).toBe(0);
  });
});
