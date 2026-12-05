import type { IdeaRow } from "@/services/api/endpoints/ideas.endpoint";

/** Rules of «Sin fecha» (sf-* boards). Pure: no React. */

/** More interest first; on a tie, the newest. */
export function sortIdeas(ideas: IdeaRow[]): IdeaRow[] {
  return [...ideas].sort((a, b) => b.interesados.length - a.interesados.length || b.created_at.localeCompare(a.created_at));
}

/** What the group has said about it, if it has been proposed. */
export function ideaVote(idea: Pick<IdeaRow, "votacion_id" | "por_aceptar" | "aprobada_si" | "aprobada_no">): { estado: "votando" | "esperando" | "aprobada"; texto: string } | null {
  if (idea.votacion_id && idea.por_aceptar) return { estado: "esperando", texto: "Falta un admin" };
  if (idea.votacion_id) return { estado: "votando", texto: "En votación" };
  if (idea.aprobada_si != null) return { estado: "aprobada", texto: `Aprobada · ${idea.aprobada_si} a ${idea.aprobada_no ?? 0}` };
  return null;
}

/** «Excursión a Sintra, Surf en Carcavelos y 2 más» */
export function ideasPreview(ideas: IdeaRow[]): string {
  const top = sortIdeas(ideas).map((i) => i.titulo);
  return top.length <= 2 ? top.join(" y ") : `${top[0]}, ${top[1]} y ${top.length - 2} más`;
}

/** Who goes when it gets a day: those interested, unless that is nobody or everybody (null = all). */
export function defaultGoing(idea: IdeaRow, memberIds: string[]): string[] | null {
  const going = idea.interesados.filter((id) => memberIds.includes(id));
  return going.length === 0 || going.length === memberIds.length ? null : going;
}

/** Expenses of an activity that went back to «Sin fecha» say so next to its name. */
export function markParkedExpenses<G extends { subplan_id: number | null; subplan_titulo: string | null }>(gastos: G[], ideas: IdeaRow[]): G[] {
  const parked = new Map(ideas.filter((i) => i.subplan_id != null).map((i) => [i.subplan_id, i.titulo]));
  if (parked.size === 0) return gastos;
  return gastos.map((g) => (parked.has(g.subplan_id) ? { ...g, subplan_titulo: `${parked.get(g.subplan_id)} (Sin fecha)` } : g));
}

/** Lo que lleva dentro una actividad que pasa a «Sin fecha», o null si no lleva nada. */
export function moveWarningText(gastos: { count: number; total: string } | null, fotos: number): string | null {
  const g = gastos?.count ?? 0;
  const partes = [
    g === 1 ? `un gasto de ${gastos!.total}` : g > 1 ? `${g} gastos por ${gastos!.total}` : null,
    fotos === 1 ? "una foto puesta en ella" : fotos > 1 ? `${fotos} fotos puestas en ella` : null,
  ].filter(Boolean);
  if (partes.length === 0) return null;
  return `Tiene ${partes.join(" y ")}. ${g + fotos === 1 ? "Se queda" : "Se quedan"} con la idea.`;
}

/** Un enlace que se puede abrir: se añade «https://» a «www.algo.com»; lo que no es una web no se enlaza. */
export function normalizeLink(value: string): string {
  const v = value.trim();
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  return /^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(v) ? `https://${v}` : v;
}

export const webLink = (value: string | null | undefined): string | null => (value && /^https?:\/\//i.test(value) ? value : null);
