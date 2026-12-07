// The web server. It holds the one shared game in memory and answers three
// kinds of request:
//   GET /events   an endless stream (Server-Sent Events) down which it sends
//                 the whole game: once when a page connects and again every
//                 time the game changes.
//   POST /shake   shakes the board, which changes the game.
//   GET <file>    a file in public/. Together those files are the page.
// Every other request gets a 404.
//
// A game is everything the players share. So far that is {board}; game.js
// says what a board is.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { extname, join, relative, sep } from "node:path";
import { shake } from "./game.js";

const PUBLIC = join(import.meta.dirname, "public");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

// A server for one game of Bangle, not yet listening. `random` is the source
// of randomness for its shakes: a function like Math.random.
export function bangle(random) {
  const game = { board: shake(random) };
  const streams = new Set();  // the open /events responses, one per connected page
  const send = (stream) => stream.write(`data: ${JSON.stringify(game)}\n\n`);

  // What answers each request, keyed by its method and URL exactly as sent.
  const routes = new Map();

  routes.set("GET /events", (request, response) => {
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    streams.add(response);
    response.on("close", () => streams.delete(response));
    send(response);
  });

  routes.set("POST /shake", (request, response) => {
    game.board = shake(random);
    streams.forEach(send);
    response.writeHead(204).end();
  });

  // Every file in public/, as it was when the server started, at the URL of
  // its path within public/.
  const files = readdirSync(PUBLIC, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  for (const entry of files) {
    const file = join(entry.parentPath, entry.name);
    const type = TYPES[extname(file)];
    assert.ok(type, `${file}: no content type for that kind of file`);
    const body = readFileSync(file);
    routes.set(`GET /${relative(PUBLIC, file).split(sep).join("/")}`, (request, response) => {
      response.writeHead(200, { "Content-Type": type }).end(body);
    });
  }
  assert.ok(routes.has("GET /index.html"), "public/index.html is missing");
  routes.set("GET /", routes.get("GET /index.html"));

  const notFound = (request, response) => response.writeHead(404).end();

  return http.createServer((request, response) => {
    (routes.get(`${request.method} ${request.url}`) ?? notFound)(request, response);
  });
}
