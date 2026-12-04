// npm run test:proponer
import { test } from "node:test";
import assert from "node:assert/strict";
import { byLine, canProposeToGroup, closePreview, finalLine, goingText, missingLabel, outcome, proposalPreview, tally, typeLabel, type GroupProposalAnswer, type GroupProposalMoment, proposalPayload, proposeDays } from "../src/lib/group-proposal.ts";

const ME = "t";
const MEMBERS = [
  { id: "t", nombre: "Cayetano Yeste" }, { id: "a", nombre: "Ana López" }, { id: "l", nombre: "Lucía Martín" },
  { id: "m", nombre: "Marcos Vidal" }, { id: "c", nombre: "Clara Ruiz" }, { id: "d", nombre: "Dani Pérez" },
  { id: "p", nombre: "Pablo Álvarez" }, { id: "s", nombre: "Sara Gil" },
];
const ans = (id: string, valor: "si" | "no"): GroupProposalAnswer => ({ userId: id, nombre: MEMBERS.find((m) => m.id === id)!.nombre, valor });

test("solo en grupos de 3 o más", () => {
  assert.equal(canProposeToGroup(2), false);
  assert.equal(canProposeToGroup(3), true);
});

test("recuento y quién falta", () => {
  assert.deepEqual(tally([ans("a", "si"), ans("c", "si"), ans("d", "si"), ans("p", "no")], 8), { si: 3, no: 1, faltan: 4, total: 8 });
  assert.equal(missingLabel(4), "faltan 4 por votar");
  assert.equal(missingLabel(1), "falta 1 por votar");
  assert.equal(missingLabel(0), "han votado todos");
});

test("gana la mayoría de quienes votan; empate = el plan sigue igual", () => {
  assert.equal(outcome(6, 2), "aprobada");
  assert.equal(outcome(2, 5), "rechazada");
  assert.equal(outcome(3, 3), "empate");
  assert.equal(outcome(0, 0), "empate");
});

test("vista previa de «Cerrar votación»", () => {
  assert.equal(closePreview({ si: 4, no: 1, faltan: 3, total: 8 }), "Ganaría el sí, 4 a 1 · faltan 3");
  assert.equal(closePreview({ si: 1, no: 2, faltan: 1, total: 4 }), "Ganaría el no, 2 a 1 · falta 1");
  assert.equal(closePreview({ si: 3, no: 3, faltan: 2, total: 8 }), "Empate 3 a 3: no entraría en el plan · faltan 2");
});

test("línea final del sello", () => {
  const base = { propuesta_por: "a", propuesta_por_nombre: "Ana López" };
  assert.equal(finalLine({ ...base, estado: "aprobada", si: 6, no: 2 }, ME), "Propuesta por Ana · aprobada 6 a 2");
  assert.equal(finalLine({ ...base, estado: "rechazada", si: 2, no: 5 }, ME), "Propuesta por Ana · 2 a 5");
  assert.equal(finalLine({ ...base, estado: "empate", si: 3, no: 3 }, ME), "Propuesta por Ana · 3 a 3 · empate");
  assert.equal(finalLine({ propuesta_por: "t", propuesta_por_nombre: "Cayetano", estado: "aprobada", si: 5, no: 3 }, ME), "Propuesta por ti · aprobada 5 a 3");
});

test("cabecera y etiqueta de tipo", () => {
  assert.equal(byLine("abierta", "l", "Lucía Martín", ME), "Lucía la propone");
  assert.equal(byLine("todos", "a", "Ana López", ME), "Ana propone");
  assert.equal(byLine("todos", "t", "Cayetano", ME), "Tú propones");
  assert.equal(typeLabel("abierta", "actividad"), "Actividad abierta");
  assert.equal(typeLabel("todos", "actividad"), "Para todos · decide el grupo");
  assert.equal(typeLabel("todos", "fechas"), "Para todos · cambiar las fechas");
  assert.equal(typeLabel("todos", "nombre"), "Para todos · cambiar el nombre");
});

test("quién va a una actividad abierta", () => {
  assert.equal(goingText([ans("l", "si"), ans("m", "si"), ans("c", "si")], 8, ME, MEMBERS), "Van 3 · Lucía, Marcos y Clara");
  assert.equal(goingText([ans("l", "si"), ans("t", "si"), ans("m", "si"), ans("c", "si")], 8, ME, MEMBERS), "Van 4 · Lucía, Marcos, Clara y tú");
  assert.equal(goingText([ans("p", "si")], 8, ME, MEMBERS), "Por ahora solo va Pablo");
  assert.equal(goingText([ans("t", "si")], 8, ME, MEMBERS), "Por ahora solo vas tú");
  const siete = ["c", "a", "l", "m", "t", "d", "p"].map((id) => ans(id, "si"));
  assert.equal(goingText(siete, 8, ME, MEMBERS), "Van 7 de 8 · falta Sara por responder");
  assert.equal(goingText(["c", "a", "l", "m", "t", "d"].map((id) => ans(id, "si")), 8, ME, MEMBERS), "Van 6 de 8");
});

