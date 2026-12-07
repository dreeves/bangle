Danny and Bee's Boggle game, resurrected from 2009-2010

Virtually Non-virtual Boggle

## To start the dev server

1. `cd /path/to/bangle` 
2. `PORT=8000 npm start` (any free port works).
2. Open http://localhost:8000/ in two browser windows.
3. Click "Shake Board" in one window; both boards change.

- Restarts: after editing anything, including files in public/, stop the server with Ctrl-C and start it again. Each restart deals a new board.
- Node version: the command must run inside the repo directory, where .tool-versions selects Node 24; elsewhere node is version 14 and fails.
- Quals: npm run quals.

## Changelog

2026-12-07: ported from php to node. all the basic functionality from the original implemented. old code moved to tmp
