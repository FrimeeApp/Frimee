/**
 * Participantes por actividad: reglas puras (sin red ni React). Los textos son los de `pa-sistema` del tablero.
 *
 * Una actividad en modo «todos» con la lista vacía quiere decir «van todos»: pasa al crearla en el cliente,
 * antes de recargar la lista desde el servidor.
 */
import type { ParticipanteRow, SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";

export type Person = { id: string; name: string; avatarUrl?: string | null };

/** Quién va a la actividad, de entre los miembros del plan (en el orden de los miembros). */
export function goingIds(sub: Pick<SubplanRow, "participantes_modo" | "participantes">, memberIds: string[]): string[] {
  if (sub.participantes_modo === "todos" && sub.participantes.length === 0) return memberIds;
  const going = new Set(sub.participantes.filter((p) => p.estado === "PARTICIPA").map((p) => p.user_id));
  return memberIds.filter((id) => going.has(id));
}

export function isGoing(sub: Pick<SubplanRow, "participantes_modo" | "participantes">, userId: string, memberIds: string[]): boolean {
  return goingIds(sub, memberIds).includes(userId);
}

/** Se apuntó y dijo que no va (distinto de «sin responder», que no tiene fila). */
export function saidNo(participantes: ParticipanteRow[], userId: string): boolean {
  return participantes.some((p) => p.user_id === userId && p.estado === "RECHAZADO");
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

function list(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/**
 * Resumen de una línea de quién va (campo «Quién va» y detalle).
 *   Todos (8) · Todos menos Dani · 7 de 8 · Tú, Ana y Clara · Tú, Ana y 3 más · Solo va Marcos · Solo vas tú · Ya no va nadie
 */
export function goingSummary(members: Person[], goingIdsList: string[], meId: string | null | undefined): string {
  const total = members.length;
  const going = members.filter((m) => goingIdsList.includes(m.id));
  const n = going.length;
  if (n === 0) return "Ya no va nadie";
  if (n === total) return `Todos (${total})`;

  const missing = members.filter((m) => !goingIdsList.includes(m.id));
  if (total >= 4 && missing.length <= 2) {
    return `Todos menos ${list(missing.map((m) => (m.id === meId ? "tú" : firstName(m.name))))} · ${n} de ${total}`;
  }

  if (n === 1) return going[0].id === meId ? "Solo vas tú" : `Solo va ${firstName(going[0].name)}`;

  // Tú primero.
  const ordered = [...going].sort((a, b) => Number(b.id === meId) - Number(a.id === meId));
  const names = ordered.map((m) => (m.id === meId ? "Tú" : firstName(m.name)));
  if (n <= 3) return list(names);
  return `${names[0]}, ${names[1]} y ${n - 2} más`;
}

/** «Van 4 · Lucía, Marcos, Clara y tú» o «Van 7 de 8» para listas largas (tarjeta del chat y detalle). */
export function goingLine(members: Person[], goingIdsList: string[], meId: string | null | undefined): string {
  const going = members.filter((m) => goingIdsList.includes(m.id));
  const n = going.length;
  if (n === 0) return "Ya no va nadie";
  const me = going.some((m) => m.id === meId);
  const others = going.filter((m) => m.id !== meId).map((m) => firstName(m.name));
  if (n > 4) return `Van ${n} de ${members.length}`;
  const names = me ? [...others, "tú"] : others;
  return `Van ${n} · ${list(names)}`;
}

/** Marca del itinerario: «Todos», «Van 6» o «Van 3 · Tú no vas». */
export type ItineraryMark = { kind: "todos" | "van" | "nadie"; count: number; youAreOut: boolean };

export function itineraryMark(going: string[], memberIds: string[], meId: string | null | undefined): ItineraryMark {
  const count = going.length;
  const youAreOut = !!meId && memberIds.includes(meId) && !going.includes(meId);
  if (count === 0) return { kind: "nadie", count, youAreOut };
  if (count === memberIds.length) return { kind: "todos", count, youAreOut };
  return { kind: "van", count, youAreOut };
}

/** Quién puede cambiar la lista de otra persona: solo un admin del plan. A uno mismo, cualquiera del plan. */
export function canEditParticipant(targetId: string, meId: string | null | undefined, isAdmin: boolean): boolean {
  if (!meId) return false;
  return targetId === meId || isAdmin;
}
