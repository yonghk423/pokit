import { useState } from 'react';

/**
 * Reset local drafts during the render that receives new inputs. React retries
 * this component before committing children, so they never see stale form data.
 * Pass inputs with stable identities. For drafts already initialized from props,
 * set onMount to false to avoid an extra render on first paint.
 * Only update this component's state here. Keep native work and refs in effects.
 */
export function useDraftReset(
  inputs: readonly unknown[],
  reset: () => void,
  { onMount = true }: { onMount?: boolean } = {},
): void {
  const [previous, setPrevious] = useState<readonly unknown[] | null>(onMount ? null : inputs);
  if (previous === null || previous.length !== inputs.length ||
      inputs.some((input, index) => !Object.is(input, previous[index]))) {
    setPrevious(inputs);
    reset();
  }
}
