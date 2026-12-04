"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import {
  cerrarPropuestaEndpoint, decidirPropuestaEndpoint, fetchParticipantesDeEndpoint, fetchPropuestasEndpoint, recordarPropuestaEndpoint,
  retirarPropuestaEndpoint, votarPropuestaEndpoint, type PropuestaRow,
} from "@/services/api/endpoints/propuestas.endpoint";
import { setParticipanteEndpoint } from "@/services/api/endpoints/participantes.endpoint";
import { tripRangeLabel, type GroupProposalAnswer, type GroupProposalMoment } from "@/lib/group-proposal";

type Person = { id: string; nombre: string; profile_image: string | null };
type Going = Array<{ user_id: string; estado: "PARTICIPA" | "RECHAZADO" }>;

export type ProposalView = {
  row: PropuestaRow;
  moment: GroupProposalMoment;
  answers: GroupProposalAnswer[];
  /** Cuándo respondió cada persona, ya formateado («12:58»). */
  timeOf: Record<string, string>;
  busy: boolean;
  error: string | null;
  /** Se recordó hace menos de 12 h. */
  reminded: boolean;
};

const TZ = "Europe/Madrid";
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const ymd = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
const diaCorto = (iso: string) => {
  const s = new Date(iso).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).replace(/\./g, "").replace(",", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Los mensajes de la base de datos ya están en español y pensados para mostrarse. */
function errorText(e: unknown, what: string): string {
  if (typeof navigator !== "undefined" && !navigator.onLine) return `Sin conexión. ${what}`;
  const msg = (e as { message?: string })?.message ?? "";
  const legible = msg.length > 0 && msg.length < 120 && /^[A-ZÁÉÍÓÚ¿]/.test(msg) && !/^(PGRST|JWT|Fetch|Type)/.test(msg);
  return legible ? msg : `${what} Comprueba la conexión y vuelve a intentarlo.`;
}

/**
 * Las propuestas al grupo de un plan y lo que hace falta para pintarlas: la tarjeta de cada mensaje
 * {type: "propuesta_grupo"}, quién ha votado o va, y las acciones. Se actualiza en tiempo real.
 */
export function useGroupProposals(planId: number | null | undefined, people: Person[], plan: { inicio_at: string } | null | undefined, meId: string) {
  const [rows, setRows] = useState<PropuestaRow[]>([]);
  const [going, setGoing] = useState<Record<number, Going>>({});
  const [state, setState] = useState<Record<number, { busy: boolean; error: string | null }>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    if (!planId) return;
    try {
      const list = await fetchPropuestasEndpoint(planId);
      setRows(list);
      const subs = list.filter((r) => r.tipo === "abierta" && r.subplan_id && r.estado === "abierta").map((r) => r.subplan_id!);
      const part = await fetchParticipantesDeEndpoint(subs).catch(() => []);
      const by: Record<number, Going> = {};
      for (const p of part) (by[p.subplan_id] ??= []).push({ user_id: p.user_id, estado: p.estado });
      setGoing(by);
    } catch {
      /* se queda lo que había */
    }
  }, [planId]);

  const reloadSoon = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void reload(), 250);
  }, [reload]);

  useEffect(() => {
    if (!planId) return;
    void reload();
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`propuestas-${planId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_proposals", filter: `plan_id=eq.${planId}` }, reloadSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "proposal_votes" }, reloadSoon)
      .on("postgres_changes", { event: "*", schema: "public", table: "subplan_usuarios" }, reloadSoon)
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      void supabase.removeChannel(channel);
    };
  }, [planId, reload, reloadSoon]);

  const views = useMemo(() => {
    const byId = new Map<number, ProposalView>();
    const person = (id: string) => people.find((p) => p.id === id);
    const firstDay = plan?.inicio_at ? ymd(plan.inicio_at) : null;
    for (const r of rows) {
      const p = r.payload ?? {};
      const autor = person(r.created_by);
      const antesFechas = p.antes && typeof p.antes === "object" ? p.antes : null;
      const titulo = r.objeto === "actividad" ? p.titulo ?? "Actividad"
        : r.objeto === "nombre" ? "Cambiar el nombre del plan"
        : p.inicio_at && p.fin_at ? `Mover el viaje al ${tripRangeLabel(ymd(p.inicio_at), ymd(p.fin_at))}` : "Cambiar las fechas del plan";
      const detalle = r.objeto !== "actividad" ? null
        : [...(p.inicio_at ? [diaCorto(p.inicio_at), hhmm(p.inicio_at)] : ["Sin día"]), p.lugar].filter(Boolean).join(" · ");
      const antes = r.objeto === "nombre" ? (typeof p.antes === "string" ? p.antes : null)
        : antesFechas ? tripRangeLabel(ymd(antesFechas.inicio_at), ymd(antesFechas.fin_at)) : null;
      const despues = r.objeto === "nombre" ? p.nombre ?? null
        : r.objeto === "fechas" && p.inicio_at && p.fin_at ? tripRangeLabel(ymd(p.inicio_at), ymd(p.fin_at)) : null;
      let planDia: string | null = null;
      if (r.objeto === "actividad" && p.inicio_at && firstDay && (r.tipo === "abierta" || r.estado === "aprobada")) {
        const n = Math.round((Date.parse(ymd(p.inicio_at)) - Date.parse(firstDay)) / 86_400_000) + 1;
        planDia = `Día ${Math.max(1, n)} · ${hhmm(p.inicio_at)}`;
      }
      const moment: GroupProposalMoment = {
        type: "propuesta_grupo", tipo: r.tipo, objeto: r.objeto, titulo, detalle, antes, despues,
        propuesta_por: r.created_by, propuesta_por_nombre: autor?.nombre ?? "Alguien", estado: r.estado,
        si: r.votos_si ?? undefined, no: r.votos_no ?? undefined, closed_at: r.closed_at ?? undefined,
        subplan_id: r.subplan_id, plan_dia: planDia, sin_dia: r.objeto === "actividad" && !p.inicio_at,
        vetada_por: p.vetada_por ?? null, vetada_por_nombre: p.vetada_por ? person(p.vetada_por)?.nombre ?? null : null,
      };
      const timeOf: Record<string, string> = {};
      const answers: GroupProposalAnswer[] = [];
      const add = (userId: string, valor: "si" | "no", at?: string) => {
        const pe = person(userId);
        answers.push({ userId, nombre: pe?.nombre ?? "Alguien", foto: pe?.profile_image ?? null, valor });
        if (at) timeOf[userId] = hhmm(at);
      };
      if (r.tipo === "todos") for (const v of r.votos) add(v.user_id, v.valor, v.at);
      else for (const g of r.subplan_id ? going[r.subplan_id] ?? [] : []) add(g.user_id, g.estado === "PARTICIPA" ? "si" : "no");
      const s = state[r.id];
      byId.set(r.id, {
        row: r, moment, answers, timeOf, busy: s?.busy ?? false, error: s?.error ?? null,
        reminded: !!r.ultimo_recordatorio_at && Date.now() - Date.parse(r.ultimo_recordatorio_at) < 12 * 3_600_000,
      });
    }
    return byId;
  }, [rows, going, state, people, plan?.inicio_at]);

  /** Ejecuta una acción con «guardando» y error por propuesta; recarga al acabar. */
  const run = useCallback(async (id: number, what: string, fn: () => Promise<unknown>) => {
    setState((s) => ({ ...s, [id]: { busy: true, error: null } }));
    try {
      await fn();
      setState((s) => ({ ...s, [id]: { busy: false, error: null } }));
      await reload();
      return true;
    } catch (e) {
      setState((s) => ({ ...s, [id]: { busy: false, error: errorText(e, what) } }));
      return false;
    }
  }, [reload]);

  const answer = useCallback((v: ProposalView, valor: "si" | "no") =>
    run(v.row.id, "No se pudo guardar tu respuesta.", () =>
      v.row.tipo === "todos" ? votarPropuestaEndpoint(v.row.id, valor) : setParticipanteEndpoint(v.row.subplan_id!, meId, valor === "si")), [run, meId]);
  const close = useCallback((v: ProposalView) => run(v.row.id, "No se pudo cerrar la votación.", () => cerrarPropuestaEndpoint(v.row.id)), [run]);
  const withdraw = useCallback((v: ProposalView) => run(v.row.id, "No se pudo retirar la propuesta.", () => retirarPropuestaEndpoint(v.row.id)), [run]);
  const decide = useCallback((v: ProposalView, aceptar: boolean) =>
    run(v.row.id, aceptar ? "No se pudo aceptar la propuesta." : "No se pudo guardar tu respuesta.", () => decidirPropuestaEndpoint(v.row.id, aceptar)), [run]);
  const remind = useCallback((v: ProposalView) => run(v.row.id, "No se pudo enviar el recordatorio.", () => recordarPropuestaEndpoint(v.row.id)), [run]);

  return { views, reload, answer, close, withdraw, decide, remind };
}
