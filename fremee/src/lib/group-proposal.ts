/**
 * «Proponer al grupo» (tableros pg-* del canvas Chat · Bitácora): lógica pura, sin React ni red.
 * Dos tipos que se distinguen de un vistazo:
 *  - abierta: se apunta quien quiera; existe desde que se propone y quien propone va. Sin cierre.
 *  - todos: el grupo vota sí o no; gana la mayoría de quienes votan; empate = el plan sigue igual.
 *    Se cierra cuando votan todos o cuando quien propuso la cierra. Fechas y nombre, siempre «todos».
 *    Si el plan tiene «Propuestas aprobadas · Esperan al admin», la aprobada queda «pendiente» hasta que la acepta.
 */
import { firstName, listNames } from "./who-goes.ts";

export type GroupProposalTipo = "abierta" | "todos";
export type GroupProposalObjeto = "actividad" | "fechas" | "nombre";
export type GroupProposalEstado = "abierta" | "pendiente" | "aprobada" | "rechazada" | "empate" | "retirada";

/** El mensaje del chat (texto JSON, como el resto de momentos). Backend nuevo: plan_proposals. */
export type GroupProposalMoment = {
  type: "propuesta_grupo";
  tipo: GroupProposalTipo;
  objeto: GroupProposalObjeto;
  /** Actividad: «Calzada Romana». Fechas: «Mover el viaje al 5 – 7 dic». Nombre: «Cambiar el nombre del plan». */
  titulo: string;
  /** Línea de datos de una actividad: «Sáb 29 nov · 10:00 · Estación de Cercedilla». */
  detalle?: string | null;
  /** Fechas o nombre: «Vie 28 – dom 30 nov» → «Vie 5 – dom 7 dic». */
  antes?: string | null;
  despues?: string | null;
  propuesta_por: string;
  propuesta_por_nombre: string;
  estado: GroupProposalEstado;
  /** Resultado guardado al cerrar (los votos ya no cambian). */
  si?: number;
  no?: number;
  closed_at?: string;
  cierre?: "auto" | "manual";
  /** La actividad en el plan: la abierta desde el principio; la de todos, al aprobarse. */
  subplan_id?: number | null;
  /** «Día 2 · 10:00», para la pastilla «En el plan». */
  plan_dia?: string | null;
  /** Actividad votada sin día: si sale que sí, queda en «Sin fecha». */
  sin_dia?: boolean;
  /** Admin que no aceptó lo que el grupo había aprobado (queda «rechazada»). */
  vetada_por?: string | null;
  vetada_por_nombre?: string | null;
};

/** Una respuesta. En la abierta, «si» = «Me apunto» y «no» = «No voy» (activity_participants). */
export type GroupProposalAnswer = {
  userId: string;
  nombre: string;
  foto?: string | null;
  valor: "si" | "no";
};

export type Tally = { si: number; no: number; faltan: number; total: number };

/** Solo en grupos de 3 o más: entre dos no se vota. */
export const canProposeToGroup = (memberCount: number) => memberCount >= 3;

export function tally(answers: GroupProposalAnswer[], memberCount: number): Tally {
  const si = answers.filter((a) => a.valor === "si").length;
  const no = answers.filter((a) => a.valor === "no").length;
  const total = Math.max(memberCount, si + no);
  return { si, no, faltan: total - si - no, total };
}

/** Gana la mayoría de quienes votan; con empate (también 0 a 0) el plan sigue igual. */
export function outcome(si: number, no: number): "aprobada" | "rechazada" | "empate" {
  if (si > no) return "aprobada";
  if (no > si) return "rechazada";
  return "empate";
}

/** Al votar el último, se cierra sola. */
export const closesNow = (t: Tally) => t.faltan === 0;

/** Leyenda bajo la barra: «faltan 4 por votar» · «falta 1 por votar» · «han votado todos». */
export function missingLabel(faltan: number): string {
  if (faltan === 0) return "han votado todos";
  return faltan === 1 ? "falta 1 por votar" : `faltan ${faltan} por votar`;
}

/** Confirmación de «Cerrar votación»: «Ganaría el sí, 4 a 1 · faltan 3». */
export function closePreview(t: Tally): string {
  const r = outcome(t.si, t.no);
  const head = r === "empate"
    ? `Empate ${t.si} a ${t.no}: no entraría en el plan`
    : `Ganaría el ${r === "aprobada" ? "sí" : "no"}, ${Math.max(t.si, t.no)} a ${Math.min(t.si, t.no)}`;
  return t.faltan > 0 ? `${head} · ${t.faltan === 1 ? "falta 1" : `faltan ${t.faltan}`}` : head;
}

const who = (id: string, nombre: string, meId?: string | null, capital = true) =>
  id === meId ? (capital ? "Tú" : "tú") : firstName(nombre);