test("vista previa para la lista de mensajes", () => {
  const p: GroupProposalMoment = { type: "propuesta_grupo", tipo: "todos", objeto: "actividad", titulo: "Calzada Romana", propuesta_por: "a", propuesta_por_nombre: "Ana", estado: "abierta" };
  assert.equal(proposalPreview(p), "Para todos · Calzada Romana");
  assert.equal(proposalPreview({ ...p, estado: "aprobada" }), "Aprobada · Calzada Romana");
  assert.equal(proposalPreview({ ...p, tipo: "abierta" }), "Actividad abierta · Calzada Romana");
});

import { tripDays, tripRangeLabel, validateDraft } from "../src/lib/group-proposal.ts";

test("fechas del plan", () => {
  assert.equal(tripRangeLabel("2026-12-05", "2026-12-07"), "Sáb 5 – lun 7 dic");
  assert.equal(tripRangeLabel("2026-11-27", "2026-11-29"), "Vie 27 – dom 29 nov");
  assert.equal(tripRangeLabel("2026-11-28", "2026-12-07"), "Sáb 28 nov – lun 7 dic");
  assert.equal(tripRangeLabel("2026-12-06", "2026-12-06"), "Dom 6 dic");
  assert.equal(tripDays("2026-12-05", "2026-12-07"), 3);
});

test("validación del borrador", () => {
  const cur = { inicio: "2026-11-28", fin: "2026-11-30", nombre: "Finde en la sierra" };
  assert.equal(validateDraft({ objeto: "actividad", tipo: "abierta", titulo: " ", dia: "2026-11-29", hora: "", sitio: "" }, cur), "Escribe qué propones.");
  assert.equal(validateDraft({ objeto: "actividad", tipo: "todos", titulo: "Bici", dia: "2026-11-29", hora: "17:00", sitio: "" }, cur), null);
  assert.equal(validateDraft({ objeto: "fechas", tipo: "todos", inicio: "2026-12-07", fin: "2026-12-05" }, cur), "La vuelta no puede ser antes de la ida.");
  assert.equal(validateDraft({ objeto: "fechas", tipo: "todos", inicio: "2026-11-28", fin: "2026-11-30" }, cur), "Son las mismas fechas que ya tiene el plan.");
  assert.equal(validateDraft({ objeto: "nombre", tipo: "todos", nombre: "Finde en la sierra" }, cur), "Es el mismo nombre que ya tiene el plan.");
  assert.equal(validateDraft({ objeto: "nombre", tipo: "todos", nombre: "Escapada a Cercedilla" }, cur), null);
});

test("sin día se puede votar «Para todos», no abrir la actividad", () => {
  const current = { inicio: "2026-12-05", fin: "2026-12-07", nombre: "Lisboa" };
  const base = { objeto: "actividad" as const, titulo: "Sintra", dia: "", hora: "", sitio: "" };
  assert.equal(validateDraft({ ...base, tipo: "todos" }, current), null);
  assert.equal(validateDraft({ ...base, tipo: "abierta" }, current), "Elige el día.");
});

test("lo que se guarda: sin día no lleva horas; con día y sin hora, una hora desde las 10", () => {
  const plan = { inicio_at: "2026-12-05T09:00:00Z", fin_at: "2026-12-07T18:00:00Z" };
  const base = { objeto: "actividad" as const, tipo: "todos" as const, titulo: "Sintra", hora: "", sitio: "" };
  assert.deepEqual(proposalPayload({ ...base, dia: "" }, plan, 7), { titulo: "Sintra", lugar: "", lat: null, lng: null, idea_id: 7 });
  const con = proposalPayload({ ...base, dia: "2026-12-06" }, plan);
  assert.equal(Date.parse(con.fin_at as string) - Date.parse(con.inicio_at as string), 3_600_000);
  assert.equal(new Date(con.inicio_at as string).getHours(), 10);
  assert.equal("idea_id" in con, false);
});

test("los días del plan para elegir", () => {
  const days = proposeDays("2026-12-05", "2026-12-07");
  assert.deepEqual(days.map((d) => d.value), ["2026-12-05", "2026-12-06", "2026-12-07"]);
  assert.equal(days[1].label, "Dom 6 dic · Día 2");
});

test("aprobada por el grupo y pendiente de un admin; si no la acepta, se dice quién", async () => {
  const { rejectedHead, proposalPreview, finalLine } = await import("../src/lib/group-proposal.ts");
  const base = { estado: "pendiente" as const, titulo: "Sintra", tipo: "todos" as const, propuesta_por: "ana", propuesta_por_nombre: "Ana Pérez", si: 4, no: 1 };
  assert.equal(proposalPreview(base as never), "Falta un admin · Sintra");
  assert.equal(finalLine(base, "yo"), "Propuesta por Ana · 4 a 1");
  assert.equal(rejectedHead({ estado: "rechazada" }), "No sale adelante · el plan sigue igual");
  assert.equal(rejectedHead({ estado: "rechazada", vetada_por: "m", vetada_por_nombre: "Marta Gil" }, "yo"), "Marta no la ha aceptado · el plan sigue igual");
  assert.equal(rejectedHead({ estado: "rechazada", vetada_por: "yo" }, "yo"), "No la aceptaste · el plan sigue igual");
});
