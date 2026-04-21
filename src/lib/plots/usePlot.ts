import { useEffect, useRef, type MutableRefObject } from 'react';

export function usePlot(
  render: () => SVGElement | HTMLElement | null,
  deps: unknown[],
): MutableRefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = render();
    const host = ref.current;
    if (!host) return;
    host.replaceChildren();
    if (el) host.appendChild(el);
    return () => {
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}
