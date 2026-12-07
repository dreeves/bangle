// Turns a board (game.js says what that is: rows of tiles, each a letter and
// its quarter turns) into the markup the page shows. Nothing here touches the
// page, so the quals can run it without a browser.

import { assert } from "./assert.js";

// A table cell holding the tile's image: img/<turns>/<letter>.png is that
// letter turned clockwise by that many quarter turns.
function tileHtml({ letter, turns }) {
  assert(/^[A-Z]$/.test(letter), `a tile's letter must be one capital letter, not ${letter}`);
  assert([0, 1, 2, 3].includes(turns), `a tile's turns must be 0, 1, 2, or 3, not ${turns}`);
  return `<td><img class="bog" src="img/${turns}/${letter}.png" alt="${letter}"></td>`;
}

export function boardHtml(board) {
  return `<table>${board.map((row) => `<tr>${row.map(tileHtml).join("")}</tr>`).join("")}</table>`;
}
