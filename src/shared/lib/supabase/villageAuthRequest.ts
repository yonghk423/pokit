export async function withAuthTimeout<T>(operation: Promise<T>, ms: number, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(Error('auth_timeout'));
        onTimeout?.();
      }, ms);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// setSession revalidates the user through the SDK before saving the session.
// Stop the network request itself so a late response cannot commit a stale login.
export function villageAuthTransport(project: string): typeof fetch {
  const auth = project.replace(/\/$/, '') + '/auth/v1/';
  return (input, init) => {
    if (typeof input !== 'string' || !input.startsWith(auth) || init?.signal)
      return fetch(input, init);
    const abort = new AbortController();
    const ms = input.startsWith(auth + 'logout') ? 6500 : 12000;
    return withAuthTimeout(fetch(input, { ...init, signal: abort.signal }), ms, () => abort.abort());
  };
}
