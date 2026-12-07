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

// The tiles that markup shows, row by row. The markup must be one table and
// nothing else: rows of cells, each cell one image, img/<turns>/<letter>.png.
function tilesShown(html) {
  const table = html.match(/^<table>(.*)<\/table>$/s);
  assert.ok(table, `not just a table: ${html}`);
  assert.equal(table[1].replace(/<tr>.*?<\/tr>/gs, "").trim(), "", html);
  return [...table[1].matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) => {
    assert.equal(row.replace(/<td>.*?<\/td>/gs, "").trim(), "", html);
    return [...row.matchAll(/<td>(.*?)<\/td>/gs)].map(([, cell]) => {
      const image = cell.match(/^\s*<img\s[^<>]*\bsrc="img\/([0-3])\/([A-Z])\.png"[^<>]*>\s*$/);
      assert.ok(image, `not one tile image: ${cell}`);
      return { letter: image[2], turns: Number(image[1]) };
    });
  });
}

test("the markup shows each tile's letter at its quarter turn, in reading order", () => {
  // Replicata: make the markup for a board.
  // Expectata: a table with the board's rows and tiles in order, each tile
  // the image of its letter turned by its quarter turns, and nothing else.
  assert.deepEqual(tilesShown(boardHtml(BOARD)), BOARD);
});

test("the markup refuses a tile that is not a capital letter at 0 to 3 quarter turns", () => {
  // Replicata: make the markup for a board whose first tile is malformed.
  // Expectata: it throws, instead of putting whatever it was given in the page.
  const withFirstTile = (tile) => [[tile, ...BOARD[0].slice(1)], ...BOARD.slice(1)];
  assert.deepEqual(tilesShown(boardHtml(withFirstTile({ letter: "Z", turns: 3 })))[0][0], { letter: "Z", turns: 3 });
  for (const letter of ["<b>", "QU", "q", "", undefined]) {
    assert.throws(() => boardHtml(withFirstTile({ letter, turns: 0 })), `letter: ${letter}`);
  }
  for (const turns of [4, -1, 1.5, "1", undefined]) {
    assert.throws(() => boardHtml(withFirstTile({ letter: "A", turns })), `turns: ${turns}`);
  }
});
