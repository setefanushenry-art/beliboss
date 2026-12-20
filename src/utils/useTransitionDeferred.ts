import { useState, useEffect, useTransition } from 'react';

/**
 * Hook to defer heavy rendering or computation until after UI transitions have started/completed,
 * preventing any frame drops (jank) during 60-120fps tab switches.
 */
export function useDeferredTabState<T>(activeValue: T, delayMs: number = 80): {
  deferredValue: T;
  isPending: boolean;
} {
  const [deferredValue, setDeferredValue] = useState<T>(activeValue);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const timer = setTimeout(() => {
      startTransition(() => {
        setDeferredValue(activeValue);
      });
    }, delayMs);

    return () => clearTimeout(timer);
  }, [activeValue, delayMs]);

  return { deferredValue, isPending };
}
