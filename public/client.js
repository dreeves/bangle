// The page's script. The server sends the whole game (see server.js) down the
// events stream: once when the page connects and again every time the game
// changes. This draws whichever game came last, and asks for a shake when the
// button is clicked. The shaken board reaches the page that asked the same way
// it reaches every other page: down the stream.

import { assert } from "./assert.js";
import { boardHtml } from "./board.js";

const $ = (id) => document.getElementById(id); // old jQuery-inspired convention

const status = $("status");
const shake = $("shake");
const events = new EventSource("events");

events.onmessage = (event) => {
  $("tiles").innerHTML = boardHtml(JSON.parse(event.data).board);
  status.textContent = "";
  shake.disabled = false;
};

events.onerror = () => {
  shake.disabled = true;
  status.textContent = events.readyState === EventSource.CLOSED
    ? "Womp womp, the server died. Copy your words and try reloading."
    : "Connection lost. Retrying...";
};

shake.onclick = async () => {
  status.textContent = "";
  try {
    const response = await fetch("shake", { method: "POST" });
    assert(response.ok, `POST shake: ${response.status}`);
  } catch (error) {
    console.error(error);
    if (!shake.disabled) {
      // The server did not confirm the shake.
      status.textContent = "Trying to shake but the board's not budging";
    }
  }
};
