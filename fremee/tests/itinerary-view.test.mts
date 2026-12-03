import assert from "node:assert/strict";
import { buildItinerary, dayDetailText, foldText, pastText, type FoldEntry, type PastEntry } from "../src/components/plans/itinerary/itineraryModel.ts";
import { hasSomethingNotMine, myPreviousStops, viewKind } from "../src/components/plans/participants/participantsModel.ts";

let ran = 0;
const test = (name: string, fn: () => void) => { fn(); ran++; console.log("ok", name); };

const ME = "yo";
const iso = (d: number, h: number) => new Date(2026, 11, d, h, 0).toISOString();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const row = (id: number, d: number, h: number, mode: string, parts: Array<[string, string]>, extra: object = {}): any => ({
  id, orden: id, tipo: "ACTIVIDAD", titulo: `A${id}`, all_day: false, inicio_at: iso(d, h), fin_at: iso(d, h + 1),
  participantes_modo: mode, participantes: parts.map(([user_id, estado]) => ({ user_id, estado })), ...extra,
});
const NOW = new Date(2026, 11, 1, 9, 0);

test("mía, abierta sin responder o del grupo", () => {
  assert.equal(viewKind(row(1, 18, 10, "elegidos", [[ME, "PARTICIPA"]]), ME, NOW), "mine");
  assert.equal(viewKind(row(2, 18, 10, "todos", []), ME, NOW), "mine");
  assert.equal(viewKind(row(3, 18, 10, "abierta", [["ana", "PARTICIPA"]]), ME, NOW), "pending");
  assert.equal(viewKind(row(4, 18, 10, "abierta", [[ME, "RECHAZADO"]]), ME, NOW), "group");
  assert.equal(viewKind(row(5, 18, 10, "elegidos", [["ana", "PARTICIPA"]]), ME, NOW), "group");
  assert.equal(viewKind(row(6, 18, 10, "abierta", []), ME, new Date(2026, 11, 18, 10, 30)), "group", "ya empezada");
});

test("el selector solo tiene sentido si hay algo a lo que no vas", () => {
  assert.equal(hasSomethingNotMine([row(1, 18, 10, "todos", [])], ME), false);
  assert.equal(hasSomethingNotMine([row(1, 18, 10, "elegidos", [["ana", "PARTICIPA"]])], ME), true);
  assert.equal(hasSomethingNotMine([row(1, 18, 10, "elegidos", [["ana", "PARTICIPA"]])], undefined), false);
});

const mine = (id: number, d: number, h = 10) => row(id, d, h, "elegidos", [[ME, "PARTICIPA"]]);
const theirs = (id: number, d: number, h = 10, extra: object = {}) => row(id, d, h, "elegidos", [["ana", "PARTICIPA"]], extra);
const build = (rows: object[], finished = false, now = NOW) => buildItinerary({
  planStartIso: iso(18, 0), planEndIso: iso(22, 20), rows: rows as never, finished, now,
  kindOf: (r) => viewKind(r, ME, now),
});

test("lo del grupo sale de la línea y queda aparte, sin cambiar los días", () => {
  const m = build([mine(1, 18), theirs(2, 18, 12), theirs(3, 21)]);
  assert.equal(m.keys.length, 5);
  const first = m.days.get("2026-12-18")!;
  assert.deepEqual(first.starts.map((r) => r.id), [1]);
  assert.deepEqual(first.groupOnly.map((r) => r.id), [2]);
  assert.equal(dayDetailText(first, "mio", ME), "Día 1 · vas a 1 · 1 del grupo");
});

test("un alojamiento ajeno no deja bandas", () => {
  const hotel = theirs(9, 18, 15, { tipo: "HOTEL", fin_at: iso(21, 11) });
  const m = build([mine(1, 18), hotel]);
  assert.equal(m.days.get("2026-12-19")!.bands.length, 0);
  assert.deepEqual(m.days.get("2026-12-18")!.groupOnly.map((r) => r.id), [9]);
  assert.equal(m.spans.size, 0);
});

test("en un plan largo, los días solo del grupo se pliegan y lo dicen", () => {
  const m = build([mine(1, 18), theirs(2, 20), theirs(3, 21), mine(4, 22)]);
  const fold = m.entries.find((e): e is FoldEntry => e.kind === "fold")!;
  assert.equal(fold.days.length, 3);
  assert.equal(foldText(fold).detail, "nada tuyo · 2 del grupo");
});

test("las abiertas se cuentan aparte", () => {
  const m = build([mine(1, 18), row(2, 18, 23, "abierta", [["ana", "PARTICIPA"]]), theirs(3, 18, 12)]);
  assert.equal(dayDetailText(m.days.get("2026-12-18")!, "mio", ME), "Día 1 · vas a 1 · 1 abierta · 1 del grupo");
});

test("«Todo el grupo» dice lo mismo que antes", () => {
  const m = buildItinerary({ planStartIso: iso(18, 0), planEndIso: iso(22, 20), rows: [mine(1, 18), theirs(2, 18, 12)], finished: false, now: NOW });
  const d = m.days.get("2026-12-18")!;
  assert.equal(d.groupOnly.length, 0);
  assert.equal(dayDetailText(d, "grupo", ME), "Día 1 · 2 actividades");
});

test("días pasados: «tus N actividades»", () => {
  const now = new Date(2026, 11, 20, 9, 0);
  const m = build([mine(1, 18), mine(2, 19), theirs(3, 19, 12)], false, now);
  const past = m.entries.find((e): e is PastEntry => e.kind === "past")!;
  assert.equal(pastText(past, "mio").detail, "Días 1 – 2 · tus 2 actividades");
  assert.equal(pastText(past).detail, "Días 1 – 2 · 2 actividades");
});

test("trayectos entre mis actividades: cuáles coinciden con el del grupo", () => {
  const all = [mine(1, 18, 9), mine(2, 18, 11), theirs(3, 18, 13), row(4, 18, 14, "abierta", []), mine(5, 18, 16)];
  const prev = myPreviousStops(all, ME);
  assert.equal(prev.get(1), undefined);
  assert.deepEqual([prev.get(2)!.from.id, prev.get(2)!.sameAsGroup], [1, true]);
  assert.deepEqual([prev.get(5)!.from.id, prev.get(5)!.sameAsGroup], [2, false]);
  assert.equal(prev.get(3), undefined);
});

test("con día y sin hora: fuera de la línea, en su bloque y contadas aparte", () => {
  const untimed = mine(7, 18, 0);
  const m = buildItinerary({
    planStartIso: iso(18, 0), planEndIso: iso(22, 20), finished: false, now: NOW,
    rows: [mine(1, 18), { ...untimed, all_day: true, fin_at: new Date(2026, 11, 18, 23, 59).toISOString() }] as never,
  });
  const day = m.days.get("2026-12-18")!;
  assert.deepEqual(day.starts.map((r) => r.id), [1]);
  assert.deepEqual(day.untimed.map((r) => r.id), [7]);
  assert.equal(dayDetailText(day, "grupo", ME), "Día 1 · 1 actividad · 1 sin hora");
});

console.log(`${ran} pruebas OK`);
