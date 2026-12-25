import { useCallback, useLayoutEffect, useRef } from 'react';

/** Stable JS event target for native handlers that can outlive a render.
 * Do not use inside UI-thread worklets. Bridge to JS before calling it.
 */
export function useNativeCallback<Args extends unknown[], Result>(
  handler: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(handler);
  useLayoutEffect(() => { latest.current = handler; }, [handler]);
  return useCallback((...args: Args) => latest.current(...args), []);
}
