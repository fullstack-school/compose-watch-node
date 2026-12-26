// node scripts/report.ts <results folder>: how many saves each setup caught, and the median time to the new answer
import { load, summarize } from '../src/results.ts';

const rows = summarize(load(process.argv[2] ?? 'results/2026-12-26'));
console.log('| Setup | Saves caught | Median ms |\n|---|---|---|');
for (const row of rows) console.log(`| ${row.setup} | ${row.caught} of ${row.saves} | ${row.ms} |`);
