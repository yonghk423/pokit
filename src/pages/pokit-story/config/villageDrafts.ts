type Store = {
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};
type Draft = {
  reason: string;
  nickname: string;
  key: string;
  version?: number;
  pending?: boolean;
  postId?: string;
};
const ttl = 7 * 24 * 60 * 60 * 1000;
const index = 'daylight.village.drafts.v1';
let queue = Promise.resolve();
function serialized<T>(work: () => Promise<T>) {
  const result = queue.then(work);
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
// A device-only keychain index permits expiry even if that edition isn't picked again.
export function draftStore(storage: Store, owner: string, locale: string) {
  return (edition: string, operation: string, input?: Draft) =>
    serialized(async () => {
      if (!owner || !/^(yes24|apple-books):[1-9]\d{0,15}$/.test(edition))
        throw Error();
      const name = [index, owner, locale, edition.replace(':', '.')].join('.');
      const keys: Record<string, number> = JSON.parse(
        (await storage.read(index)) ?? '{}',
      );
      const now = Date.now();
      let dirty = false;
      for (const [key, expires] of Object.entries(keys)) {
        if (key.startsWith(index + '.') && expires <= now) {
          await storage.remove(key);
          delete keys[key];
          dirty = true;
        }
      }
      if (dirty) await storage.write(index, JSON.stringify(keys));
      if (operation === 'read') {
        if (!keys[name]) return null;
        const raw = await storage.read(name);
        return raw ? (JSON.parse(raw) as Draft) : null;
      }
      if (operation === 'clear') {
        await storage.remove(name);
        delete keys[name];
        await storage.write(index, JSON.stringify(keys));
        return null;
      }
      if (
        operation !== 'write' ||
        !input ||
        typeof input.nickname !== 'string' ||
        input.nickname.length > 96 ||
        typeof input.reason !== 'string' ||
        input.reason.length > 1024 ||
        typeof input.key !== 'string' ||
        !/^[0-9a-f]{32}$/.test(input.key) ||
        (input.postId !== undefined &&
          (typeof input.postId !== 'string' ||
            !/^[1-9]\d{0,18}$/.test(input.postId) ||
            !Number.isSafeInteger(input.version)))
      )
        throw Error();
      const { reason, nickname, key, postId, version } = input;
      keys[name] = now + ttl;
      await storage.write(index, JSON.stringify(keys));
      await storage.write(
        name,
        JSON.stringify({
          reason,
          nickname,
          key,
          postId,
          version,
          pending: input.pending === true,
        }),
      );
      return null;
    });
}

export function clearReaderDrafts(storage: Store, owner: string) {
  return serialized(async () => {
    if (!owner) throw Error('missing_reader');
    const keys: Record<string, number> = JSON.parse(
      (await storage.read(index)) ?? '{}',
    );
    for (const name of Object.keys(keys)) {
      if (!name.startsWith(index + '.' + owner + '.')) continue;
      await storage.remove(name);
      delete keys[name];
    }
    await storage.write(index, JSON.stringify(keys));
  });
}
