import { createContext, useContext } from 'react';

/** True only after the native splash has closed and the app has rendered. */
export const AppPresentationReadyContext = createContext(false);

export function useAppPresentationReady() {
  return useContext(AppPresentationReadyContext);
}

// Weather and notification permissions can both be undecided on first launch.
// Finish one dialog (including its system prompt) before presenting the next.
let pendingPrompt: Promise<unknown> = Promise.resolve();
export function runStartupPrompt<T>(request: () => Promise<T>): Promise<T> {
  const result = pendingPrompt.then(request, request);
  pendingPrompt = result;
  return result;
}
