// Starts Bangle: PORT=8000 node main.js

import assert from "node:assert/strict";
import { bangle } from "./server.js";

const port = process.env.PORT;
assert.ok(/^\d+$/.test(port), `PORT must be the port number to listen on, not ${port}`);
bangle(Math.random, () => performance.now()).listen(Number(port), () => console.log(`http://localhost:${port}/`));
