import assert from "node:assert/strict";
import test from "node:test";
import { markParkedExpenses, moveWithExpensesText, ideaVote } from "../src/components/plans/ideas/ideasModel.ts";

const idea = { titulo: "Surf", subplan_id: 7 } as never;

test("los gastos de una actividad en «Sin fecha» lo indican", () => {
  const gastos = [{ subplan_id: 7, subplan_titulo: "Surf" }, { subplan_id: 8, subplan_titulo: "Cena" }, { subplan_id: null, subplan_titulo: null }];
  assert.deepEqual(markParkedExpenses(gastos, [idea]).map((g) => g.subplan_titulo), ["Surf (Sin fecha)", "Cena", null]);
});

test("una idea que nunca fue actividad no marca nada", () => {
  const gastos = [{ subplan_id: null, subplan_titulo: null }];
  assert.equal(markParkedExpenses(gastos, [{ titulo: "Sintra", subplan_id: null } as never])[0].subplan_titulo, null);
});

test("aviso al pasar a «Sin fecha»", () => {
  assert.equal(moveWithExpensesText(1, "60,00 €"), "Tiene un gasto de 60,00 €. Se queda con la idea.");
  assert.equal(moveWithExpensesText(3, "80,00 €"), "Tiene 3 gastos por 80,00 €. Se quedan con la idea.");
});

test("lo que ha dicho el grupo: en votación manda sobre aprobada", () => {
  const v = (votacion_id: number | null, si: number | null, por_aceptar = false) =>
    ideaVote({ votacion_id, por_aceptar, aprobada_si: si, aprobada_no: si === null ? null : 1 });
  assert.equal(v(null, null), null);
  assert.equal(v(null, 4)?.texto, "Aprobada · 4 a 1");
  assert.equal(v(3, 4)?.texto, "En votación");
  assert.equal(v(3, null, true)?.texto, "Falta un admin");
});
