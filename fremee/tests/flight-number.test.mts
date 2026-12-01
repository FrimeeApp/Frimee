// npm run test:vuelo-numero
import assert from "node:assert/strict";
import { normalizeFlightNumber } from "../src/lib/airlines.ts";

const casos: [string | null, string | null][] = [
  [" ib 3157 ", "IB3157"],
  ["U2 8012", "U28012"],
  ["IBE3157", "IBE3157"],
  ["Iberia IB3157", "IB3157"],
  ["IB3157A", "IB3157A"],
  ["3157", null],
  ["Madrid", null],
  ["Vuelo de 10 h", null],
  ["", null],
  [null, null],
];
for (const [entrada, esperado] of casos) {
  assert.equal(normalizeFlightNumber(entrada), esperado, `normalizeFlightNumber(${JSON.stringify(entrada)})`);
}
console.log(`PASS número de vuelo (${casos.length} casos)`);
