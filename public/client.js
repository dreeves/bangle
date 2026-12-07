// The page's script. The server sends the whole game (see server.js) down the
// events stream: once when the page connects and again every time the game
// changes. This draws whichever game came last, and asks for a shake when the
// button is clicked. The shaken board reaches the page that asked the same way
// it reaches every other page: down the stream.

import { assert } from "./assert.js";
import { boardHtml } from "./board.js";

new EventSource("events").onmessage = (event) => {
  document.getElementById("board").innerHTML = boardHtml(JSON.parse(event.data).board);
};

document.getElementById("shake").onclick = async () => {
  const response = await fetch("shake", { method: "POST" });
  assert(response.ok, `POST shake: ${response.status}`);
};
