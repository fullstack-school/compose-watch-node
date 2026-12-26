import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Options, withLab } from '../../src/lab.ts';

const inode = 'src/message.js';

async function reloads(options: Partial<Options>) {
  return withLab({ compose: 'sync', ...options }, async (lab) => {
    await lab.up();
    const before = await lab.exec('stat', '-c', '%i %U', inode);
    await lab.watch();
    const edits = await lab.edits(3);
    const after = await lab.exec('stat', '-c', '%i %U', inode);
    console.log({ options, before, after, ms: edits.map((e) => e.ms) });
    return {
      reloaded: edits.map((e) => e.ms !== null),
      before,
      after,
      file: await lab.exec('cat', inode),
    };
  });
}

// #region stale
test('Node 24.22.3 reloads on the first sync and misses the next two', async () => {
  const result = await reloads({ node: '24.22.3' });
  assert.deepEqual(result.reloaded, [true, false, false]);
  assert.match(result.file, /v3/); // the file did arrive
  assert.notEqual(result.after, result.before); // as a new file
});

test('Node 24.23.0 reloads on every sync', async () => {
  const result = await reloads({ node: '24.23.0' });
  assert.deepEqual(result.reloaded, [true, true, true]);
});
// #endregion

test('Node 22.24.0 still goes quiet after one sync', async () => {
  assert.deepEqual((await reloads({ node: '22.24.0' })).reloaded, [true, false, false]);
});

test('sync+restart reloads every time on Node 22.24.0', async () => {
  const start = 'node src/server.js';
  const result = await reloads({ node: '22.24.0', compose: 'sync-restart', start });
  assert.deepEqual(result.reloaded, [true, true, true]);
});

test('tsx without watch reloads every time under sync+restart', async () => {
  const start = 'node_modules/.bin/tsx src/server.js';
  const result = await reloads({ compose: 'sync-restart', start });
  assert.deepEqual(result.reloaded, [true, true, true]);
});
