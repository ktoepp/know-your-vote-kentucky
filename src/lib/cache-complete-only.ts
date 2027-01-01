/** Carries a degraded result out of a cached function without letting the cache store it. */
class IncompleteResult<T> extends Error {
  constructor(readonly value: T) {
    super('Incomplete read; not cached');
  }
}

/**
 * Run `read` through `cached` (e.g. an `unstable_cache` wrapper), but never store a result whose
 * underlying queries failed: a timeout must not become an hour of "no votes". The caller still
 * gets the degraded result for this request.
 */
export async function cacheCompleteOnly<T>(
  read: (onIncomplete: () => void) => Promise<T>,
  cached: (read: () => Promise<T>) => Promise<T>,
): Promise<T> {
  try {
    return await cached(async () => {
      let complete = true;
      const value = await read(() => {
        complete = false;
      });
      if (!complete) throw new IncompleteResult(value);
      return value;
    });
  } catch (err) {
    if (err instanceof IncompleteResult) return err.value as T;
    throw err;
  }
}
