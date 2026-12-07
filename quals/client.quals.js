// Quals for what the page shows while the game server is unreachable.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ROUND, shake } from "../game.js";
import { boardHtml } from "../public/board.js";
import { WAVES } from "../public/sound.js";
import { drained, reads } from "../public/timer.js";
import { seeded } from "./random.js";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const RATE = 8000;  // the samples a second that the stand-in for the browser's audio plays

// Load the actual page script afresh with stand-ins for its browser objects.
async function page(t) {
  const elements = {
    board: { style: { setProperty(name, value) { this[name] = value; } } },
    tiles: { innerHTML: "" }, status: { textContent: "waiting" },
    shake: { disabled: true }, words: { value: "private words" },
    time: { textContent: "" }, arc: { style: {} },
  };
  let stream;
  globalThis.document = { getElementById: (id) => elements[id] };
  globalThis.EventSource = class {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 2;
    constructor() { stream = this; }
  };

  // The page's clock stands still unless the qual lets time pass.
  let now = 0;
  t.mock.method(performance, "now", () => now);

  // The calls the page has asked for at the browser's next frame, by the id
  // requestAnimationFrame gave each.
  const frames = new Map();
  let asked = 0;  // how many frames the page has asked for so far
  globalThis.requestAnimationFrame = (draw) => {
    frames.set(++asked, draw);
    return asked;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);

  // Audio, as a browser has it for a page whose player has done nothing yet:
  // the audio clock stands still and resume() is left waiting, until a
  // resume() that comes after the player's first gesture.
  let gestured = false;
  const running = Promise.withResolvers();
  const sounds = [];  // each sound put on the audio clock: {at, length}, due at `at` seconds on that clock and `length` samples long
  const listeners = {};
  globalThis.addEventListener = (type, listener) => (listeners[type] ??= []).push(listener);
  globalThis.AudioContext = class {
    sampleRate = RATE;
    currentTime = 0;
    destination = {};
    createBuffer(channels, length) { return { length, copyToChannel() {} }; }
    resume() {
      if (gestured) running.resolve();
      return running.promise;
    }
  };
  globalThis.GainNode = class {
    connect() {}
    disconnect() {}
  };
  globalThis.AudioBufferSourceNode = class {
    constructor(audio, { buffer }) { this.length = buffer.length; }
    connect() {}
    start(at) { sounds.push({ at, length: this.length }); }
  };

  await import(`../public/client.js?qual=${encodeURIComponent(t.name)}`);
  const random = seeded(1);
  return {
    ...elements, frames, sounds,
    receive(msLeft = ROUND) {
      const board = shake(random);
      stream.readyState = EventSource.OPEN;
      stream.onmessage({ data: JSON.stringify({ board, msLeft, msRound: ROUND }), target: stream });
      return boardHtml(board);
    },
    disconnect(state) {
      stream.readyState = state;
      stream.onerror?.({ target: stream });
    },
    // Lets ms pass, then has the browser draw a frame.
    pass(ms) {
      now += ms;
      const due = [...frames.values()];
      frames.clear();
      for (const draw of due) draw();
    },
    // The player's first gesture in the page (a DOM event's type), and
    // whatever was waiting on it.
    async gesture(type) {
      gestured = true;
      for (const listener of listeners[type]) listener();
      await new Promise(setImmediate);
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

// Quals for the round's timer on the page: the dial and the sounds.

// What the dial says: its digits, how far its arc has drained, and the ms left
// that the tiles' alarm goes by.
const dial = (p) => [p.time.textContent, p.arc.style.strokeDashoffset, p.board.style["--ms-left"]];

test("a game that arrives sets the dial to its time left, and the dial counts down from there", async (t) => {
  // Replicata: receive a game with 83 seconds left, then let a second pass.
  // Expectata: the dial says 83 seconds left, then 82.
  // Resultata: with only main's side of a rebase conflict in the page's
  // message handler, the dial stayed blank.
  const p = await page(t);
  p.receive(83_000);
  assert.deepEqual(dial(p), [reads(83_000), drained(83_000, ROUND), 83_000]);
  p.pass(1000);
  assert.deepEqual(dial(p), [reads(82_000), drained(82_000, ROUND), 82_000]);
});

test("each game that arrives takes the dial over from the one before", async (t) => {
  // Replicata: receive a game with 83 seconds left, then one with 20.
  // Expectata: the dial says 20 seconds left, and the page waits on one frame.
  // Resultata: without the handler's cancelAnimationFrame, each game adds
  // another draw to every frame from then on.
  const p = await page(t);
  p.receive(83_000);
  p.receive(20_000);
  assert.deepEqual(dial(p), [reads(20_000), drained(20_000, ROUND), 20_000]);
  assert.equal(p.frames.size, 1);
  p.pass(1000);
  assert.deepEqual(dial(p), [reads(19_000), drained(19_000, ROUND), 19_000]);
  assert.equal(p.frames.size, 1);
});

for (const gesture of ["pointerdown", "keydown"]) {
  test(`a round's sounds wait for the player's first ${gesture}, then come when they are due`, async (t) => {
    // Replicata: receive a game with 2.5 seconds left, then make the gesture.
    // Expectata: nothing is put on the audio clock before the gesture. After
    // it: a tick at each whole second left and a ding when the time runs out.
    // Resultata: with only main's side of a rebase conflict in the page's
    // message handler, the page stayed silent.
    const p = await page(t);
    p.receive(2500);
    await new Promise(setImmediate);
    assert.deepEqual(p.sounds, []);
    await p.gesture(gesture);
    const [tick, ding] = [WAVES.tick(RATE).length, WAVES.ding(RATE).length];
    assert.deepEqual(
      p.sounds.toSorted((a, b) => a.at - b.at),
      [{ at: 0.5, length: tick }, { at: 1.5, length: tick }, { at: 2.5, length: ding }],
    );
  });
}
