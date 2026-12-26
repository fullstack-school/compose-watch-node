import type { Options } from './lab.ts';

export type Setup = Options & { name: string; watches: boolean };

const node = 'node --watch src/server.js';
const bin = (name: string) => `node_modules/.bin/${name} src/server.js`;

/** Every Node version and reloader whose five edits are counted. */
export const reloaders: Setup[] = [
  ...['22.24.0', '24.22.3', '24.23.0', '24.24.0', '26.10.0', '26.11.1', '26.15.1'].map(
    (version) => ({
      name: `node --watch, ${version}`,
      compose: 'sync',
      node: version,
      start: node,
      watches: true,
    }),
  ),
  ...['22.24.0', '24.24.0'].flatMap((version) => [
    {
      name: `node --watch-path=src, ${version}`,
      compose: 'sync',
      node: version,
      start: 'node --watch-path=src src/server.js',
      watches: true,
    },
    {
      name: `nodemon, ${version}`,
      compose: 'sync',
      node: version,
      start: bin('nodemon'),
      watches: true,
    },
    {
      name: `tsx watch, ${version}`,
      compose: 'sync',
      node: version,
      start: 'node_modules/.bin/tsx watch src/server.js',
      watches: true,
    },
    {
      name: `sync+restart, ${version}`,
      compose: 'sync-restart',
      node: version,
      start: 'node src/server.js',
      watches: true,
    },
  ]),
];

/** The setups whose save-to-answer time is measured. */
export const timed: Setup[] = [
  { name: 'bind mount, node --watch', compose: 'bind', start: node, watches: false },
  { name: 'sync, node --watch', compose: 'sync', start: node, watches: true },
  { name: 'sync, nodemon', compose: 'sync', start: bin('nodemon'), watches: true },
  {
    name: 'sync+restart, init: true',
    compose: 'sync-restart',
    start: 'node src/server.js',
    watches: true,
  },
  {
    name: 'sync+restart, no init',
    compose: 'sync-restart',
    start: 'node src/server.js',
    init: false,
    watches: true,
  },
];
