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

/** Quién puede cambiar la lista de otra persona: solo un admin del plan. A uno mismo, cualquiera del plan. */
export function canEditParticipant(targetId: string, meId: string | null | undefined, isAdmin: boolean): boolean {
  if (!meId) return false;
  return targetId === meId || isAdmin;
}
