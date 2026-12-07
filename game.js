// The rules of the game, with no I/O: what the cubes are, what a shake does,
// and how long a round lasts.
//
// Vocabulary:
//   cube   one of the 16 six-sided letter dice, written as its six faces.
//   tile   what a cube shows on the board: the `letter` on its upward face and
//          its `turns`, the number of clockwise quarter turns (0 to 3) that
//          letter is rotated from upright.
//   board  4 rows of 4 tiles.
//   shake  to make a new board by rolling all the cubes.
//   round  the time the players have with a board, which starts when it is
//          shaken.

import assert from "node:assert/strict";

// These are the cubes the PHP version's genbog.py had, which came from the
// Boggle section of AIMA Python's search.py. The Q stands for "Qu", which is
// what its tile reads as on the page.
export const CUBES = [
  "FORIXB", "MOQABJ", "GURILW", "SETUPL",
  "CMPDAE", "ACITAO", "SLCRAE", "ROMASH",
  "NODESW", "HEFIYE", "ONUDTK", "TEVIGN",
  "ANEDVZ", "PINESH", "ABILYT", "GKYLEU",
];

export const ROUND = 3 * 60 * 1000;  // the ms a round lasts: three minutes

const SIDE = 4;  // a board is SIDE rows of SIDE tiles
assert.equal(CUBES.length, SIDE * SIDE);

// A new board: each cell gets a cube drawn at random from those not yet
// placed, showing a random face at a random quarter turn. `random` is the
// source of randomness: a function that, like Math.random, returns a number
// in [0, 1).
export function shake(random) {
  // A whole number from 0 up to but not including n, each equally likely.
  const pick = (n) => {
    const r = random();
    assert.ok(0 <= r && r < 1, `random() gave ${r}, which is not in [0, 1)`);
    return Math.floor(r * n);
  };
  const bag = [...CUBES];  // the cubes not yet placed
  const tiles = CUBES.map(() => {
    const [cube] = bag.splice(pick(bag.length), 1);
    return { letter: cube[pick(cube.length)], turns: pick(4) };
  });
  return Array.from({ length: SIDE }, (_, row) => tiles.slice(row * SIDE, (row + 1) * SIDE));
}
