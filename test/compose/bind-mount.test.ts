import assert from 'node:assert/strict';
import { renameSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { withLab } from '../../src/lab.ts';

test('a sync rule on a bind-mounted path is skipped with a warning', () =>
  withLab({ compose: 'bind-and-sync' }, async (lab) => {
    await lab.up();
    await lab.watch();
    const edits = await lab.edits(3);
    console.log(lab.log);
    assert.match(lab.log, /also declared by a bind mount volume, this path won't be monitored!/);
    assert.equal(lab.syncs(), 0);
    assert.ok(edits.every((e) => e.ms !== null)); // the mount itself delivers the edit
  }));

test('when it is the only rule, watch exits', () =>
  withLab({ compose: 'bind-only-rule' }, async (lab) => {
    await lab.up();
    await lab.watch();
    console.log(lab.log, lab.exitCode);
    assert.notEqual(lab.exitCode, null);
    assert.match(lab.log, /none of the selected services is configured for watch/);
  }));

test('the long volume syntax is not recognised, and one save loops', () =>
  withLab({ compose: 'bind-long' }, async (lab) => {
    await lab.up();
    await lab.watch();
    await lab.edit('v1');
    await sleep(10_000);
    console.log(lab.log.slice(0, 600), { syncsIn10s: lab.syncs() });
    assert.doesNotMatch(lab.log, /won't be monitored/);
    assert.ok(lab.syncs() > 5);
  }));

for (const [node, expected] of [
  ['24.22.3', [true, false, false]],
  ['24.24.0', [true, true, true]],
] as const) {
  test(`bind mount alone, editor saves by rename, Node ${node}`, () =>
    withLab({ compose: 'bind', node }, async (lab) => {
      await lab.up();
      await sleep(1500);
      const reloaded = [];
      for (const v of ['v1', 'v2', 'v3']) {
        writeFileSync(lab.file('src/.tmp'), `export const message = '${v}';\n`);
        renameSync(lab.file('src/.tmp'), lab.file('src/message.js'));
        reloaded.push(await lab.waitFor(v, 6000));
        await sleep(1000);
      }
      console.log(node, reloaded);
      assert.deepEqual(reloaded, expected);
    }));
}
