// Throws unless `ok`: the browser's stand-in for Node's assert.
export function assert(ok, message) {
  if (!ok) throw new Error(message);
}
