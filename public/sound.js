// The timer's sounds, each made with arithmetic and kept in no file. A wave is
// a sound as samples, each from -1 (full volume one way) to 1 (the other), to
// be played `rate` samples a second. No DOM and no audio here, so that quals
// can import this.

// A wave lasting `seconds`, whose sample at t seconds in is at(t).
function wave(rate, seconds, at) {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => at(i / rate));
}

// A pure tone of `hertz` cycles a second, as loud as `volume` at first and
// dying away to 1/e of that every `fade` seconds.
const tone = (hertz, volume, fade) => (t) => volume * Math.sin(2 * Math.PI * hertz * t) * Math.exp(-t / fade);

// For each sound the timer makes (timer.js names them), a function from a
// rate to that sound's wave.
export const WAVES = {
  // A clock's tick: a blip of one tone, gone in a twentieth of a second.
  tick: (rate) => wave(rate, 0.06, tone(1200, 0.1, 0.006)),
  // A small bell: a tone that rings for a second or two, with a higher,
  // quieter one over it that dies away sooner and gives the strike its edge.
  ding: (rate) => {
    const [ring, edge] = [tone(1046.5, 0.2, 0.35), tone(2888, 0.06, 0.1)];
    return wave(rate, 2.5, (t) => ring(t) + edge(t));
  },
};
