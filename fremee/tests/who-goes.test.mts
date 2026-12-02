// npm run test:quien-va
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filterPeople, goingCountLabel, groupConflicts, listNames, orderPeople, overlapHeadline, relevantConflicts,
  validateWhoGoes, whoGoesDetail, whoGoesSummary, type WhoGoesPerson,
} from "../src/lib/who-goes.ts";

const ME = "t";
const PLAN: WhoGoesPerson[] = [
  { id: "s", nombre: "Sara Gil" }, { id: "a", nombre: "Ana López" }, { id: "t", nombre: "Cayetano Yeste" },
  { id: "c", nombre: "Clara Ruiz" }, { id: "d", nombre: "Dani Pérez" }, { id: "l", nombre: "Lucía Martín" },
  { id: "m", nombre: "Marcos Vidal" }, { id: "p", nombre: "Pablo Álvarez" },
];
const sel = (...ids: string[]) => new Set(ids);
const ALL = sel(...PLAN.map((p) => p.id));

test("listNames", () => {
  assert.equal(listNames([]), "");
  assert.equal(listNames(["Ana"]), "Ana");
  assert.equal(listNames(["Ana", "Clara"]), "Ana y Clara");
  assert.equal(listNames(["Tú", "Ana", "Clara"]), "Tú, Ana y Clara");
});

test("orderPeople: tú primero y el resto por nombre", () => {
  assert.deepEqual(orderPeople(PLAN, ME).map((p) => p.id), ["t", "a", "c", "d", "l", "m", "p", "s"]);
});

test("filterPeople: sin tildes, por cualquier palabra, «tu» te encuentra", () => {
  assert.deepEqual(filterPeople(PLAN, "alv", ME).map((p) => p.id), ["p"]);
  assert.deepEqual(filterPeople(PLAN, "LUCIA", ME).map((p) => p.id), ["l"]);
  assert.deepEqual(filterPeople(PLAN, "tú", ME).map((p) => p.id), ["t"]);
  assert.equal(filterPeople(PLAN, "  ", ME).length, 8);
});

test("resumen de una línea", () => {
  assert.equal(whoGoesSummary(PLAN, ALL, ME), "Todos (8)");
  assert.equal(whoGoesSummary(PLAN, sel(), ME), "Nadie marcado");
  assert.equal(whoGoesSummary(PLAN, sel("t"), ME), "Solo vas tú");
  assert.equal(whoGoesSummary(PLAN, sel("m"), ME), "Solo va Marcos");
  assert.equal(whoGoesSummary(PLAN, sel("c", "t", "a"), ME), "Tú, Ana y Clara");
  assert.equal(whoGoesSummary(PLAN, sel("t", "a", "c", "l", "m"), ME), "Tú, Ana y 3 más");
  assert.equal(whoGoesSummary(PLAN, sel("t", "a", "c", "l", "m", "p", "s"), ME), "Todos menos Dani");
  assert.equal(whoGoesSummary(PLAN, sel("a", "c", "d", "l", "m", "p"), ME), "Todos menos tú y Sara");
});

test("segunda línea del campo", () => {
  assert.equal(whoGoesDetail(PLAN, ALL, ME), "Tú, Ana, Clara y 5 más");
  assert.equal(whoGoesDetail(PLAN, sel("t", "a", "c", "l", "m"), ME), "5 de 8 · Dani, Pablo y Sara no van");
  assert.equal(whoGoesDetail(PLAN, sel("a", "c", "d", "l", "m", "p", "s"), ME), "7 de 8 · Tú no vas");
  assert.equal(whoGoesDetail(PLAN, sel("t", "a", "c", "d", "l", "m", "p"), ME), "7 de 8 · Sara no va");
  assert.equal(whoGoesDetail(PLAN, sel("t", "a"), ME), "2 de 8");
});

test("recuento corto", () => {
  assert.equal(goingCountLabel(PLAN, ALL, ME), "Todos");
  assert.equal(goingCountLabel(PLAN, sel("a", "c", "l", "m", "d", "s"), ME), "Van 6");
  assert.equal(goingCountLabel(PLAN, sel("m"), ME), "Solo va Marcos");
  assert.equal(goingCountLabel(PLAN, sel(), ME), "Ya no va nadie");
});

test("validación: al menos una persona", () => {
  assert.equal(validateWhoGoes(sel("a")), null);
  assert.equal(validateWhoGoes([]), "Marca al menos a una persona. Una actividad sin nadie no puede guardarse.");
});

test("solape: se agrupa por actividad", () => {
  const c = [
    { personId: "a", actividad: "Cena", subplanId: 1, horas: "21:00 – 23:00" },
    { personId: "d", actividad: "Cena", subplanId: 1, horas: "21:00 – 23:00" },
    { personId: "a", actividad: "Copas", subplanId: 2, horas: "23:00 – 00:30" },
  ];
  const g = groupConflicts(c);
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].personIds, ["a", "d"]);
  assert.deepEqual(g[1].personIds, ["a"]);
  assert.equal(overlapHeadline(c, PLAN, ME), "Ana y Dani ya tienen otras cosas a esa hora");
  assert.equal(overlapHeadline(c.slice(0, 2), PLAN, ME), "Ana y Dani ya tienen Cena a esa hora");
  assert.equal(overlapHeadline([c[0]], PLAN, ME), "Ana ya tiene Cena a esa hora");
});

test("solape: solo cuenta quien va y el titular se resume", () => {
  const conflicts = [
    { personId: "a", actividad: "Cena en La Latina" },
    { personId: "d", actividad: "Cena en La Latina" },
    { personId: "p", actividad: "Flamenco en Casa Patas" },
    { personId: "s", actividad: "Flamenco en Casa Patas" },
  ];
  assert.equal(overlapHeadline([], PLAN, ME), null);
  assert.equal(overlapHeadline(relevantConflicts(conflicts, sel("a", "t")), PLAN, ME), "Ana ya tiene Cena en La Latina a esa hora");
  assert.equal(overlapHeadline([{ personId: "t", actividad: "Cena en La Latina" }], PLAN, ME), "Tú ya tienes Cena en La Latina a esa hora");
  assert.equal(overlapHeadline(relevantConflicts(conflicts, sel("a", "d")), PLAN, ME), "Ana y Dani ya tienen Cena en La Latina a esa hora");
  assert.equal(overlapHeadline(conflicts, PLAN, ME), "Ana, Dani y 2 más ya tienen otras cosas a esa hora");
});
