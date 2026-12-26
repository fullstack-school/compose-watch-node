import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');

export type Options = {
  /** A file in cases/, or 'fixed' for app/compose.yaml. */
  compose: string;
  node?: string;
  start?: string;
  dockerfile?: string;
  init?: boolean;
  dockerignore?: string;
};

export type Edit = { ms: number | null; savedAt: number; answeredAt: number | null };

/** One project copied to a temp folder, its container, and `docker compose watch` beside it. */
export class Lab {
  dir = mkdtempSync(path.join(tmpdir(), 'watch-'));
  log = '';
  watcher?: ChildProcess;
  exitCode: number | null = null;
  env: NodeJS.ProcessEnv;
  url: string;

  constructor(options: Options) {
    cpSync(path.join(root, 'app'), this.dir, { recursive: true });
    if (options.compose !== 'fixed') {
      cpSync(path.join(root, 'cases', `${options.compose}.yaml`), this.file('compose.yaml'));
    }
    if (options.dockerignore) writeFileSync(this.file('.dockerignore'), options.dockerignore);
    const port = 20000 + Math.floor(Math.random() * 20000);
    this.url = `http://127.0.0.1:${port}`;
    this.env = {
      ...process.env,
      PORT: String(port),
      NODE_VERSION: options.node ?? '24.24.0',
      START: options.start ?? 'node --watch src/server.js',
      DOCKERFILE: options.dockerfile ?? 'Dockerfile',
      INIT: String(options.init ?? true),
      COMPOSE_PROJECT_NAME: path.basename(this.dir).toLowerCase(),
    };
  }

  file(name: string) {
    return path.join(this.dir, name);
  }

  async compose(...args: string[]) {
    const { stdout } = await run('docker', ['compose', ...args], { cwd: this.dir, env: this.env });
    return stdout.trim();
  }

  exec(...args: string[]) {
    return this.compose('exec', '-T', 'api', ...args);
  }

  async up() {
    await this.compose('up', '--build', '-d', '--quiet-pull');
    if (!(await this.waitFor('v0', 20_000))) throw new Error(await this.compose('logs'));
    return this;
  }

  /** Starts `docker compose watch` and waits until it is watching, or has given up. */
  async watch(...flags: string[]) {
    const args = [...flags, 'watch', '--no-up'];
    const child = spawn('docker', ['compose', ...args], { cwd: this.dir, env: this.env });
    this.watcher = child;
    child.stdout.on('data', (chunk) => (this.log += chunk));
    child.stderr.on('data', (chunk) => (this.log += chunk));
    child.on('exit', (code) => (this.exitCode = code ?? 1));
    await this.until(() => this.log.includes('Watch enabled') || this.exitCode !== null, 15_000);
    await sleep(1500);
    return this;
  }

  async until(check: () => boolean | Promise<boolean>, timeout: number, every = 10) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await check()) return true;
      await sleep(every);
    }
    return false;
  }

  async answer(route = '/') {
    try {
      const signal = AbortSignal.timeout(1000);
      const response = await fetch(this.url + route, { signal, headers: { connection: 'close' } });
      return await response.text();
    } catch {
      return null;
    }
  }

  waitFor(text: string, timeout: number, route = '/') {
    return this.until(async () => (await this.answer(route)) === text, timeout);
  }

  // #region edit
  /** Saves a new message on the host, then asks the server until it answers with it. */
  async edit(text: string, timeout = 6000): Promise<Edit> {
    const savedAt = Date.now();
    writeFileSync(this.file('src/message.js'), `export const message = '${text}';\n`);
    const reloaded = await this.waitFor(text, timeout);
    const answeredAt = reloaded ? Date.now() : null;
    return { ms: answeredAt && answeredAt - savedAt, savedAt, answeredAt };
  }
  // #endregion

  async edits(count: number, timeout = 6000) {
    const results: Edit[] = [];
    for (let i = 1; i <= count; i++) {
      results.push(await this.edit(`v${i}`, timeout));
      await sleep(1000 + Math.random() * 500);
    }
    return results;
  }

  syncs() {
    return this.log.match(/Syncing service/g)?.length ?? 0;
  }

  read(name: string) {
    return readFileSync(this.file(name), 'utf8');
  }

  async down() {
    this.watcher?.kill('SIGINT');
    await this.compose('down', '-t', '0', '-v').catch(() => {});
    rmSync(this.dir, { recursive: true, force: true });
  }
}

/** Runs one case and always removes its container. */
export async function withLab<T>(options: Options, body: (lab: Lab) => Promise<T>) {
  const lab = new Lab(options);
  try {
    return await body(lab);
  } finally {
    await lab.down();
  }
}
