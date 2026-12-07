// Quals for public/board.js, which turns a board into the markup the page
// shows. Run all quals with: npm run quals

import assert from "node:assert/strict";
import { test } from "node:test";
import { boardHtml } from "../public/board.js";

const BOARD = [
  [{ letter: "I", turns: 0 }, { letter: "L", turns: 1 }, { letter: "D", turns: 2 }, { letter: "W", turns: 3 }],
  [{ letter: "H", turns: 3 }, { letter: "B", turns: 2 }, { letter: "Q", turns: 1 }, { letter: "N", turns: 0 }],
  [{ letter: "C", turns: 1 }, { letter: "E", turns: 1 }, { letter: "S", turns: 0 }, { letter: "L", turns: 0 }],
  [{ letter: "E", turns: 2 }, { letter: "N", turns: 3 }, { letter: "B", turns: 3 }, { letter: "A", turns: 2 }],
];

// What BOARD's tiles read as and their quarter turns, row by row. A tile
// reads as its letter, except that the Q reads "Qu".
const SHOWN = [
  [["I", 0], ["L", 1], ["D", 2], ["W", 3]],
  [["H", 3], ["B", 2], ["Qu", 1], ["N", 0]],
  [["C", 1], ["E", 1], ["S", 0], ["L", 0]],
  [["E", 2], ["N", 3], ["B", 3], ["A", 2]],
];

// What the markup's tiles read as and their quarter turns, row by row. The
// markup must be one table and nothing else: rows of cells, each cell holding
// one element whose text is what the tile reads as and whose --turns (which
// style.css turns into a rotation) is the tile's quarter turns.
function tilesShown(html) {
  const table = html.match(/^<table>(.*)<\/table>$/s);
  assert.ok(table, `not just a table: ${html}`);
  assert.equal(table[1].replace(/<tr>.*?<\/tr>/gs, "").trim(), "", html);
  return [...table[1].matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) => {
    assert.equal(row.replace(/<td>.*?<\/td>/gs, "").trim(), "", html);
    return [...row.matchAll(/<td>(.*?)<\/td>/gs)].map(([, cell]) => {
      const tile = cell.match(/^\s*<(\w+)\s[^<>]*\bstyle="--turns:\s*([0-3])"[^<>]*>(.*)<\/\1>\s*$/s);
      assert.ok(tile, `not one tile: ${cell}`);
      return [tile[3].replace(/<[^<>]*>/g, ""), Number(tile[2])];
    });
  });
}

test("the markup shows each tile's letter at its quarter turn, in reading order", () => {
  // Replicata: make the markup for a board.
  // Expectata: a table with the board's rows and tiles in order, each tile
  // reading as its letter (the Q as "Qu") and carrying its quarter turns,
  // and nothing else.
  assert.deepEqual(tilesShown(boardHtml(BOARD)), SHOWN);
});

test("the markup draws its tiles as text, with no images", () => {
  // Replicata: make the markup for a board.
  // Expectata: no <img> in it.
  // Resultata (to 2026-12-06): every tile was an image, img/<turns>/<letter>.png,
  // one PNG per letter per quarter turn.
  assert.doesNotMatch(boardHtml(BOARD), /<img\b/);
});

test("the markup refuses a tile that is not a capital letter at 0 to 3 quarter turns", () => {
  // Replicata: make the markup for a board whose first tile is malformed.
  // Expectata: it throws, instead of putting whatever it was given in the page.
  const withFirstTile = (tile) => [[tile, ...BOARD[0].slice(1)], ...BOARD.slice(1)];
  assert.deepEqual(tilesShown(boardHtml(withFirstTile({ letter: "Z", turns: 3 })))[0][0], ["Z", 3]);
  for (const letter of ["<b>", "QU", "q", "", undefined]) {
    assert.throws(() => boardHtml(withFirstTile({ letter, turns: 0 })), `letter: ${letter}`);
  }
  for (const turns of [4, -1, 1.5, "1", undefined]) {
    assert.throws(() => boardHtml(withFirstTile({ letter: "A", turns })), `turns: ${turns}`);
  }
});
