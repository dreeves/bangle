// The definition of the little cubes with letters on them and how shaking them
// yields an NxN board of tiles, all oriented randomly.
//
// Vocabulary:
//   cube   One of the 16 six-sided letter dice, defined by its six faces.
//   tile   The `letter` on the topmost face of a cube along with its `turns`
//          which specifies which of the four possible orientations (quarter 
//          turns) the tile can be rotated to (0-3 for 0, 90, 180, 270 degrees).
//   board  The square grid of tiles.
//   shake  To generate a new board by rolling all the cubes.
//   round  the time the players have with a board, which starts when it is
//          shaken.
//

import assert from "node:assert/strict";

// Via ancient lore, presumably these are the cubes in original Boggle. We think
// these came from Boggle section of AIMA Python's search.py. Note the "Q" is
// really "Qu".
export const CUBES = [
  "FORIXB", "MOQABJ", "GURILW", "SETUPL",
  "CMPDAE", "ACITAO", "SLCRAE", "ROMASH",
  "NODESW", "HEFIYE", "ONUDTK", "TEVIGN",
  "ANEDVZ", "PINESH", "ABILYT", "GKYLEU",
];

export const ROUND = 3 * 60 * 1000;  // the ms a round lasts: three minutes

const SIDE = 4;  // a board is SIDE rows of SIDE tiles
assert.equal(CUBES.length, SIDE * SIDE);

// Generate a new board by shaking the cubes. Pass in a `random` function 
// (probably Math.random) that returns a number in [0, 1).
// (Any reason not to just always use Math.random?)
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
  return Array.from({length: SIDE}, (_, row) => 
    tiles.slice(row*SIDE, (row+1)*SIDE));
}
