import * as Comlink from 'comlink';
import type { Engine } from './worker';

let engine: Comlink.Remote<Engine> | null = null;

export function getEngine(): Comlink.Remote<Engine> {
  if (!engine) {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    engine = Comlink.wrap<Engine>(worker);
    if (typeof window !== 'undefined') {
      (window as unknown as { __engine: Comlink.Remote<Engine> }).__engine = engine;
    }
  }
  return engine;
}
