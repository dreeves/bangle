Danny and Bee's Boggle game, resurrected from 2009-2010

Virtually Non-virtual Boggle

Amazingly, the original still works at http://yootl.es/boggle

## Possible Next Tasks

(see gissues)


## Dev server

1. `cd /path/to/bangle` 
2. `PORT=8000 npm start` (any free port works)
3. Open http://localhost:8000/ in multiple browser windows
4. Click "Shake Board" and every connected browser sees exactly the same thing
5. Run quals with `npm run quals`

Note the server doesn't currently restart itself. Do Ctrl-C and restart it after
any changes.

Node version: Run `npm start` inside the repo directory where .tool-versions 
selects Node 24.

## Changelog

2026-12-07: Much prettier.
2026-12-07: Ported from PHP to Node. All the basic functionality from the original implemented. Old code moved to tmp.
2009-2010: Initial version in PHP.