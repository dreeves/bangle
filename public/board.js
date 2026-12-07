// Turns a board (game.js says what that is: rows of tiles, each a letter and
// its quarter turns) into the markup the page shows. Nothing here touches the
// page, so the quals can run it without a browser.

import { assert } from "./assert.js";

// What a tile reads as: its letter, except that the Q reads "Qu", with the u
// small as it was in the image this replaced.
const reads = (letter) => letter.replace("Q", "Q<small>u</small>");

// A table cell holding the tile. --turns is the tile's quarter turns, which
// style.css makes into a clockwise rotation.
function tileHtml({ letter, turns }) {
  assert(/^[A-Z]$/.test(letter), `a tile's letter must be one capital letter, not ${letter}`);
  assert([0, 1, 2, 3].includes(turns), `a tile's turns must be 0, 1, 2, or 3, not ${turns}`);
  return `<td><div class="tile" style="--turns: ${turns}">${reads(letter)}</div></td>`;
}

export function boardHtml(board) {
  return `<table>${board.map((row) => `<tr>${row.map(tileHtml).join("")}</tr>`).join("")}</table>`;
}
