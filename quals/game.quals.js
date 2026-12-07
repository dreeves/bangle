// Quals for game.js, the game's rules. Run all quals with: npm run quals

import assert from "node:assert/strict";
import { test } from "node:test";
import { CUBES, shake } from "../game.js";
import { seeded } from "./random.js";

// The boards of `count` shakes, all drawing on one seeded random source.
function shakes(count) {
  const random = seeded(2026);
  return Array.from({ length: count }, () => shake(random));
}

// Whether each of `letters` can be put on a different one of `cubes`, i.e.
// whether rolling those cubes could show exactly those letters. (Kuhn's
// algorithm for matching in a bipartite graph.)
function rollable(letters, cubes) {
  const shows = new Map();  // cube's index -> index of the letter it shows so far
  // Gives letter l a cube, moving letters that already have one to another
  // of their cubes if need be. `tried` holds the cubes already considered.
  const place = (l, tried) => cubes.some((cube, c) => {
    if (!cube.includes(letters[l]) || tried.has(c)) return false;
    tried.add(c);
    if (shows.has(c) && !place(shows.get(c), tried)) return false;
    shows.set(c, l);
    return true;
  });
  return letters.every((_, l) => place(l, new Set()));
}

test("the cubes are 16 dice of 6 letters each", () => {
  // Replicata: read the cubes.
  // Expectata: 16 of them, each six capital letters.
  assert.equal(CUBES.length, 16);
  for (const cube of CUBES) assert.match(cube, /^[A-Z]{6}$/);
});

test("a shake gives 4 rows of 4 tiles, each a letter at some quarter turn", () => {
  // Replicata: shake 200 times.
  // Expectata: every board is 4 rows of 4 tiles, and every tile is exactly a
  // capital letter and a number of quarter turns from 0 to 3.
  for (const board of shakes(200)) {
    assert.equal(board.length, 4);
    for (const row of board) {
      assert.equal(row.length, 4);
      for (const tile of row) {
        assert.deepEqual(Object.keys(tile).sort(), ["letter", "turns"]);
        assert.match(tile.letter, /^[A-Z]$/);
        assert.ok([0, 1, 2, 3].includes(tile.turns), `turns: ${tile.turns}`);
      }
    }
  }
});

test("a shaken board shows one face of each of the 16 cubes", () => {
  // Replicata: shake 200 times.
  // Expectata: every board's 16 letters can be matched one to one with the 16
  // cubes, each letter on a face of its cube.
  for (const board of shakes(200)) {
    const letters = board.flat().map((tile) => tile.letter);
    assert.ok(rollable(letters, CUBES), `no roll of the cubes shows ${letters.join("")}`);
  }
});

test("a shake depends on its random source and on nothing else", () => {
  // Replicata: shake twice with identical random sources, then once with a
  // different one.
  // Expectata: the first two boards are the same and the third is not.
  assert.deepEqual(shake(seeded(1)), shake(seeded(1)));
  assert.notDeepEqual(shake(seeded(1)), shake(seeded(2)));
});

test("shaking moves the cubes around, turns them, and shows every face", () => {
  // Replicata: shake 5000 times.
  // Expectata: the Q, which is on one face of one cube, turns up in all 16
  // cells and at all 4 quarter turns, and every letter on any cube turns up.
  assert.equal(CUBES.join("").split("Q").length - 1, 1);
  const cells = new Set(), turns = new Set(), letters = new Set();
  for (const board of shakes(5000)) {
    board.flat().forEach((tile, cell) => {
      letters.add(tile.letter);
      if (tile.letter === "Q") { cells.add(cell); turns.add(tile.turns); }
    });
  }
  assert.equal(cells.size, 16);
  assert.equal(turns.size, 4);
  assert.deepEqual([...letters].sort(), [...new Set(CUBES.join(""))].sort());
});

test("a shake refuses a random source that strays outside [0, 1)", () => {
  // Replicata: shake with a source that gives 1, then one that gives -0.5,
  // then one that gives nothing.
  // Expectata: each throws, instead of making a board with a hole in it.
  assert.throws(() => shake(() => 1));
  assert.throws(() => shake(() => -0.5));
  assert.throws(() => shake(() => undefined));
});
