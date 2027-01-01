import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cacheCompleteOnly } from './cache-complete-only';

/** Minimal cache: stores whatever the read resolves to, like `unstable_cache`. */
function memoryCache<T>() {
  const store: { value?: T } = {};
  const cached = async (read: () => Promise<T>): Promise<T> => {
    if (!('value' in store)) store.value = await read();
    return store.value as T;
  };
  return { store, cached };
}

test('a complete result is cached and reused', async () => {
  const { cached } = memoryCache<string>();
  let reads = 0;
  const read = async () => {
    reads += 1;
    return 'votes';
  };
  assert.equal(await cacheCompleteOnly(read, cached), 'votes');
  assert.equal(await cacheCompleteOnly(read, cached), 'votes');
  assert.equal(reads, 1);
});

test('an incomplete result is returned but not cached', async () => {
  const { store, cached } = memoryCache<string>();
  const failing = async (onIncomplete: () => void) => {
    onIncomplete();
    return 'unavailable';
  };
  assert.equal(await cacheCompleteOnly(failing, cached), 'unavailable');
  assert.equal('value' in store, false);
  assert.equal(await cacheCompleteOnly(async () => 'votes', cached), 'votes');
});

test('other errors propagate', async () => {
  const { cached } = memoryCache<string>();
  await assert.rejects(cacheCompleteOnly(async () => { throw new Error('boom'); }, cached), /boom/);
});
