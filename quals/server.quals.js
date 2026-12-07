// Quals for server.js. Each one starts its own server on a spare port, with a
// seeded random source, and makes the requests a page makes: GET /events for
// the stream of games and POST /shake to shake. Run all quals with:
// npm run quals

import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { test } from "node:test";
import { CUBES } from "../game.js";
import { bangle } from "../server.js";
import { seeded } from "./random.js";

const TIMEOUT = { timeout: 10_000 };  // a qual waiting for an event that never comes fails rather than hangs

// Starts a server that stops when the qual `t` ends; returns its base URL.
async function serve(t) {
  const server = bangle(seeded(1)).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

// Connects to the stream of games, as a page does. next() resolves to the
// next game the server sends.
async function connect(t, base) {
  const abort = new AbortController();
  t.after(() => abort.abort());
  const response = await fetch(`${base}/events`, { signal: abort.signal });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/event-stream\b/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let unread = "";
  return {
    async next() {
      while (!unread.includes("\n\n")) {
        const { value, done } = await reader.read();
        assert.ok(!done, "the event stream ended");
        unread += value;
      }
      const end = unread.indexOf("\n\n");
      const event = unread.slice(0, end);
      unread = unread.slice(end + 2);
      assert.match(event, /^data: [^\n]*$/, "an event is one data line");
      return JSON.parse(event.slice("data: ".length));
    },
  };
}

async function shake(base) {
  const response = await fetch(`${base}/shake`, { method: "POST" });
  assert.ok(response.ok, `POST /shake: ${response.status}`);
}

// Fails unless `game` is a game: a board of 4 rows of 4 tiles.
function assertGame(game) {
  assert.deepEqual(Object.keys(game), ["board"]);
  assert.equal(game.board.length, 4);
  for (const row of game.board) {
    assert.equal(row.length, 4);
    for (const tile of row) {
      assert.match(tile.letter, /^[A-Z]$/);
      assert.ok([0, 1, 2, 3].includes(tile.turns), `turns: ${tile.turns}`);
    }
  }
}

// The status of a request sent exactly as given: fetch() would tidy the path.
function status(base, method, path) {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(base);
    http.request({ hostname, port, method, path }, (response) => {
      response.resume();
      resolve(response.statusCode);
    }).on("error", reject).end();
  });
}

test("a page that connects is sent the board, and two pages are sent the same one", TIMEOUT, async (t) => {
  // Replicata: start the server and connect two pages.
  // Expectata: each is sent a game right away, and it is the same game.
  const base = await serve(t);
  const ursula = await connect(t, base);
  const victor = await connect(t, base);
  const seen = await ursula.next();
  assertGame(seen);
  assert.deepEqual(await victor.next(), seen);
});

test("a shake sends every connected page the same new board", TIMEOUT, async (t) => {
  // Replicata: two pages are connected; shake.
  // Expectata: both are sent the same new game, with a different board.
  const base = await serve(t);
  const ursula = await connect(t, base);
  const victor = await connect(t, base);
  const before = await ursula.next();
  await victor.next();
  await shake(base);
  const after = await ursula.next();
  assertGame(after);
  assert.notDeepEqual(after, before);
  assert.deepEqual(await victor.next(), after);
});

test("a page that connects after a shake is sent the shaken board", TIMEOUT, async (t) => {
  // Replicata: one page is connected; shake; then a second page connects.
  // Expectata: the second page's first game is the shaken one.
  const base = await serve(t);
  const ursula = await connect(t, base);
  await ursula.next();
  await shake(base);
  const shaken = await ursula.next();
  const victor = await connect(t, base);
  assert.deepEqual(await victor.next(), shaken);
});

test("no shake is missed, however fast they come", TIMEOUT, async (t) => {
  // Replicata: one page is connected; shake three times without pausing.
  // Expectata: the page is sent three new games, each different from the one
  // before, and the last is what a newly connected page is sent.
  // Resultata (PHP, b51e5eb): a waiting page missed any shake that landed in
  // the same clock second as the one before it.
  const base = await serve(t);
  const ursula = await connect(t, base);
  const games = [await ursula.next()];
  await Promise.all([shake(base), shake(base), shake(base)]);
  for (let i = 0; i < 3; i++) {
    games.push(await ursula.next());
    assert.notDeepEqual(games.at(-1), games.at(-2));
  }
  const victor = await connect(t, base);
  assert.deepEqual(await victor.next(), games.at(-1));
});