/** «Propuesta por Ana · aprobada 6 a 2» · «… · 2 a 5» · «… · 3 a 3 · empate». */
export function finalLine(p: Pick<GroupProposalMoment, "estado" | "propuesta_por" | "propuesta_por_nombre" | "si" | "no">, meId?: string | null): string {
  const by = p.propuesta_por === meId ? "Propuesta por ti" : `Propuesta por ${firstName(p.propuesta_por_nombre)}`;
  const si = p.si ?? 0;
  const no = p.no ?? 0;
  if (p.estado === "aprobada") return `${by} · aprobada ${si} a ${no}`;
  if (p.estado === "pendiente") return `${by} · ${si} a ${no}`;
  if (p.estado === "empate") return `${by} · ${si} a ${no} · empate`;
  if (p.estado === "rechazada") return `${by} · ${si} a ${no}`;
  return by;
}

/** Cabecera de la tarjeta cuando no sale adelante: por los votos o porque un admin no la ha aceptado. */
export function rejectedHead(p: Pick<GroupProposalMoment, "estado" | "vetada_por" | "vetada_por_nombre">, meId?: string | null): string {
  if (p.vetada_por) {
    const quien = p.vetada_por === meId ? "No la aceptaste" : `${firstName(p.vetada_por_nombre ?? "Un admin")} no la ha aceptado`;
    return `${quien} · el plan sigue igual`;
  }
  return p.estado === "empate" ? "Empate · el plan sigue igual" : "No sale adelante · el plan sigue igual";
}

/** Cabecera de la tarjeta: «Ana propone» · «Lucía la propone» (abierta) · «Tú propones». */
export function byLine(tipo: GroupProposalTipo, proposerId: string, proposerName: string, meId?: string | null): string {
  if (proposerId === meId) return tipo === "abierta" ? "Tú la propones" : "Tú propones";
  return tipo === "abierta" ? `${firstName(proposerName)} la propone` : `${firstName(proposerName)} propone`;
}

/** Etiqueta sobre la tarjeta (el tipo, en texto: no depende del color ni de la marca). */
export function typeLabel(tipo: GroupProposalTipo, objeto: GroupProposalObjeto): string {
  if (tipo === "abierta") return "Actividad abierta";
  if (objeto === "fechas") return "Para todos · cambiar las fechas";
  if (objeto === "nombre") return "Para todos · cambiar el nombre";
  return "Para todos · decide el grupo";
}

/**
 * Quién va a una actividad abierta (en orden de llegada, tú al final):
 * «Van 3 · Lucía, Marcos y Clara» · «Van 4 · Lucía, Marcos, Clara y tú» · «Por ahora solo va Pablo»
 * · «Van 7 de 8 · falta Sara por responder» · «Van 6 de 8».
 */
export function goingText(answers: GroupProposalAnswer[], memberCount: number, meId?: string | null, members?: Array<{ id: string; nombre: string }>): string {
  const going = answers.filter((a) => a.valor === "si");
  const n = going.length;
  if (n === 0) return "Por ahora no va nadie";
  const ordered = [...going.filter((a) => a.userId !== meId), ...going.filter((a) => a.userId === meId)];
  if (n === 1) return ordered[0].userId === meId ? "Por ahora solo vas tú" : `Por ahora solo va ${firstName(ordered[0].nombre)}`;
  const answered = new Set(answers.map((a) => a.userId));
  const pending = (members ?? []).filter((m) => !answered.has(m.id));
  if (n >= 5 && pending.length === 1) {
    const p = pending[0];
    return `Van ${n} de ${memberCount} · ${p.id === meId ? "faltas tú" : `falta ${firstName(p.nombre)}`} por responder`;
  }
  if (n <= 4) return `Van ${n} · ${listNames(ordered.map((a) => who(a.userId, a.nombre, meId, false)).map((s, i) => (i === 0 ? s.charAt(0).toUpperCase() + s.slice(1) : s)))}`;
  return `Van ${n} de ${memberCount}`;
}

/**
 * Clases de la marca en la espina (las pinta la fila del chat, como las encuestas):
 * abierta = círculo con punto (nodo del itinerario) · para todos = rombo hueco · aprobada = rombo lleno
 * · rechazada/empate = rombo gris · retirada = rombo discontinuo.
 */
export function proposalSpine(p: Pick<GroupProposalMoment, "tipo" | "estado">): { className: string; dot: boolean } {
  if (p.tipo === "abierta" && p.estado !== "retirada") {
    return { className: "left-[20px] top-[8px] size-[16px] rounded-full border-2 border-[var(--primary)] bg-[var(--bg)]", dot: true };
  }
  switch (p.estado) {
    case "pendiente":
    case "abierta": return { className: "left-[23px] top-[10px] size-[9px] rotate-45 border border-[var(--primary)] bg-[var(--bg)]", dot: false };
    case "aprobada": return { className: "rombo-sello left-[20px] top-[18px] size-[14px] rotate-45 rounded-[2px] border-2 border-[var(--primary)] bg-[var(--primary)]", dot: false };
    case "retirada": return { className: "left-[22px] top-[17px] size-[9px] rotate-45 border-2 border-dashed border-[var(--text-secondary)] bg-[var(--bg)]", dot: false };
    case "rechazada":
    case "empate": return { className: "left-[20px] top-[18px] size-[14px] rotate-45 rounded-[2px] border-2 border-[var(--text-secondary)] bg-[var(--bg)]", dot: false };
  }
}

