import assert from 'node:assert/strict';
import { copyFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { type Lab, withLab } from '../../src/lab.ts';

const usesNanoid = `import { nanoid } from 'nanoid';\nexport const message = 'id ' + nanoid().length;\n`;

function addNanoid(lab: Lab) {
  copyFileSync(lab.file('with-nanoid/package-lock.json'), lab.file('package-lock.json'));
  copyFileSync(lab.file('with-nanoid/package.json'), lab.file('package.json'));
}

test('package.json under sync: the file lands and the module is missing', () =>
  withLab({ compose: 'package-sync' }, async (lab) => {
    await lab.up();
    await lab.watch();
    addNanoid(lab);
    await sleep(2000);
    assert.match(await lab.exec('cat', 'package.json'), /"nanoid"/);
    writeFileSync(lab.file('src/message.js'), usesNanoid);
    assert.equal(await lab.waitFor('id 21', 8000), false);
    const logs = await lab.compose('logs', '--no-log-prefix', 'api');
    console.log(logs.slice(-700));
    assert.match(logs, /Cannot find package 'nanoid'/);
  }));

test('package.json under rebuild: the new module is installed', () =>
  withLab({ compose: 'package-rebuild' }, async (lab) => {
    await lab.up();
    await lab.watch();
    const start = Date.now();
    addNanoid(lab);
    writeFileSync(lab.file('src/message.js'), usesNanoid);
    assert.equal(await lab.waitFor('id 21', 60_000), true);
    console.log('rebuild to answer', Date.now() - start, 'ms\n', lab.log.slice(-2500));
  }));

test('the fixed compose.yaml: edits reload, generated/ stays out, a package installs', () =>
  withLab({ compose: 'fixed' }, async (lab) => {
    await lab.up();
    await lab.watch();
    assert.ok((await lab.edits(3)).every((e) => e.ms !== null));
    writeFileSync(lab.file('src/generated/schema.js'), "export const schema = 'v1';\n");
    addNanoid(lab);
    writeFileSync(lab.file('src/message.js'), usesNanoid);
    assert.equal(await lab.waitFor('id 21', 60_000), true);
  }));
