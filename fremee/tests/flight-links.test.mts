// npm run test:vuelo-enlaces
import { test } from "node:test";
import assert from "node:assert/strict";
import { flightNotificationLabel, flightNotificationPath } from "../src/components/flights/flight-links.ts";

test("avisos de una amistad: su chat, con la línea del vuelo desplegada", () => {
  for (const tipo of ["vuelo_despegue", "vuelo_aterrizaje", "vuelo_retraso", "vuelo_cancelado"]) {
    assert.equal(flightNotificationPath(tipo, { chat_id: "abc" }), "/messages?chat=abc&vuelo=1", tipo);
    assert.equal(flightNotificationPath(tipo, {}), "/messages", tipo);
  }
});

test("avisos de tu propio vuelo: el billete", () => {
  for (const tipo of ["vuelo_propio_retraso", "vuelo_propio_cancelado"]) {
    assert.equal(flightNotificationPath(tipo, { ticket_id: "t1" }), "/wallet?billete=t1", tipo);
    assert.equal(flightNotificationPath(tipo, {}), "/wallet", tipo);
  }
});

test("el id se codifica y otros tipos no son de vuelos", () => {
  assert.equal(flightNotificationPath("vuelo_despegue", { chat_id: "a b&c" }), "/messages?chat=a%20b%26c&vuelo=1");
  assert.equal(flightNotificationPath("like", { chat_id: "abc" }), null);
  assert.equal(flightNotificationPath("vuelo_inventado", {}), null);
});

test("textos del panel de avisos", () => {
  const meta = { hora_salida: "07:55", hora_llegada: "11:52", ciudad: "Nueva York" };
  assert.equal(flightNotificationLabel("vuelo_despegue", meta), "ha despegado.");
  assert.equal(flightNotificationLabel("vuelo_aterrizaje", meta), "ha aterrizado en Nueva York.");
  assert.equal(flightNotificationLabel("vuelo_retraso", meta), "tiene el vuelo con retraso y ahora sale a las 07:55.");
  assert.equal(flightNotificationLabel("vuelo_cancelado", meta), "tiene el vuelo cancelado.");
  assert.equal(flightNotificationLabel("vuelo_propio_retraso", meta), "Tu vuelo sale con retraso, ahora a las 07:55.");
  assert.equal(flightNotificationLabel("vuelo_propio_cancelado", meta), "Tu vuelo se ha cancelado.");
  assert.equal(flightNotificationLabel("like", meta), null);
});
