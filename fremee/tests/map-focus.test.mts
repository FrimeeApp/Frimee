// Run with: npm run test:mapa
import { test } from "node:test";
import assert from "node:assert/strict";
import { zonaConMasPlanes, type PuntoMapa } from "../src/lib/map-focus.ts";

const en = (lat: number, lng: number, esPlan = true): PuntoMapa => ({ lat, lng, esPlan });
const barcelona = en(41.297, 2.078, false); // aeropuerto: extremo de un vuelo
const lisboa = en(38.774, -9.134, false);
const alfama = en(38.711, -9.13);
const belem = en(38.697, -9.206);
const sagrada = en(41.404, 2.174);

test("vuelta a casa: se queda en la zona con los planes, no en el trayecto entero", () => {
  assert.deepEqual(zonaConMasPlanes([alfama, belem, lisboa, barcelona]), [alfama, belem, lisboa]);
});

test("ida: la zona de llegada tiene los planes", () => {
  assert.deepEqual(zonaConMasPlanes([barcelona, lisboa, alfama]), [lisboa, alfama]);
});

test("con los mismos planes en las dos, gana la última del día", () => {
  assert.deepEqual(zonaConMasPlanes([sagrada, barcelona, lisboa, alfama]), [lisboa, alfama]);
});

test("un día que solo tiene el vuelo se ve entero", () => {
  assert.equal(zonaConMasPlanes([barcelona, lisboa]), null);
});

test("si todo está cerca no hay que recortar", () => {
  assert.equal(zonaConMasPlanes([alfama, belem, lisboa]), null);
});

test("planes encadenados a poca distancia cuentan como una sola zona", () => {
  const sintra = en(38.8, -9.39);
  const cascais = en(38.697, -9.42);
  assert.deepEqual(zonaConMasPlanes([barcelona, lisboa, alfama, sintra, cascais]), [lisboa, alfama, sintra, cascais]);
});
