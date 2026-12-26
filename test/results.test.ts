import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { load, median, summarize } from '../src/results.ts';

const folder = 'results/2026-12-26';
const rows = load(folder);
const summary = summarize(rows);
const setup = (name: string) => {
  const found = summary.find((row) => row.setup === name);
  assert.ok(found, name);
  return found;
};

test('median of an odd and an even count', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 10]), 3);
});

test('node --watch before the fix catches the first save of each round only', () => {
  for (const version of ['22.24.0', '24.22.3', '26.10.0']) {
    const rounds = rows.filter((row) => row.setup === `node --watch, ${version}`);
    assert.equal(rounds.length, 3);
    for (const round of rounds) {
      const caught = round.edits.map((edit) => edit.ms !== null);
      assert.deepEqual(caught, [true, false, false, false, false]);
    }
  }
});

test('node --watch from 24.23.0 and in 26.11.1 catches every save', () => {
  for (const version of ['24.23.0', '24.24.0', '26.11.1', '26.15.1']) {
    assert.equal(setup(`node --watch, ${version}`).caught, 15);
  }
});

test('nodemon and sync+restart catch every save, tsx watch the first two of five', () => {
  for (const version of ['22.24.0', '24.24.0']) {
    assert.equal(setup(`nodemon, ${version}`).caught, 15);
    assert.equal(setup(`sync+restart, ${version}`).caught, 15);
    assert.equal(setup(`tsx watch, ${version}`).caught, 6);
  }
});

test('the synced file held the last save even when the server was stale', () => {
  for (const row of rows.filter((r) => r.round === 1)) assert.match(row.file, /v(5|12)'/);
});

test('sync+restart without an init process waits out the 10-second stop timeout', () => {
  assert.ok(setup('sync+restart, no init').min > 10_000);
  assert.ok(setup('sync+restart, init: true').max < 2000);
});

test('the README table matches the recorded run', () => {
  const readme = readFileSync('README.md', 'utf8');
  for (const row of summary) {
    assert.ok(readme.includes(`| ${row.setup} | ${row.caught} of ${row.saves} | ${row.ms} |`));
  }
});
