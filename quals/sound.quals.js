// Quals for public/sound.js, which makes the timer's sounds as waves: lists of
// samples, each from -1 to 1, to be played at some number of samples a second.
// Nothing here can hear them; these check what can be measured. Run all quals
// with: npm run quals

import assert from "node:assert/strict";
import { test } from "node:test";
import { WAVES } from "../public/sound.js";
import { beats } from "../public/timer.js";

const RATES = [44_100, 48_000];  // the samples a second that most devices play at
const peak = (wave) => wave.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);

test("every sound the timer calls for has a wave", () => {
  // Replicata: list the sounds among a whole round's beats.
  // Expectata: sound.js has a wave for each, and no others.
  const called = [...new Set(beats(3 * 60 * 1000).map(({ sound }) => sound))].sort();
  assert.deepEqual(Object.keys(WAVES).sort(), called);
});

test("each sound starts and ends in silence, so that it does not click", () => {
  // Replicata: make each wave at each rate.
  // Expectata: samples, all between -1 and 1, the first at zero and the last
  // millisecond below a thousandth of full volume.
  for (const rate of RATES) {
    for (const [name, make] of Object.entries(WAVES)) {
      const wave = make(rate);
      assert.ok(wave instanceof Float32Array, name);
      assert.ok(wave.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= 1), name);
      assert.equal(wave[0], 0, name);
      assert.ok(peak(wave.subarray(wave.length - rate / 1000)) < 0.001, `${name} ends at ${peak(wave.subarray(wave.length - rate / 1000))}`);
    }
  }
});

test("the tick is over well before the next one, and the ding rings on a while", () => {
  // Replicata: make each wave at each rate.
  // Expectata: the tick lasts under a tenth of a second and the ding between
  // half a second and three seconds, whatever the rate.
  for (const rate of RATES) {
    const seconds = (name) => WAVES[name](rate).length / rate;
    assert.ok(seconds("tick") > 0.01 && seconds("tick") < 0.1, `tick: ${seconds("tick")}s`);
    assert.ok(seconds("ding") > 0.5 && seconds("ding") < 3, `ding: ${seconds("ding")}s`);
  }
});

test("the sounds are gentle: the ding well short of full volume, the tick quieter still", () => {
  // Replicata: make each wave at each rate and find its loudest sample.
  // Expectata: the ding peaks at no more than 0.3 of full volume and the
  // tick at no more than half the ding's peak; neither is silent.
  for (const rate of RATES) {
    const [tick, ding] = [peak(WAVES.tick(rate)), peak(WAVES.ding(rate))];
    assert.ok(ding > 0.05 && ding <= 0.3, `ding peaks at ${ding}`);
    assert.ok(tick > 0.01 && tick <= ding / 2, `tick peaks at ${tick}, ding at ${ding}`);
  }
});
