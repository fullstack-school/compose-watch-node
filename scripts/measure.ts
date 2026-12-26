// node scripts/measure.ts reloaders|timed <shard> <shards>: writes results/raw/<kind>-<shard>.json
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { withLab } from '../src/lab.ts';
import { reloaders, timed } from '../src/setups.ts';

const [kind, shard, shards] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const setups = (kind === 'timed' ? timed : reloaders).filter((_, i) => i % shards === shard);
// A restart without an init process waits out Docker's 10-second stop timeout, so it gets fewer edits.
const editsFor = (init?: boolean) => (kind === 'timed' ? (init === false ? 5 : 12) : 5);
const rounds = kind === 'timed' ? 1 : 3;
const rows: object[] = [];

// Prints the time each new version of the file lands, as the container sees it.
const poll = `const fs=require('fs');let last='';setInterval(()=>{try{const t=fs.readFileSync('/app/src/message.js','utf8');
if(t!==last&&t.includes("';")){last=t;console.log(t.match(/v\\d+/)[0],Date.now())}}catch{}},5)`;

for (const setup of setups) {
  for (let round = 1; round <= rounds; round++) {
    await withLab(setup, async (lab) => {
      await lab.up();
      if (setup.watches) await lab.watch();
      const count = editsFor(setup.init);
      let landed = '';
      // sync+restart kills an exec session with the container, so only reloaders inside it are traced.
      const traced = kind === 'timed' && setup.compose !== 'sync-restart';
      if (traced) {
        const args = ['compose', 'exec', '-T', 'api', 'node', '-e', poll];
        const tracer = spawn('docker', args, { cwd: lab.dir, env: lab.env });
        tracer.stdout.on('data', (chunk) => (landed += chunk));
      }
      const edits = await lab.edits(count, kind === 'timed' ? 15_000 : 4000);
      const logs = await lab.compose('logs', '--no-log-prefix', 'api');
      const listening = [...logs.matchAll(/listening (\d+)/g)].map((m) => Number(m[1]));
      const file = await lab.exec('cat', 'src/message.js').catch(() => 'exec failed');
      const trace = edits.map((edit, i) => {
        const at = Number(landed.match(new RegExp(`v${i + 1} (\\d+)`))?.[1]) || null;
        const up = listening.findLast(
          (t) => edit.answeredAt && t <= edit.answeredAt && t >= edit.savedAt,
        );
        return {
          ms: edit.ms,
          landed: at && at - edit.savedAt,
          listening: up ? up - edit.savedAt : null,
        };
      });
      const row = { setup: setup.name, round, edits: trace, syncs: lab.syncs(), file: file.trim() };
      rows.push(row);
      console.log(
        setup.name,
        round,
        trace.map((t) => t.ms ?? 'stale').join(' '),
        `syncs=${lab.syncs()}`,
      );
    });
  }
}
mkdirSync('results/raw', { recursive: true });
writeFileSync(`results/raw/${kind}-${shard}.json`, `${JSON.stringify(rows, null, 1)}\n`);
