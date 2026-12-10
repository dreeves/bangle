// Quals for what the page shows while the game server is unreachable.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { shake } from "../game.js";
import { boardHtml } from "../public/board.js";
import { seeded } from "./random.js";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

// Load the actual page script afresh with stand-ins for its browser objects.
async function page(t) {
  const elements = {
    board: {}, tiles: { innerHTML: "" }, status: { textContent: "waiting" },
    shake: { disabled: true }, words: { value: "private words" },
  };
  let stream;
  globalThis.document = { getElementById: (id) => elements[id] };
  globalThis.EventSource = class {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 2;
    constructor() { stream = this; }
  };
  await import(`../public/client.js?qual=${encodeURIComponent(t.name)}`);
  const random = seeded(1);
  return {
    ...elements,
    receive() {
      const board = shake(random);
      stream.readyState = EventSource.OPEN;
      stream.onmessage({ data: JSON.stringify({ board }), target: stream });
      return boardHtml(board);
    },
    disconnect(state) {
      stream.readyState = state;
      stream.onerror?.({ target: stream });
    },
  };
}

test("even before the page script loads, the empty board has a notice and shaking is disabled", () => {
  // Replicata: load the HTML but no script or board.
  // Expectata: a readable notice and an unavailable Shake Board control.
  // Resultata: the frame was empty and Shake Board appeared usable.
  const notice = html.match(/<[^>]*\bid="status"[^>]*>([^<]*)<\//);
  assert.ok(notice?.[1].trim(), "the HTML has no status text");
  assert.match(notice[0], /\brole="status"|\baria-live="(?:assertive|polite)"/);
  assert.match(html.match(/<[^>]*\bid="shake"[^>]*>/)[0], /\bdisabled\b/);
});

test("the first connection failure tells the player whether the stream can retry", async (t) => {
  // Replicata: fail the first connection, first temporarily, then permanently.
  // Expectata: each failure has a notice reflecting its different recovery path.
  // Resultata: neither failure was visible on the page.
  const p = await page(t);
  const waiting = p.status.textContent;
  p.disconnect(EventSource.CONNECTING);
  const retrying = p.status.textContent;
  assert.ok(retrying.trim());
  assert.notEqual(retrying, waiting);
  p.disconnect(EventSource.CLOSED);
  assert.ok(p.status.textContent.trim());
  assert.notEqual(p.status.textContent, retrying);
  assert.equal(p.shake.disabled, true);
});

test("loss of the stream keeps the board and words until a fresh board arrives", async (t) => {
  // Replicata: receive a board, lose the stream, then receive the next board.
  // Expectata: keep the old tiles and words, with a notice and shaking disabled
  // during the outage. Restore play when the new board arrives.
  // Resultata: a stale board looked live and the button remained enabled.
  const p = await page(t);
  const first = p.receive();
  assert.equal(p.tiles.innerHTML, first);
  assert.equal(p.status.textContent, "");
  assert.equal(p.shake.disabled, false);
  p.disconnect(EventSource.CONNECTING);
  assert.equal(p.tiles.innerHTML, first);
  assert.ok(p.status.textContent.trim());
  assert.equal(p.shake.disabled, true);
  assert.equal(p.words.value, "private words");
  const next = p.receive();
  assert.equal(p.tiles.innerHTML, next);
  assert.equal(p.status.textContent, "");
  assert.equal(p.shake.disabled, false);
  assert.equal(p.words.value, "private words");
});

for (const [failure, respond] of [
  ["a network failure", () => Promise.reject(new TypeError("network error"))],
  ["an HTTP error", () => Promise.resolve(new Response(null, { status: 503 }))],
]) {
  test(`a shake with ${failure} shows a notice and can be tried again`, async (t) => {
    // Replicata: click Shake Board on a healthy stream, fail its POST, then retry.
    // Expectata: show a notice, keep the board, and send exactly one POST per click.
    // Resultata: the rejected click handler left no feedback on the page.
    const p = await page(t);
    const board = p.receive();
    const fetch = t.mock.method(globalThis, "fetch", respond);
    t.mock.method(console, "error", () => {});
    await p.shake.onclick();
    assert.ok(p.status.textContent.trim());
    assert.equal(p.tiles.innerHTML, board);
    assert.equal(p.shake.disabled, false);
    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(fetch.mock.calls[0].arguments, ["shake", { method: "POST" }]);
    fetch.mock.mockImplementation(async () => new Response(null, { status: 204 }));
    await p.shake.onclick();
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(p.status.textContent, "");
  });
}

test("a pending shake cannot replace the connection notice after the stream drops", async (t) => {
  // Replicata: click Shake Board, disconnect the stream, then fail the pending POST.
  // Expectata: preserve the connection notice and keep shaking disabled.
  // Resultata: neither failure reached the page.
  const p = await page(t);
  p.receive();
  const pending = Promise.withResolvers();
  t.mock.method(globalThis, "fetch", () => pending.promise);
  t.mock.method(console, "error", () => {});
  const clicked = p.shake.onclick();
  p.disconnect(EventSource.CONNECTING);
  const notice = p.status.textContent;
  assert.ok(notice.trim());
  pending.reject(new TypeError("network error"));
  await clicked;
  assert.equal(p.status.textContent, notice);
  assert.equal(p.shake.disabled, true);
});
