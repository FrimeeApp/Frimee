import assert from "node:assert/strict";
import test from "node:test";
import { markParkedExpenses, moveWarningText, normalizeLink, webLink, ideaVote } from "../src/components/plans/ideas/ideasModel.ts";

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
  assert.equal(moveWarningText(null, 0), null);
  assert.equal(moveWarningText({ count: 1, total: "60,00 €" }, 0), "Tiene un gasto de 60,00 €. Se queda con la idea.");
  assert.equal(moveWarningText({ count: 3, total: "80,00 €" }, 2), "Tiene 3 gastos por 80,00 € y 2 fotos puestas en ella. Se quedan con la idea.");
  assert.equal(moveWarningText(null, 1), "Tiene una foto puesta en ella. Se queda con la idea.");
});

test("enlaces: se completa la web y no se enlaza lo demás", () => {
  assert.equal(normalizeLink(" www.surf.pt/clases "), "https://www.surf.pt/clases");
  assert.equal(normalizeLink("http://surf.pt"), "http://surf.pt");
  assert.equal(normalizeLink("preguntar a Ana"), "preguntar a Ana");
  assert.equal(webLink("javascript:alert(1)"), null);
  assert.equal(webLink("https://surf.pt"), "https://surf.pt");
});

test("lo que ha dicho el grupo: en votación manda sobre aprobada", () => {
  const v = (votacion_id: number | null, si: number | null, por_aceptar = false) =>
    ideaVote({ votacion_id, por_aceptar, aprobada_si: si, aprobada_no: si === null ? null : 1 });
  assert.equal(v(null, null), null);
  assert.equal(v(null, 4)?.texto, "Aprobada · 4 a 1");
  assert.equal(v(3, 4)?.texto, "En votación");
  assert.equal(v(3, null, true)?.texto, "Falta un admin");
});
