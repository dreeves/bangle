// A reproducible stand-in for Math.random (the mulberry32 generator): the same
// seed always gives the same sequence of numbers in [0, 1), so a qual that
// shakes with it gets the same boards on every run.
export function seeded(seed) {
  let a = seed;
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
