// Quals for server.js. Each one starts its own server on a spare port, with a
// seeded random source, and makes the requests a page makes: GET /events for
// the stream of games and POST /shake to shake. Run all quals with:
// npm run quals

import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { test } from "node:test";
import { bangle } from "../server.js";
import { seeded } from "./random.js";

const TIMEOUT = { timeout: 10_000 };  // a qual waiting for an event that never comes fails rather than hangs

const ROUND = 3 * 60 * 1000;  // the ms a round lasts: three minutes

// Starts a server that stops when the qual `t` ends; returns its base URL.
// `clock` tells the server the time, in ms; unless a qual passes its own, time
// stands still.
async function serve(t, clock = () => 0) {
  const server = bangle(seeded(1), clock).listen(0, "127.0.0.1");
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

// Fails unless `game` is a game: a board of 4 rows of 4 tiles, the ms left in
// its round, and the ms a round lasts.
function assertGame(game) {
  assert.deepEqual(Object.keys(game), ["board", "msLeft", "msRound"]);
  assert.equal(game.msRound, ROUND);
  assert.ok(Number.isFinite(game.msLeft) && game.msLeft <= ROUND, `msLeft: ${game.msLeft}`);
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

// For each kind of file a page loads: its content type, and how it names what
// it loads.
const KINDS = {
  html: { type: "text/html", names: /\b(?:href|src)="([^"]+)"/g },
  css: { type: "text/css", names: /\burl\(([^)]+)\)/g },
  js: { type: "text/javascript", names: /\bfrom\s+"([^"]+)"/g },
  png: { type: "image/png", names: /(?!)/g },  // an image names nothing
  svg: { type: "image/svg+xml", names: /(?!)/g },
  woff2: { type: "font/woff2", names: /(?!)/g },  // nor does a font
};

