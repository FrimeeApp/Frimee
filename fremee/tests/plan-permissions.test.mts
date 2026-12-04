import assert from "node:assert/strict";
import test from "node:test";
import { ADMINS_ONLY, OPEN, adminNames, adminsOnlyCount, blockedPlans, planCan, startsOpen, visibleBlocks } from "../src/components/plans/permissions/permissionsModel.ts";

test("por defecto todos crean y editan, y borra quien lo creó", () => {
  const may = planCan(OPEN, false, "yo");
  assert.deepEqual([may.create, may.edit, may.expense], [true, true, true]);
  assert.equal(may.delete("yo"), true);
  assert.equal(may.delete("otra"), false);
  assert.equal(may.delete(null), false);
});

test("con todo para admins, un miembro no puede y un admin sí", () => {
  const member = planCan(ADMINS_ONLY, false, "yo");
  assert.deepEqual([member.create, member.edit, member.expense, member.delete("yo")], [false, false, false, false]);
  const admin = planCan(ADMINS_ONLY, true, "yo");
  assert.deepEqual([admin.create, admin.edit, admin.expense, admin.delete("otra")], [true, true, true, true]);
  assert.equal(adminsOnlyCount(ADMINS_ONLY), 4);
  assert.equal(adminsOnlyCount({ ...OPEN, gastos: "admins" }), 1);
});

test("nombres de los admins", () => {
  const people = [{ id: "a", nombre: "Ana Prueba" }, { id: "yo", nombre: "Álex" }, { id: "c", nombre: "Clara" }, { id: "d", nombre: "Dani" }];
  assert.equal(adminNames(people.slice(0, 2), "yo"), "tú y Ana");
  assert.equal(adminNames(people, "yo"), "tú, Ana y 2 más");
  assert.equal(adminNames([], "yo"), "");
});

test("al elegir plan solo salen donde puedo añadir", () => {
  const blocked = blockedPlans([
    { planId: 1, isAdmin: false, permissions: {} },
    { planId: 2, isAdmin: false, permissions: { crear: "admins" } },
    { planId: 3, isAdmin: true, permissions: ADMINS_ONLY },
    { planId: 4, isAdmin: false, permissions: { gastos: "admins" } },
  ]);
  assert.deepEqual([...blocked.create], [2]);
  assert.deepEqual([...blocked.expense], [4]);
});

test("ajustes: solo se ven los que ya funcionan, por bloques", () => {
  assert.deepEqual(visibleBlocks().map((g) => [g.block, g.rows.map((r) => r.key)]), [
    ["Gente", ["invitar", "entrar"]],
    ["Plan y actividades", ["crear", "editar", "borrar", "nuevas"]],
    ["Dinero", ["gastos"]],
    ["Propuestas", ["propuestas"]],
    ["Extras", ["frimee"]],
  ]);
  assert.deepEqual(visibleBlocks(new Set(["frimee"])).map((g) => g.block), ["Gente", "Plan y actividades", "Dinero", "Propuestas"]);
});

test("invitar es de los admins salvo que el plan diga «todos»", () => {
  assert.equal(planCan(OPEN, false, "yo").invite, false);
  assert.equal(planCan(OPEN, true, "yo").invite, true);
  assert.equal(planCan({ ...OPEN, invitar: "todos" }, false, "yo").invite, true);
  const blocked = blockedPlans([
    { planId: 1, isAdmin: false, permissions: {} },
    { planId: 2, isAdmin: false, permissions: { invitar: "todos" } },
    { planId: 3, isAdmin: true, permissions: {} },
  ]);
  assert.deepEqual([...blocked.invite], [1]);
});

test("actividades nuevas: abiertas solo si el plan lo dice, y nunca transporte ni alojamiento", () => {
  assert.equal(startsOpen(OPEN, "ACTIVIDAD"), false);
  const abierto = { ...OPEN, nuevas: "abierta" as const };
  assert.deepEqual(["ACTIVIDAD", "RESTAURANTE", "OTRO", null].map((t) => startsOpen(abierto, t)), [true, true, true, true]);
  assert.deepEqual(["VUELO", "COCHE", "HOTEL"].map((t) => startsOpen(abierto, t)), [false, false, false]);
});
