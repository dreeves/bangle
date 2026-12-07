// The page's script. The server sends the whole game (see server.js) down the
// events stream: once when the page connects and again every time the game
// changes. This draws whichever game came last and counts its round down, on
// the dial and in sound, and asks for a shake when the button is clicked. The
// shaken board reaches the page that asked the same way it reaches every
// other page: down the stream.

import { assert } from "./assert.js";
import { boardHtml } from "./board.js";
import { WAVES } from "./sound.js";
import { beats, drained, reads } from "./timer.js";

// Sound. A browser lets a page make none until its player has clicked or
// pressed a key in it. Until then the audio clock stands still and resume()
// is left waiting, so each of those tries to start the clock.
const audio = new AudioContext();
for (const gesture of ["pointerdown", "keydown"]) addEventListener(gesture, () => audio.resume());

// Each of the timer's sounds as a buffer the audio clock can play.
const buffers = Object.fromEntries(Object.entries(WAVES).map(([sound, wave]) => {
  const samples = wave(audio.sampleRate);
  const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
  buffer.copyToChannel(samples, 0);
  return [sound, buffer];
}));

let round;  // the round of the game that came last: {deadline, msRound}, the deadline being when it runs out on performance.now()'s clock
let frame;  // the next call to draw, as requestAnimationFrame names it
let bus = new GainNode(audio);  // what the round's sounds play through; disconnecting it hushes them all

// Draws the time left, on the dial and for the tiles, now and at every frame
// from now on.
function draw() {
  const msLeft = round.deadline - performance.now();
  document.getElementById("time").textContent = reads(msLeft);
  document.getElementById("arc").style.strokeDashoffset = drained(msLeft, round.msRound);
  document.getElementById("board").style.setProperty("--ms-left", msLeft);  // for the tiles' alarm: see style.css
  frame = requestAnimationFrame(draw);
}

// Puts the sounds the round still has to come on the audio clock, in place of
// any put there before.
function sound() {
  bus.disconnect();
  bus = new GainNode(audio);
  bus.connect(audio.destination);
  for (const { ms, sound } of beats(round.deadline - performance.now())) {
    assert(buffers[sound], `no buffer for the sound ${sound}`);
    const source = new AudioBufferSourceNode(audio, { buffer: buffers[sound] });
    source.connect(bus);
    source.start(audio.currentTime + ms / 1000);
  }
}

const $ = (id) => document.getElementById(id); // old jQuery-inspired convention

const status = $("status");
const shake = $("shake");
const events = new EventSource("events");

events.onmessage = (event) => {
  const game = JSON.parse(event.data);
  round = { deadline: performance.now() + game.msLeft, msRound: game.msRound };
  $("tiles").innerHTML = boardHtml(game.board);
  status.textContent = "";
  shake.disabled = false;
  cancelAnimationFrame(frame);
  draw();
  audio.resume().then(sound);  // once the audio clock is running, which may be a while yet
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
