import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { withLab } from '../../src/lab.ts';

const exists = `require('node:fs').existsSync('src/generated/schema.js')`;

for (const [dockerfile, deleted] of [
  ['Dockerfile.nonroot', false],
  ['Dockerfile.chown', true],
] as const) {
  test(`${dockerfile}: edits land, a delete ${deleted ? 'lands too' : 'is refused'}`, () =>
    withLab({ compose: 'sync', dockerfile }, async (lab) => {
      await lab.up();
      const ls = () => lab.exec('ls', '-ln', 'src', 'src/generated');
      console.log(await ls());
      await lab.watch();
      const edits = await lab.edits(2);
      console.log(await ls());
      rmSync(lab.file('src/generated/schema.js'));
      await sleep(3000);
      const still = await lab.exec('node', '-p', exists);
      console.log(
        dockerfile,
        edits.map((e) => e.ms),
        { still },
        lab.log,
      );
      assert.ok(edits.every((e) => e.ms !== null));
      assert.equal(still, String(!deleted));
      // Does the watch survive the failed delete?
      const next = await lab.edit('v9');
      console.log('edit after the delete', next.ms);
      // A folder made while watching, then a file deleted from it.
      mkdirSync(lab.file('src/later'));
      writeFileSync(lab.file('src/later/a.js'), 'export const a = 1;\n');
      await sleep(3000);
      console.log(await lab.exec('ls', '-lnR', 'src/later').catch((e) => e.message));
    }));
}
