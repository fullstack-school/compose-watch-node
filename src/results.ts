import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type Trace = { ms: number | null; landed: number | null; listening: number | null };
export type Row = { setup: string; round: number; edits: Trace[]; syncs: number; file: string };

export function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length >> 1;
  const upper = sorted[middle] ?? Number.NaN;
  return sorted.length % 2 ? upper : Math.round(((sorted[middle - 1] ?? upper) + upper) / 2);
}

export function load(folder: string, prefix = ''): Row[] {
  return readdirSync(folder)
    .filter((name) => name.startsWith(prefix) && name.endsWith('.json'))
    .sort()
    .flatMap((name) => JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as Row[]);
}

export function summarize(rows: Row[]) {
  const setups = [...new Set(rows.map((row) => row.setup))];
  return setups.map((setup) => {
    const edits = rows.filter((row) => row.setup === setup).flatMap((row) => row.edits);
    const at = (key: keyof Trace) => edits.map((e) => e[key]).filter((ms) => ms !== null);
    return {
      setup,
      saves: edits.length,
      caught: at('ms').length,
      ms: median(at('ms')),
      min: Math.min(...at('ms')),
      max: Math.max(...at('ms')),
      landed: median(at('landed')),
      listening: median(at('listening')),
    };
  });
}
