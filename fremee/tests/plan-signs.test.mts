// npm run test:senales-plan
import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikePlanText } from "../src/components/chat/bitacora/sugerencias.ts";

test("un número suelto no es un plan", () => {
  assert.equal(looksLikePlanText("1 2"), false);
  assert.equal(looksLikePlanText("¿Pizza o sushi?"), false);
  assert.equal(looksLikePlanText("¿Quién conduce? Dani"), false);
});

test("día, hora, sitio o palabras de plan sí", () => {
  assert.equal(looksLikePlanText("¿Dónde cenamos? Time Out Market"), true);
  assert.equal(looksLikePlanText("Salimos a las 21:30"), true);
  assert.equal(looksLikePlanText("Vamos a Madrid el 5"), true);
  assert.equal(looksLikePlanText("Ruta por Sintra"), true);
});
