// Turns a board (game.js says what that is: rows of tiles, each a letter and
// its quarter turns) into an HTML table. Nothing here touches the page, so
// quals can run it without a browser.

import { assert } from "./assert.js";

// A table cell holding the tile. --turns is the tile's quarter turns, which
// style.css makes into a clockwise rotation.
function tileHtml({ letter, turns }) {
  assert(/^[A-Z]$/.test(letter), `a tile's letter must be A-Z, not ${letter}`);
  assert([0,1,2,3].includes(turns), `a tile's turns must be 0-3, not ${turns}`);
  letter = letter === 'Q' ? 'Q<small>u</small>' : letter;
  return `<td><div class="tile" style="--turns: ${turns}">${letter}</div></td>`;
}

export function boardHtml(board) {
  return `<table>${board.map((row) => 
    `<tr>${row.map(tileHtml).join("")}</tr>`).join("")}</table>`;
}
