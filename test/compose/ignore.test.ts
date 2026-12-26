import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { withLab } from '../../src/lab.ts';

for (const [compose, synced] of [
  ['ignore-from-root', true],
  ['ignore-from-path', false],
] as const) {
  test(`${compose}: generated/schema.js ${synced ? 'still syncs' : 'stays out'}`, () =>
    withLab({ compose }, async (lab) => {
      await lab.up();
      await lab.watch();
      writeFileSync(lab.file('src/generated/schema.js'), "export const schema = 'v1';\n");
      await sleep(3000);
      const file = await lab.exec('cat', 'src/generated/schema.js');
      console.log(compose, file, lab.syncs());
      assert.equal(file.includes('v1'), synced);
      assert.equal((await lab.edit('v1')).ms !== null, true); // the rest of src/ still syncs
    }));
}

// #region dockerignore
test('*.md in .dockerignore keeps an edited prompt out, and watch says nothing', () =>
  withLab(
    { compose: 'sync', dockerignore: 'node_modules\nwith-nanoid\n**/*.md\n' },
    async (lab) => {
      await lab.up();
      await lab.watch();
      writeFileSync(lab.file('src/prompts/system.md'), 'You are a support assistant. v1\n');
      await sleep(3000);
      assert.equal(await lab.answer('/prompt'), 'missing');
      assert.equal(lab.syncs(), 0);
      assert.doesNotMatch(lab.log, /system\.md/);
    },
  ));
// #endregion

test('--verbose names the ignored file', () =>
  withLab(
    { compose: 'sync', dockerignore: 'node_modules\nwith-nanoid\n**/*.md\n' },
    async (lab) => {
      await lab.up();
      await lab.watch('--verbose');
      writeFileSync(lab.file('src/prompts/system.md'), 'You are a support assistant. v1\n');
      await sleep(3000);
      const lines = lab.log.split('\n').filter((line) => line.includes('system.md'));
      console.log(lines);
      assert.ok(lines.some((line) => line.includes('is matching ignore pattern')));
    },
  ));

test('an exception after *.md lets the prompt through again', () => {
  const dockerignore = 'node_modules\nwith-nanoid\n**/*.md\n!src/prompts/**\n';
  return withLab({ compose: 'sync', dockerignore }, async (lab) => {
    await lab.up();
    assert.match((await lab.answer('/prompt')) ?? '', /v0/); // the image has it too
    await lab.watch();
    writeFileSync(lab.file('src/prompts/system.md'), 'You are a support assistant. v1\n');
    assert.ok(await lab.waitFor('You are a support assistant. v1\n', 4000, '/prompt'));
  });
});
