// npm run test:participantes
import assert from "node:assert/strict";
import { canEditParticipant, goesMe, goingIds, isGoing, saidNo } from "../src/components/plans/participants/participantsModel.ts";

const ids = ["t", "a", "c", "d", "l", "m", "s", "p"];
const ya = (go: string[]) => ({ participantes_modo: "elegidos" as const, participantes: go.map((user_id) => ({ user_id, estado: "PARTICIPA" as const })) });

assert.deepEqual(goingIds({ participantes_modo: "todos", participantes: [] }, ids), ids, "todos con la lista vacía: van todos");
assert.deepEqual(goingIds(ya(["t", "a"]), ids), ["t", "a"], "elegidos: solo los de la lista");
assert.deepEqual(goingIds({ participantes_modo: "todos", participantes: [{ user_id: "d", estado: "RECHAZADO" }, { user_id: "a", estado: "PARTICIPA" }] }, ids), ["a"], "con filas, manda la lista");
assert.deepEqual(goingIds(ya(["zz", "a"]), ids), ["a"], "alguien que ya no es del plan no cuenta");
assert.equal(isGoing(ya(["a"]), "t", ids), false);
assert.equal(isGoing(ya(["a"]), "a", ids), true);
assert.equal(saidNo([{ user_id: "t", estado: "RECHAZADO" }], "t"), true, "dijo que no");
assert.equal(saidNo([], "t"), false, "sin responder no es «no voy»");

assert.equal(canEditParticipant("t", "t", false), true, "uno mismo");
assert.equal(canEditParticipant("a", "t", false), false, "otra persona sin ser admin");
assert.equal(canEditParticipant("a", "t", true), true, "otra persona siendo admin");
assert.equal(canEditParticipant("a", null, true), false, "sin sesión");

assert.equal(goesMe({ participantes_modo: "todos", participantes: [] }, "t"), true, "«todos» sin lista: va todo el mundo");
assert.equal(goesMe(ya(["a"]), "t"), false, "elegidos sin mí: no voy");
assert.equal(goesMe(ya(["t"]), "t"), true, "elegidos conmigo: voy");
assert.equal(goesMe({ participantes_modo: "todos", participantes: [{ user_id: "t", estado: "RECHAZADO" }] }, "t"), false, "dije que no");

console.log("participantes: ok");
