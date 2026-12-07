// Quals for public/timer.js, which works out what the page's timer shows and
// when it sounds from the ms left in the round. Run all quals with:
// npm run quals

import assert from "node:assert/strict";
import { test } from "node:test";
import { beats, drained, reads } from "../public/timer.js";

const ROUND = 3 * 60 * 1000;

test("the timer reads minutes and seconds, counting a started second as a whole one", () => {
  // Replicata: ask what the timer reads at various ms left.
  // Expectata: m:ss, rounded up to the second, so that it reads 3:00 for the
  // round's first second and 0:00 only once no time is left; and 0:00 from
  // then on, however long ago the time ran out.
  const cases = [
    [180_000, "3:00"], [179_001, "3:00"], [179_000, "2:59"], [120_000, "2:00"], [60_001, "1:01"],
    [60_000, "1:00"], [59_999, "1:00"], [10_000, "0:10"], [9_999, "0:10"], [1000, "0:01"], [1, "0:01"],
    [0.25, "0:01"], [0, "0:00"], [-1, "0:00"], [-999_999, "0:00"],
  ];
  for (const [msLeft, shown] of cases) assert.equal(reads(msLeft), shown, `msLeft: ${msLeft}`);
});

test("the timer's ring drains evenly over the round, and no further", () => {
  // Replicata: ask how much of the round has drained at various ms left.
  // Expectata: 0 with the whole round left, 1 with none, in proportion
  // between, and still 1 after the time has run out.
  assert.equal(drained(ROUND, ROUND), 0);
  assert.equal(drained(ROUND * 3 / 4, ROUND), 0.25);
  assert.equal(drained(ROUND / 2, ROUND), 0.5);
  assert.equal(drained(0, ROUND), 1);
  assert.equal(drained(-20_000, ROUND), 1);
  assert.equal(drained(30_000, 60_000), 0.5);
});

test("the sounds still to come are a tick on each second left and a ding when time runs out", () => {
  // Replicata: ask for the beats with 3 seconds left, and with 2.5.
  // Expectata: a ding at the moment the time runs out, and a tick at each
  // whole second before it that is still to come. Each beat says how many ms
  // from now it sounds.
  assert.deepEqual(beats(3000), [{ ms: 3000, sound: "ding" }, { ms: 2000, sound: "tick" }, { ms: 1000, sound: "tick" }]);
  assert.deepEqual(beats(2500), [{ ms: 2500, sound: "ding" }, { ms: 1500, sound: "tick" }, { ms: 500, sound: "tick" }]);
  assert.deepEqual(beats(400), [{ ms: 400, sound: "ding" }]);
});

test("a whole round has one ding and a tick for every second but the last", () => {
  // Replicata: ask for the beats with a whole round left.
  // Expectata: 180 of them, a second apart, the first a second from now: 179
  // ticks, then the ding in place of the 180th.
  const all = beats(ROUND);
  assert.equal(all.length, 180);
  assert.deepEqual(all.map(({ ms }) => ms).sort((a, b) => a - b), Array.from({ length: 180 }, (_, i) => (i + 1) * 1000));
  assert.deepEqual(all.filter(({ sound }) => sound === "ding"), [{ ms: ROUND, sound: "ding" }]);
  assert.equal(all.filter(({ sound }) => sound === "tick").length, 179);
});

test("once the time has run out there is nothing left to sound", () => {
  // Replicata: ask for the beats with no time left, and with the time having
  // run out 20 seconds ago.
  // Expectata: none. A page opened on a finished round stays quiet.
  assert.deepEqual(beats(0), []);
  assert.deepEqual(beats(-20_000), []);
});

test("the timer refuses a time left that is not a number", () => {
  // Replicata: ask what the timer reads, how far its ring has drained, and
  // what is still to sound, for something that is not a number of ms.
  // Expectata: each throws, instead of showing NaN:NaN or looping forever.
  for (const msLeft of [NaN, Infinity, -Infinity, "3000", null, undefined]) {
    assert.throws(() => reads(msLeft), `reads(${msLeft})`);
    assert.throws(() => drained(msLeft, ROUND), `drained(${msLeft})`);
    assert.throws(() => beats(msLeft), `beats(${msLeft})`);
  }
  for (const msRound of [0, -1, NaN, undefined]) assert.throws(() => drained(1000, msRound), `msRound: ${msRound}`);
});
