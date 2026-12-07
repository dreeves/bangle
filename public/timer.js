// What the page's timer shows and when it sounds, worked out from msLeft: the
// ms left in the round, which is negative once the round's time has run out
// (see server.js). No DOM and no audio here, so that quals can import this.

import { assert } from "./assert.js";

// msLeft, unless it is not a number of ms.
function ms(msLeft) {
  assert(Number.isFinite(msLeft), `the ms left must be a number, not ${msLeft}`);
  return msLeft;
}

// What the timer reads, as m:ss. A second that has started counts whole, so
// that the timer reads 0:00 only when no time is left.
export function reads(msLeft) {
  const seconds = Math.ceil(Math.max(0, ms(msLeft)) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// How much of a round of msRound ms has drained away: 0 with the whole round
// left, 1 once none is.
export function drained(msLeft, msRound) {
  assert(msRound > 0, `a round must last some ms, not ${msRound}`);
  return 1 - Math.min(1, Math.max(0, ms(msLeft) / msRound));
}

// The sounds still to come in the round, as beats: {ms, sound}, where the
// sound (a name in sound.js) is due ms from now. There is a ding at the moment
// the time runs out and a tick at each whole second before that.
export function beats(msLeft) {
  const beats = [];
  for (let due = ms(msLeft); due > 0; due -= 1000) {
    beats.push({ ms: due, sound: due === msLeft ? "ding" : "tick" });
  }
  return beats;
}