// Loads the page, then every stylesheet, script, image, and font that it, its
// scripts, and its stylesheets name. Fails unless each one comes from the
// server at `base` with the content type of its kind. Returns the page's text
// and the URLs of everything loaded.
async function loadPage(base) {
  const loaded = new Set();
  // Loads url and everything it names, and returns its text.
  const load = async (url) => {
    loaded.add(url);
    assert.equal(new URL(url).origin, base, `${url}: the page loads something from another site`);
    const kind = KINDS[new URL(url).pathname.replace(/^\/$/, "/.html").split(".").at(-1)];
    assert.ok(kind, `${url}: not a kind of file the page should load`);
    const response = await fetch(url);
    assert.equal(response.status, 200, url);
    assert.ok(response.headers.get("content-type").startsWith(kind.type), `${url}: ${response.headers.get("content-type")}`);
    const text = await response.text();
    const named = [...text.matchAll(kind.names)].map(([, name]) => new URL(name, url).href);
    for (const next of named.filter((next) => !loaded.has(next))) await load(next);
    return text;
  };
  return { page: await load(`${base}/`), loaded: [...loaded] };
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

test("the board the server starts with has three minutes on its clock", TIMEOUT, async (t) => {
  // Replicata: start the server and connect a page, with no time passing.
  // Expectata: the page is sent a game with a whole round left: the server's
  // first board is a shake like any other.
  const base = await serve(t, () => 5000);
  const game = await (await connect(t, base)).next();
  assertGame(game);
  assert.equal(game.msLeft, ROUND);
});

test("a shake puts three minutes on the clock, for every connected page", TIMEOUT, async (t) => {
  // Replicata: two pages are connected; 50 seconds pass; shake.
  // Expectata: both are sent the same game, with a whole round left.
  let now = 1000;
  const base = await serve(t, () => now);
  const ursula = await connect(t, base);
  const victor = await connect(t, base);
  await ursula.next();
  await victor.next();
  now += 50_000;
  await shake(base);
  const shaken = await ursula.next();
  assertGame(shaken);
  assert.equal(shaken.msLeft, ROUND);
  assert.deepEqual(await victor.next(), shaken);
});

test("a page that connects during a round is told how much of it is left", TIMEOUT, async (t) => {
  // Replicata: one page is connected; shake; 61.5 seconds pass; a second page
  // connects.
  // Expectata: the second page is sent the shaken board with 118.5 seconds
  // left.
  let now = 1000;
  const base = await serve(t, () => now);
  const ursula = await connect(t, base);
  await ursula.next();
  await shake(base);
  const shaken = await ursula.next();
  now += 61_500;
  const late = await (await connect(t, base)).next();
  assertGame(late);
  assert.deepEqual(late.board, shaken.board);
  assert.equal(late.msLeft, ROUND - 61_500);
});

test("a shake during a round starts the three minutes over", TIMEOUT, async (t) => {
  // Replicata: one page is connected; shake; 100 seconds pass; shake again.
  // Expectata: the page is sent a new board with a whole round left, not the
  // 80 seconds the round before had left.
  let now = 1000;
  const base = await serve(t, () => now);
  const ursula = await connect(t, base);
  await ursula.next();
  await shake(base);
  const first = await ursula.next();
  now += 100_000;
  await shake(base);
  const second = await ursula.next();
  assertGame(second);
  assert.notDeepEqual(second.board, first.board);
  assert.equal(second.msLeft, ROUND);
});

test("when the time runs out the board stays, and the clock says how long ago that was", TIMEOUT, async (t) => {
  // Replicata: one page is connected; shake; 200 seconds pass, which is 20
  // more than a round; a second page connects.
  // Expectata: the second page is sent the same board, not a cleared or a new
  // one, with -20 seconds left: the round ended 20 seconds ago.
  let now = 1000;
  const base = await serve(t, () => now);
  const ursula = await connect(t, base);
  await ursula.next();
  await shake(base);
  const shaken = await ursula.next();
  now += 200_000;
  const late = await (await connect(t, base)).next();
  assertGame(late);
  assert.deepEqual(late.board, shaken.board);
  assert.equal(late.msLeft, -20_000);
});

test("the server refuses a clock that does not tell the time", () => {
  // Replicata: make a server whose clock gives something other than a number
  // of ms, or make one with no clock.
  // Expectata: it throws, instead of sending pages a time left that is not a
  // number.
  for (const clock of [() => NaN, () => Infinity, () => "noon", () => undefined, undefined]) {
    assert.throws(() => bangle(seeded(1), clock), `clock: ${clock}`);
  }
});

test("the page shows the time left in one place, marked as a timer", TIMEOUT, async (t) => {
  // Replicata: load the page.
  // Expectata: exactly one element with the timer role, which is what tells
  // a screen reader that its text is a clock counting.
  const page = await (await fetch(`${await serve(t)}/`)).text();
  assert.equal(page.match(/\brole="timer"/g)?.length, 1);
});

test("the page has a shake button and a text area, and everything it loads is served", TIMEOUT, async (t) => {
  // Replicata: load the page, then every stylesheet, script, image, and font
  // that it, its scripts, and its stylesheets name.
  // Expectata: the page is HTML with one button and one text area, and each
  // thing it loads is served by this server, never by another site, with the
  // content type of its kind.
  const { page, loaded } = await loadPage(await serve(t));
  assert.equal(page.match(/<textarea\b/g)?.length, 1);
  assert.equal(page.match(/<(button\b|input\s[^>]*type="button")/g)?.length, 1);
  const extensions = loaded.map((url) => url.split(".").at(-1));
  for (const extension of ["css", "js", "svg", "woff2"]) {
    assert.ok(extensions.includes(extension), `the page loads no .${extension}`);
  }
});

test("each font the page loads is served with its license beside it", TIMEOUT, async (t) => {
  // Replicata: load the page and everything it names; then, for each font
  // among them, ask for the text file of the same name ending -OFL.txt.
  // Expectata: each is served as plain text and is the font's copyright
  // notice followed by the SIL Open Font License, which lets the fonts be
  // passed on only with that notice and license.
  const { loaded } = await loadPage(await serve(t));
  const fonts = loaded.filter((url) => url.endsWith(".woff2"));
  assert.ok(fonts.length > 0, "the page loads no fonts");
  for (const font of fonts) {
    const license = font.replace(/\.woff2$/, "-OFL.txt");
    const response = await fetch(license);
    assert.equal(response.status, 200, license);
    assert.match(response.headers.get("content-type"), /^text\/plain\b/, license);
    assert.match(await response.text(), /^Copyright\b.*\bSIL OPEN FONT LICENSE Version 1\.1\b/s, license);
  }
});

test("the page is dark, whatever the device is set to", TIMEOUT, async (t) => {
  // Replicata: load the page.
  // Expectata: it tells the browser that dark is its one color scheme, so
  // that the parts of the page the browser draws itself (scroll bars, say)
  // are dark too, on a device set to light as on one set to dark.
  const page = await (await fetch(`${await serve(t)}/`)).text();
  const schemes = page.match(/<meta\s[^>]*\bname="color-scheme"[^>]*>/g) ?? [];
  assert.equal(schemes.length, 1, `color-scheme tags: ${schemes}`);
  assert.match(schemes[0], /\bcontent="dark"/);
});

test("the page has one heading, and it reads as the page's title does", TIMEOUT, async (t) => {
  // Replicata: load the page.
  // Expectata: one <h1>, with the same text as the <title>: the game's name,
  // written out once for the browser's tab and once for the page.
  const page = await (await fetch(`${await serve(t)}/`)).text();
  const title = page.match(/<title>([^<]+)<\/title>/);
  assert.ok(title, "the page has no title");
  const headings = [...page.matchAll(/<h1\b[^>]*>([^<]*)<\/h1>/g)];
  assert.equal(headings.length, 1, `headings: ${headings.map(([heading]) => heading)}`);
  assert.equal(headings[0][1], title[1]);
});

test("the page's icons are a self-contained SVG and a PNG for browsers that want one", TIMEOUT, async (t) => {
  // Replicata: load the page, then each icon its <link rel="icon"> tags name.
  // Expectata: two icons, each served as the type its link claims. One is an
  // SVG image that refers to no other file and draws no text, because a
  // browser drawing a tab's icon fetches nothing more, and text would come
  // out in whatever fonts the viewer has installed. The other is a PNG,
  // square, of the size its link claims.
  // Resultata (36c6524): no icon, so every page load logged a 404 for
  // /favicon.ico.
  const base = await serve(t);
  const page = await (await fetch(`${base}/`)).text();
  const links = page.match(/<link\s[^>]*\brel="icon"[^>]*>/g) ?? [];
  assert.equal(links.length, 2, `icon links: ${links}`);
  const icons = {};  // content type -> the link that names the icon and the icon's bytes
  for (const link of links) {
    const href = link.match(/\bhref="([^"]+)"/);
    const type = link.match(/\btype="([^"]+)"/);
    assert.ok(href && type, `an icon link needs an href and a type: ${link}`);
    const response = await fetch(new URL(href[1], `${base}/`));
    assert.equal(response.status, 200, href[1]);
    assert.equal(response.headers.get("content-type"), type[1], href[1]);
    icons[type[1]] = { link, bytes: Buffer.from(await response.arrayBuffer()) };
  }
  assert.deepEqual(Object.keys(icons).sort(), ["image/png", "image/svg+xml"]);

  const svg = icons["image/svg+xml"].bytes.toString();
  assert.match(svg, /^<svg\s[^>]*\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(svg, /<(text|image|style|script)\b/);
  const references = [...svg.matchAll(/\bhref="([^"]*)"/g), ...svg.matchAll(/\burl\(["']?([^)"']*)/g)];
  for (const [, reference] of references) {
    assert.ok(reference.startsWith("#"), `refers outside itself: ${reference}`);
  }

  const png = icons["image/png"];
  assert.deepEqual([...png.bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const [width, height] = [png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)];  // from the PNG's header
  assert.equal(width, height);
  assert.match(png.link, new RegExp(`\\bsizes="${width}x${height}"`));
});

test("the SVG icon is drawn in the page's colors", TIMEOUT, async (t) => {
  // Replicata: load the page, its stylesheet, and its SVG icon.
  // Expectata: every fill and stroke in the icon is one of the colors the
  // stylesheet names (its custom properties), written the same way.
  // Resultata (the Art Deco theme, 2026-12-07): the page went gold on near
  // black while the icon kept the cream, brown, and orange of the old tiles.
  const base = await serve(t);
  const page = await (await fetch(`${base}/`)).text();
  const href = (link) => new URL(page.match(link)[1], `${base}/`);
  const sheet = await (await fetch(href(/<link\s[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/))).text();
  const icon = await (await fetch(href(/<link\s[^>]*\brel="icon"[^>]*\bhref="([^"]+\.svg)"/))).text();
  const named = [...sheet.matchAll(/--[\w-]+:\s*(#[0-9A-Fa-f]{6})\s*;/g)].map(([, color]) => color);
  const drawn = [...icon.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map(([, paint]) => paint).filter((paint) => paint !== "none");
  assert.ok(drawn.length > 0, "the icon has no fills or strokes");
  for (const color of drawn) {
    assert.ok(named.includes(color), `${color} is not one of the stylesheet's colors: ${named}`);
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
