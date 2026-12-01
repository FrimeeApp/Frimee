// npm run test:participantes
import assert from "node:assert/strict";
import { canEditParticipant, goingIds, goingLine, goingSummary, isGoing, itineraryMark, saidNo } from "../src/components/plans/participants/participantsModel.ts";

const m = (id: string, name: string) => ({ id, name });
const ana = m("a", "Ana Pérez");
const tu = m("t", "Tú Mismo");
const clara = m("c", "Clara");
const dani = m("d", "Dani");
const luc = m("l", "Lucía");
const marcos = m("m", "Marcos");
const sara = m("s", "Sara");
const pablo = m("p", "Pablo");
const ocho = [tu, ana, clara, dani, luc, marcos, sara, pablo];
const ids = ocho.map((x) => x.id);
const ya = (go: string[]) => ({ participantes_modo: "elegidos" as const, participantes: go.map((user_id) => ({ user_id, estado: "PARTICIPA" as const })) });

// Quién va
assert.deepEqual(goingIds({ participantes_modo: "todos", participantes: [] }, ids), ids, "todos con la lista vacía: van todos");
assert.deepEqual(goingIds(ya(["t", "a"]), ids), ["t", "a"], "elegidos: solo los de la lista");
assert.deepEqual(goingIds({ participantes_modo: "todos", participantes: [{ user_id: "d", estado: "RECHAZADO" }, { user_id: "a", estado: "PARTICIPA" }] }, ids), ["a"], "con filas, manda la lista");
assert.equal(isGoing(ya(["a"]), "t", ids), false);
assert.equal(saidNo([{ user_id: "t", estado: "RECHAZADO" }], "t"), true, "dijo que no");
assert.equal(saidNo([], "t"), false, "sin responder no es «no voy»");

// Resumen de una línea
assert.equal(goingSummary(ocho, ids, "t"), "Todos (8)");
assert.equal(goingSummary(ocho, ids.filter((x) => x !== "d"), "t"), "Todos menos Dani · 7 de 8");
assert.equal(goingSummary(ocho, ids.filter((x) => x !== "t"), "t"), "Todos menos tú · 7 de 8");
assert.equal(goingSummary(ocho, ["a", "c", "t"], "t"), "Tú, Ana y Clara", "hasta tres: con «Tú» primero");
assert.equal(goingSummary(ocho, ["a", "c", "l", "t", "m"], "t"), "Tú, Ana y 3 más", "más de tres");
assert.equal(goingSummary(ocho, ["m"], "t"), "Solo va Marcos");
assert.equal(goingSummary(ocho, ["t"], "t"), "Solo vas tú");
assert.equal(goingSummary(ocho, [], "t"), "Ya no va nadie");
assert.equal(goingSummary([tu, ana, clara], ["t", "a"], "t"), "Tú y Ana", "grupo pequeño: sin «todos menos»");

// «Van 4 · …»
assert.equal(goingLine(ocho, ["l", "m", "c", "t"], "t"), "Van 4 · Clara, Lucía, Marcos y tú", "en el orden de los miembros, y «tú» al final");
assert.equal(goingLine(ocho, ids.filter((x) => x !== "s"), "t"), "Van 7 de 8");
assert.equal(goingLine(ocho, ["s", "p"], "t"), "Van 2 · Sara y Pablo");

// Marca del itinerario
assert.deepEqual(itineraryMark(ids, ids, "t"), { kind: "todos", count: 8, youAreOut: false });
assert.deepEqual(itineraryMark(["c", "p", "s"], ids, "t"), { kind: "van", count: 3, youAreOut: true });
assert.deepEqual(itineraryMark([], ids, "t"), { kind: "nadie", count: 0, youAreOut: true });

// Permisos
assert.equal(canEditParticipant("t", "t", false), true, "uno mismo");
assert.equal(canEditParticipant("a", "t", false), false, "otra persona sin ser admin");
assert.equal(canEditParticipant("a", "t", true), true, "otra persona siendo admin");
assert.equal(canEditParticipant("a", null, true), false, "sin sesión");

console.log("participantes: ok");
