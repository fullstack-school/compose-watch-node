# compose-watch-node

[![ci](https://github.com/fullstack-school/compose-watch-node/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/compose-watch-node/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/docker-compose-watch/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/compose-watch-node)

A small Node API under `docker compose watch`, with five ways the setup goes quiet, each reproduced and fixed as a test on real Docker Compose 5.8.1.

```console
$ npm run report
| Setup | Saves caught | Median ms |
|---|---|---|
| node --watch, 22.24.0 | 3 of 15 | 750 |
| node --watch, 24.22.3 | 3 of 15 | 765 |
| sync+restart, 22.24.0 | 15 of 15 | 805 |
| node --watch-path=src, 24.24.0 | 15 of 15 | 753 |
| nodemon, 24.24.0 | 15 of 15 | 588 |
| tsx watch, 24.24.0 | 6 of 15 | 688 |
| sync+restart, 24.24.0 | 15 of 15 | 720 |
| node --watch, 24.23.0 | 15 of 15 | 755 |
| node --watch, 24.24.0 | 15 of 15 | 777 |
| node --watch, 26.10.0 | 3 of 15 | 763 |
| node --watch, 26.11.1 | 15 of 15 | 810 |
| node --watch, 26.15.1 | 15 of 15 | 756 |
| node --watch-path=src, 22.24.0 | 3 of 15 | 772 |
| nodemon, 22.24.0 | 15 of 15 | 559 |
| tsx watch, 22.24.0 | 6 of 15 | 689 |
| bind mount, node --watch | 12 of 12 | 275 |
| sync, node --watch | 12 of 12 | 778 |
| sync, nodemon | 12 of 12 | 587 |
| sync+restart, init: true | 12 of 12 | 830 |
| sync+restart, no init | 5 of 5 | 10919 |
```

## What it shows

Measured on 26 December 2026 on GitHub's `ubuntu-24.04` runners in [compose run 51925842040](https://github.com/fullstack-school/compose-watch-node/actions/runs/51925842040). The article is [Docker Compose watch synced the file, but Node never reloaded](https://fullstack.school/docker-compose-watch/).

- A sync replaces the file, so its inode changes. `node --watch` before Node 24.23.0 and 26.11.0 reloads on the first save and misses the rest. Node 22.24.0 still does.
- `sync+restart` catches every save on any Node version, but with no init process each save takes over 10 seconds.
- A non-root container that doesn't own its source folder takes edits and refuses deletes.

## Run it

`npm test` checks the recorded results and needs no Docker:

<!-- run -->
```console
$ npm install
…
$ npm test
…
ℹ fail 0
…
```

To reproduce the failures, have Docker running with Compose 5.8.1, then `npm run test:compose`. To try the working setup by hand:

```bash
cd app && docker compose up --watch
```

## Use it in your project

Copy this into your `compose.yaml`, change the paths, and pin Node 24.23.0 or later:

<!-- include: app/compose.yaml#fixed -->
```yaml
services:
  api:
    build: .
    init: true
    command: node --watch src/server.js
    ports: ["${PORT:-3000}:3000"]
    develop:
      watch:
        - action: sync
          path: ./src
          target: /app/src
          ignore:
            - generated/
        - action: rebuild
          path: package.json
        - action: rebuild
          path: package-lock.json
```

On Node 22, use `command: node src/server.js` with `action: sync+restart`, and keep `init: true`.

## How it works

| File | What it does |
|---|---|
| `app/` | The API, its Dockerfile and the working `compose.yaml` |
| `cases/` | One Compose file per failure or fix |
| `src/lab.ts` | Copies the app to a temp folder, starts it with one of those files, saves a file and asks the server |
| `src/setups.ts` | Every Node version and reloader that gets measured |
| `test/compose/` | The five failures and their fixes, on real Compose |
| `scripts/measure.ts` | Counts the saves each reloader catches and times them |
| `results/2026-12-26/` | The recorded run |

## What the tests prove

- `test/compose/node-watch.test.ts`: Node 24.22.3 and 22.24.0 miss the second and third save, and Node 24.23.0 catches all three. The synced file has a new inode. Plain `tsx` under `sync+restart` catches all three.
- `test/compose/bind-mount.test.ts`: a `sync` rule on a bind-mounted path is skipped with a warning, watch exits when it was the only rule, and the long volume syntax loops ([docker/compose#14654](https://github.com/docker/compose/issues/14654)).
- `test/compose/ignore.test.ts`: an `ignore` pattern written from the project root matches nothing, and a `.dockerignore` pattern stops a sync with no message until an exception follows it.
- `test/compose/non-root.test.ts`: with root-owned source, an edit lands and a delete fails. With `COPY --chown`, both land.
- `test/compose/package-json.test.ts`: syncing `package.json` leaves the module missing, and `rebuild` installs it.

## Limits

GitHub's Linux runners only: Docker Desktop on macOS and Windows passes file events through a virtual machine, and its times will differ. The app has two source files, so its restart is as fast as a restart gets. The cause of `tsx watch` going quiet wasn't traced.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/compose-watch-node/issues).