/** Texto para la lista de Mensajes y la cita de una respuesta. */
export function proposalPreview(p: GroupProposalMoment): string {
  if (p.estado === "retirada") return `Propuesta retirada · ${p.titulo}`;
  if (p.estado === "aprobada") return `Aprobada · ${p.titulo}`;
  if (p.estado === "pendiente") return `Falta un admin · ${p.titulo}`;
  if (p.estado === "rechazada" || p.estado === "empate") return `No sale adelante · ${p.titulo}`;
  return p.tipo === "abierta" ? `Actividad abierta · ${p.titulo}` : `Para todos · ${p.titulo}`;
}

// ── fechas del plan ───────────────────────────────────────────────────────────

const DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

/** «2026-12-05» como fecha local (sin desfase de zona). */
function day(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Días entre dos fechas, ambos incluidos. */
export function tripDays(inicio: string, fin: string): number {
  return Math.round((day(fin).getTime() - day(inicio).getTime()) / 86_400_000) + 1;
}

/** «Vie 5 – dom 7 dic» · «Vie 28 nov – dom 7 dic» · «Sáb 6 dic». */
export function tripRangeLabel(inicio: string, fin: string): string {
  const a = day(inicio);
  const b = day(fin);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (a.getTime() === b.getTime()) return `${cap(DOW[a.getDay()])} ${a.getDate()} ${MON[a.getMonth()]}`;
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `${cap(DOW[a.getDay()])} ${a.getDate()}${sameMonth ? "" : ` ${MON[a.getMonth()]}`} – ${DOW[b.getDay()]} ${b.getDate()} ${MON[b.getMonth()]}`;
}

export type ProposeDraft =
  | { objeto: "actividad"; tipo: GroupProposalTipo; titulo: string; dia: string; hora: string; sitio: string; lat?: number | null; lng?: number | null }
  | { objeto: "fechas"; tipo: "todos"; inicio: string; fin: string }
  | { objeto: "nombre"; tipo: "todos"; nombre: string };

/**
 * Lo que se guarda en la propuesta. Sin día no lleva horas; sin hora, a las 10:00 durante una hora.
 * `ideaId`: la idea de «Sin fecha» que se vota.
 */
export function proposalPayload(d: ProposeDraft, plan: { inicio_at: string; fin_at: string }, ideaId?: number | null): Record<string, unknown> {
  if (d.objeto === "nombre") return { nombre: d.nombre };
  if (d.objeto === "fechas") {
    // El viaje conserva su hora de salida y de vuelta.
    const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Madrid" });
    return {
      inicio_at: new Date(`${d.inicio}T${hora(plan.inicio_at)}:00`).toISOString(),
      fin_at: new Date(`${d.fin}T${hora(plan.fin_at)}:00`).toISOString(),
    };
  }
  const base = { titulo: d.titulo, lugar: d.sitio, lat: d.lat ?? null, lng: d.lng ?? null, ...(ideaId ? { idea_id: ideaId } : {}) };
  if (!d.dia) return base;
  const start = new Date(`${d.dia}T${d.hora || "10:00"}:00`);
  return { ...base, inicio_at: start.toISOString(), fin_at: new Date(start.getTime() + 3_600_000).toISOString() };
}

/** Los días del plan para elegir: «Sáb 29 nov · Día 2». */
export function proposeDays(inicio: string, fin: string): Array<{ value: string; label: string }> {
  const days: Array<{ value: string; label: string }> = [];
  for (let t = Date.parse(inicio.slice(0, 10)), n = 1; t <= Date.parse(fin.slice(0, 10)) && n <= 60; t += 86_400_000, n++) {
    const iso = new Date(t).toISOString().slice(0, 10);
    days.push({ value: iso, label: `${tripRangeLabel(iso, iso)} · Día ${n}` });
  }
  return days;
}

/** Lo que impide enviar la propuesta, o null. */
export function validateDraft(d: ProposeDraft, current: { inicio: string; fin: string; nombre: string }): string | null {
  if (d.objeto === "actividad") {
    if (!d.titulo.trim()) return "Escribe qué propones.";
    // Sin día se vota si se hace; «Abierta» entra ya en el plan, así que lo necesita.
    if (!d.dia && d.tipo === "abierta") return "Elige el día.";
    return null;
  }
  if (d.objeto === "fechas") {
    if (!d.inicio || !d.fin) return "Elige las nuevas fechas.";
    if (day(d.fin) < day(d.inicio)) return "La vuelta no puede ser antes de la ida.";
    if (d.inicio === current.inicio.slice(0, 10) && d.fin === current.fin.slice(0, 10)) return "Son las mismas fechas que ya tiene el plan.";
    return null;
  }
  const n = d.nombre.trim();
  if (!n) return "Escribe el nombre nuevo.";
  if (n === current.nombre.trim()) return "Es el mismo nombre que ya tiene el plan.";
  if (n.length > 60) return "Como mucho 60 caracteres.";
  return null;
}
