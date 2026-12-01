// npm run test:billete-vuelo
import { test } from "node:test";
import assert from "node:assert/strict";
import { ticketFlightFromRow, ticketFlightInfo } from "../src/components/wallet/ticket-flight.ts";

const T = (hhmm: string) => `2026-12-01T${hhmm}:00.000Z`;
const hhmm = (iso: string) => iso.slice(11, 16);

test("solo retrasado y cancelado, de billetes próximos", () => {
  assert.deepEqual(ticketFlightFromRow("retrasado", T("19:30"), null, "upcoming"), { estado: "retrasado", salida: T("19:30"), llegada: undefined });
  assert.deepEqual(ticketFlightFromRow("cancelado", null, null, "upcoming"), { estado: "cancelado", salida: undefined, llegada: undefined });
  assert.equal(ticketFlightFromRow("en_vuelo", T("19:30"), null, "upcoming"), undefined);
  assert.equal(ticketFlightFromRow("aterrizado", null, null, "upcoming"), undefined);
  assert.equal(ticketFlightFromRow(null, null, null, "upcoming"), undefined);
  assert.equal(ticketFlightFromRow("retrasado", T("19:30"), null, "used"), undefined);
});

test("un vuelo de ejemplo se marca, para no citar a la API", () => {
  assert.deepEqual(ticketFlightFromRow("retrasado", T("19:30"), null, "upcoming", true), { estado: "retrasado", salida: T("19:30"), llegada: undefined, example: true });
  assert.equal(ticketFlightFromRow("retrasado", T("19:30"), null, "upcoming", false)?.example, undefined);
  assert.equal(ticketFlightFromRow("retrasado", T("19:30"), null, "upcoming")?.example, undefined);
});

test("retrasado: la hora nueva y la de antes", () => {
  const info = ticketFlightInfo({ estado: "retrasado", salida: T("19:30") }, T("18:55"), hhmm);
  assert.deepEqual(info, { chip: "Retrasado", startsAt: T("19:30"), before: "antes 18:55", aria: "retrasado, sale a las 19:30" });
});

test("retrasado sin hora nueva: se queda la del billete", () => {
  const info = ticketFlightInfo({ estado: "retrasado" }, T("18:55"), hhmm);
  assert.deepEqual(info, { chip: "Retrasado", startsAt: T("18:55"), before: null, aria: "retrasado" });
});

test("cancelado", () => {
  const info = ticketFlightInfo({ estado: "cancelado" }, T("18:55"), hhmm);
  assert.deepEqual(info, { chip: "Cancelado", startsAt: T("18:55"), before: null, aria: "cancelado" });
});

test("sin estado no hay nada que enseñar", () => {
  assert.equal(ticketFlightInfo(undefined, T("18:55"), hhmm), null);
});