test("the page has a shake button and a text area, and everything it loads is served", TIMEOUT, async (t) => {
  // Replicata: load the page, then every stylesheet, script, and image that
  // it, its scripts, and its stylesheets name.
  // Expectata: the page is HTML with one button and one text area, and each
  // thing it loads is served with the content type of its kind.
  const base = await serve(t);
  // For each kind of file: its content type, and how it names what it loads.
  const kinds = {
    html: { type: "text/html", names: /\b(?:href|src)="([^"]+)"/g },
    css: { type: "text/css", names: /\burl\(([^)]+)\)/g },
    js: { type: "text/javascript", names: /\bfrom\s+"([^"]+)"/g },
    png: { type: "image/png", names: /(?!)/g },  // an image names nothing
  };
  const loaded = new Set();
  // Loads url and everything it names, and returns its text.
  const load = async (url) => {
    loaded.add(url);
    const kind = kinds[new URL(url).pathname.replace(/^\/$/, "/.html").split(".").at(-1)];
    assert.ok(kind, `${url}: not a kind of file the page should load`);
    const response = await fetch(url);
    assert.equal(response.status, 200, url);
    assert.ok(response.headers.get("content-type").startsWith(kind.type), `${url}: ${response.headers.get("content-type")}`);
    const text = await response.text();
    const named = [...text.matchAll(kind.names)].map(([, name]) => new URL(name, url).href);
    for (const next of named.filter((next) => !loaded.has(next))) await load(next);
    return text;
  };
  const page = await load(`${base}/`);
  assert.equal(page.match(/<textarea\b/g)?.length, 1);
  assert.equal(page.match(/<(button\b|input\s[^>]*type="button")/g)?.length, 1);
  const extensions = [...loaded].map((url) => url.split(".").at(-1));
  for (const extension of ["css", "js", "png"]) {
    assert.ok(extensions.includes(extension), `the page loads no .${extension}`);
  }
});

test("every tile a shake can show has an image", TIMEOUT, async (t) => {
  // Replicata: request the image for each letter on any cube at each of the
  // four quarter turns.
  // Expectata: every one is served as a PNG.
  const base = await serve(t);
  for (const letter of new Set(CUBES.join(""))) {
    for (const turns of [0, 1, 2, 3]) {
      const response = await fetch(`${base}/img/${turns}/${letter}.png`);
      assert.equal(response.status, 200, `${letter} at ${turns}`);
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.deepEqual([...new Uint8Array(await response.arrayBuffer()).slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    }
  }
});

test("only the page's own requests are answered, and nothing else shakes the board", TIMEOUT, async (t) => {
  // Replicata: one page is connected; then make requests no page makes: for
  // files outside public/, with the wrong method, with a query string, and
  // with a path that climbs out of public/.
  // Expectata: each is refused as 404 and the board stays as it was.
  // Resultata (PHP, b51e5eb): any request to LongPolling.php that was not
  // exactly ?inc=wait reshuffled the board.
  const base = await serve(t);
  const ursula = await connect(t, base);
  const before = await ursula.next();
  const refused = [
    ["GET", "/shake"], ["GET", "/shake?inc=return"], ["POST", "/shake?x=1"], ["PUT", "/shake"],
    ["POST", "/events"], ["GET", "/events?inc=wait"], ["POST", "/"], ["POST", "/style.css"],
    ["GET", "/server.js"], ["GET", "/game.js"], ["GET", "/main.js"], ["GET", "/package.json"],
    ["GET", "/AGENTS.md"], ["GET", "/public/index.html"], ["GET", "/img"], ["GET", "/img/"],
    ["GET", "/../server.js"], ["GET", "/img/../../server.js"], ["GET", "/%2e%2e/server.js"],
    ["GET", "/..%2fserver.js"], ["GET", "//server.js"], ["GET", "/nothing-here"],
  ];
  for (const [method, path] of refused) {
    assert.equal(await status(base, method, path), 404, `${method} ${path}`);
  }
  const victor = await connect(t, base);
  assert.deepEqual(await victor.next(), before);
});
