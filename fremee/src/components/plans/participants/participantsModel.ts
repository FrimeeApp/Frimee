/**
 * Participantes por actividad: reglas de datos (sin red ni React).
 * Los textos («Todos (8)», «Tú, Ana y 3 más»…) están en lib/who-goes.ts.
 *
 * Una actividad en modo «todos» con la lista vacía quiere decir «van todos»: pasa al crearla en el cliente,
 * antes de recargar la lista desde el servidor.
 */
import type { ParticipanteRow, SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";

type WithParticipants = Pick<SubplanRow, "participantes_modo" | "participantes">;

/** Quién va a la actividad, de entre los miembros del plan (en el orden de los miembros). */
export function goingIds(sub: WithParticipants, memberIds: string[]): string[] {
  if (sub.participantes_modo === "todos" && sub.participantes.length === 0) return memberIds;
  const going = new Set(sub.participantes.filter((p) => p.estado === "PARTICIPA").map((p) => p.user_id));
  return memberIds.filter((id) => going.has(id));
}

/** ¿Va esta persona? Sin lista y en modo «todos» (anterior al relleno), va todo el mundo. */
export function goesMe(sub: WithParticipants, userId: string): boolean {
  if (sub.participantes_modo === "todos" && sub.participantes.length === 0) return true;
  return sub.participantes.some((p) => p.user_id === userId && p.estado === "PARTICIPA");
}

export function isGoing(sub: WithParticipants, userId: string, memberIds: string[]): boolean {
  return goingIds(sub, memberIds).includes(userId);
}

/** Se apuntó y dijo que no va (distinto de «sin responder», que no tiene fila). */
export function saidNo(participantes: ParticipanteRow[], userId: string): boolean {
  return participantes.some((p) => p.user_id === userId && p.estado === "RECHAZADO");
}

/**
 * ¿Hay alguien que vaya a las dos actividades? Solo entonces tiene sentido un trayecto entre ellas: si una la hacen
 * unas personas y la otra otras, no hay nadie que vaya de una a otra. «Todos» sin lista (anterior al relleno) = todo el mundo.
 */
export function sharesPeople(a: WithParticipants, b: WithParticipants): boolean {
  const going = (x: WithParticipants) =>
    x.participantes_modo === "todos" && x.participantes.length === 0
      ? null
      : new Set(x.participantes.filter((p) => p.estado === "PARTICIPA").map((p) => p.user_id));
  const ga = going(a);
  const gb = going(b);
  if (!ga && !gb) return true;
  if (!ga) return (gb as Set<string>).size > 0;
  if (!gb) return ga.size > 0;
  for (const id of ga) if (gb.has(id)) return true;
  return false;
}

/** Quién va a una actividad: null = todo el mundo («todos» sin lista, anterior al relleno). */
function peopleOf(x: WithParticipants): Set<string> | null {
  return x.participantes_modo === "todos" && x.participantes.length === 0
    ? null
    : new Set(x.participantes.filter((p) => p.estado === "PARTICIPA").map((p) => p.user_id));
}

/**
 * Trayectos del día, en el orden de las paradas: cada persona hace su recorrido y un trayecto une dos paradas si alguien
 * va de una a otra sin pasar antes por otra parada. Devuelve pares de posiciones [desde, hasta].
 *   Torre (7 personas) · Festival (solo tú) · Restelo (todos) → Festival→Restelo y Torre→Restelo, pero no Torre→Festival.
 * Dos paradas de la misma actividad (un vuelo y su destino) se unen siempre que sean seguidas.
 */
export function connectionEdges(items: (WithParticipants & { id: number })[]): [number, number][] {
  const sets = items.map(peopleOf);
  const known = new Set<string>();
  for (const s of sets) if (s) s.forEach((id) => known.add(id));
  // «Todo el mundo» = los conocidos más «el resto»: así quitar a unos pocos nunca deja el conjunto vacío.
  const asSet = (s: Set<string> | null) => s ?? new Set([...known, "*"]);
  const edges: [number, number][] = [];
  for (let j = 1; j < items.length; j++) {
    for (let i = j - 1; i >= 0; i--) {
      if (items[i].id === items[j].id) {
        if (i === j - 1) edges.push([i, j]);
        continue;
      }
      const candidates = new Set([...asSet(sets[i])].filter((id) => asSet(sets[j]).has(id)));
      for (let k = i + 1; k < j && candidates.size > 0; k++) asSet(sets[k]).forEach((id) => candidates.delete(id));
      if (candidates.size > 0) edges.push([i, j]);
    }
  }
  return edges;
}

/** Quién puede cambiar la lista de otra persona: solo un admin del plan. A uno mismo, cualquiera del plan. */
export function canEditParticipant(targetId: string, meId: string | null | undefined, isAdmin: boolean): boolean {
  if (!meId) return false;
  return targetId === meId || isAdmin;
}

// ── Vista «Solo lo mío» del itinerario (tableros vm-*) ───────────────────────────────────

export type ItineraryView = "grupo" | "mio";
/** «mine»: voy. «pending»: abierta sin responder y sin empezar (se queda a la vista). «group»: el resto. */
export type ViewKind = "mine" | "pending" | "group";

export function viewKind(sub: WithParticipants & { inicio_at: string }, meId: string, now: Date = new Date()): ViewKind {
  if (goesMe(sub, meId)) return "mine";
  const pending = sub.participantes_modo === "abierta" && !saidNo(sub.participantes, meId) && new Date(sub.inicio_at) > now;
  return pending ? "pending" : "group";
}

/** El selector solo tiene sentido si en el plan hay algo a lo que no voy. */
export function hasSomethingNotMine(rows: WithParticipants[], meId: string | null | undefined): boolean {
  return Boolean(meId) && rows.some((r) => !goesMe(r, meId!));
}

/**
 * Para cada actividad mía, la mía anterior ese día. `sameAsGroup`: es también la inmediatamente anterior del grupo,
 * así que el trayecto guardado vale; si no, hay que calcularlo aparte (y no guardarlo).
 * `dayRows`: todas las actividades del día, en orden.
 */
export function myPreviousStops<T extends WithParticipants & { id: number }>(
  dayRows: T[],
  meId: string,
): Map<number, { from: T; sameAsGroup: boolean }> {
  const out = new Map<number, { from: T; sameAsGroup: boolean }>();
  let last = -1;
  dayRows.forEach((row, i) => {
    if (!goesMe(row, meId)) return;
    if (last >= 0) out.set(row.id, { from: dayRows[last], sameAsGroup: last === i - 1 });
    last = i;
  });
  return out;
}
