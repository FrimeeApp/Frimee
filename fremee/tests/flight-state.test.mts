// npm run test:vuelo-estado
process.env.TZ = "Europe/Madrid";

import { test } from "node:test";
import assert from "node:assert/strict";
import { flightPreview, flightProgress, flightStateAt, pickFlight, type FriendFlight } from "../src/components/flights/flight-state.ts";

const T = (hhmm: string) => new Date(`2026-12-10T${hhmm}:00Z`).getTime();
const ISO = (hhmm: string) => new Date(T(hhmm)).toISOString();

function vuelo(p: Partial<FriendFlight> = {}): FriendFlight {
  return {
    id: "1", userId: "u", friendName: "Ana", flightNumber: "IB 6251", callsign: "IBE6251",
    from: { iata: "MAD", city: "Madrid", tz: "Europe/Madrid" }, to: { iata: "JFK", city: "Nueva York", tz: "America/New_York" },
    depAt: ISO("10:00"), arrAt: ISO("18:00"), scheduledDepAt: ISO("10:00"), status: null, arrExact: true, example: false,
    liveProgress: null, updatedAt: ISO("09:00"), ...p,
  };
}

test("cancelado gana a cualquier hora", () => {
  for (const hora of ["08:00", "12:00", "20:00"]) assert.equal(flightStateAt(vuelo({ status: "cancelado" }), T(hora)), "cancelled");
  assert.equal(flightProgress(vuelo({ status: "cancelado" }), T("12:00")).p, 0);
});

test("aterrizado antes de la hora prevista", () => {
  assert.equal(flightStateAt(vuelo({ status: "aterrizado" }), T("17:00")), "landed");
  assert.equal(flightProgress(vuelo({ status: "aterrizado" }), T("17:00")).p, 1);
});

test("retrasado antes de la salida nueva", () => {
  assert.equal(flightStateAt(vuelo({ status: "retrasado", depAt: ISO("11:00") }), T("10:30")), "delayed");
});

test("retrasado pasada la salida nueva: en el aire, estimado", () => {
  const f = vuelo({ status: "retrasado", depAt: ISO("11:00") });
  assert.equal(flightStateAt(f, T("11:30")), "airborne");
  assert.equal(flightProgress(f, T("11:30")).live, false);
});

test("en vuelo sin confirmar el aterrizaje: sigue en el aire", () => {
  assert.equal(flightStateAt(vuelo({ status: "en_vuelo" }), T("18:30")), "airborne");
});

test("sin estado: por el horario", () => {
  assert.equal(flightStateAt(vuelo(), T("09:00")), "scheduled");
  assert.equal(flightStateAt(vuelo(), T("12:00")), "airborne");
  assert.equal(flightStateAt(vuelo(), T("19:00")), "landed");
});

test("vista previa de la lista", () => {
  const retrasado = vuelo({ status: "retrasado", depAt: ISO("06:55") });
  assert.equal(flightPreview(retrasado, T("06:00")), "Con retraso · sale 07:55 · MAD → JFK");
  assert.equal(flightPreview(vuelo({ status: "cancelado" }), T("09:00")), "Vuelo cancelado · MAD → JFK");
});

test("sin confirmación, la llegada se da por estimada", () => {
  for (const status of [null, "programado", "retrasado"] as const) {
    assert.equal(flightPreview(vuelo({ status }), T("19:00")), "Llegada estimada a Nueva York");
  }
  assert.equal(flightPreview(vuelo({ status: "aterrizado" }), T("19:00")), "Ha aterrizado en Nueva York");
});

test("con enlace se enseña el vuelo que sigue vivo", () => {
  const siguiente = vuelo({ id: "2", depAt: ISO("20:00"), arrAt: ISO("22:00") });
  const cancelado = vuelo({ status: "cancelado" });
  assert.equal(pickFlight([cancelado, siguiente], T("12:00"))?.id, "2");
  assert.equal(pickFlight([vuelo({ status: "aterrizado" }), siguiente], T("19:00"))?.id, "2");
  assert.equal(pickFlight([cancelado], T("12:00"))?.id, "1");
  assert.equal(pickFlight([], T("12:00")), null);
});
