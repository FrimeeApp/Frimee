"use client";

import { decidirPropuestaEndpoint } from "@/services/api/endpoints/propuestas.endpoint";
import Image from "next/image";
import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { X, Bell } from "lucide-react";
import { CloseButton, IconButton } from "@/components/ui/IconButton";
import {
  listNotificaciones,
  marcarNotificacionesLeidas,
  acceptFriendRequest,
  rejectFriendRequest,
  acceptPlanInvite,
  rejectPlanInvite,
  type NotificacionDto,
} from "@/services/api/repositories/notifications.repository";
import { responderSolicitudEndpoint } from "@/services/api/endpoints/chat.endpoint";
import { createRealtimeTopic } from "@/lib/realtime";
import { formatMoney } from "@/lib/formatters";
import { flightNotificationLabel, flightNotificationPath, type FlightNoticeMeta } from "@/components/flights/flight-links";

// ─── helpers ────────────────────────────────────────────────────────────────

const TIPO_LABELS: Record<string, string> = {
  follow: "ha empezado a seguirte.",
  like: "ha dado me gusta a tu plan.",
  comment: "ha comentado tu plan.",
  friend_request: "te ha enviado una solicitud de amistad.",
  friend_accept: "ha aceptado tu solicitud de amistad.",
  plan_invite: "te ha invitado a un plan.",
  mention: "te ha mencionado en un comentario.",
};

const N_TILDE_WORDS: Record<string, string> = {
  companera: "compañera",
  companeras: "compañeras",
  companero: "compañero",
  companeros: "compañeros",
  duena: "dueña",
  duenas: "dueñas",
  dueno: "dueño",
  duenos: "dueños",
  cumpleanos: "cumpleaños",
};

function preserveWordCase(source: string, replacement: string): string {
  if (source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

function normalizeNotificationText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\b(companera|companeras|companero|companeros|duena|duenas|dueno|duenos|cumpleanos)\b/gi, (match) => {
      const normalized = N_TILDE_WORDS[match.toLowerCase()];
      return normalized ? preserveWordCase(match, normalized) : match;
    });
}

/**
 * plan_added: «te ha añadido a Finde en Cercedilla.»; plan_join_request: «pide unirse a …» (to the
 * plan's admins). entity_id = {plan_id, destino, user_id?}.
 */
function planChatMeta(tipo: string, entityId: string | null): { planId: string | null; userId: string | null; label: string } {
  const verb = tipo === "plan_join_request" ? "pide unirse a" : "te ha añadido a";
  try {
    const meta = JSON.parse(entityId ?? "") as { plan_id?: string; destino?: string; user_id?: string };
    return { planId: meta.plan_id ?? null, userId: meta.user_id ?? null, label: `${verb} ${meta.destino ?? "tu plan"}.` };
  } catch {
    return { planId: null, userId: null, label: `${verb} un plan.` };
  }
}

/** poll_reopen: «te pide que votes en «¿Dónde vamos?».» entity_id = {chat_id, mensaje_id, pregunta}. */
function pollReopenMeta(entityId: string | null): { href: string | null; label: string } {
  try {
    const meta = JSON.parse(entityId ?? "") as { chat_id?: string; mensaje_id?: string; pregunta?: string };
    return {
      href: meta.chat_id ? `/messages?chat=${encodeURIComponent(meta.chat_id)}${meta.mensaje_id ? `&m=${encodeURIComponent(meta.mensaje_id)}` : ""}` : null,
      label: `Falta tu voto en «${meta.pregunta ?? "…"}».`,
    };
  } catch {
    return { href: null, label: "Falta tu voto en una encuesta." };
  }
}

/** poll_draw: «sorteó «¿Dónde vamos?» en Finde en la sierra: Madrid.» (who was not watching). */
function pollDrawMeta(entityId: string | null): { href: string | null; label: string } {
  try {
    const meta = JSON.parse(entityId ?? "") as { chat_id?: string; mensaje_id?: string; chat_nombre?: string; opcion?: string };
    return {
      href: meta.chat_id ? `/messages?chat=${encodeURIComponent(meta.chat_id)}${meta.mensaje_id ? `&m=${encodeURIComponent(meta.mensaje_id)}` : ""}` : null,
      label: `ha hecho un sorteo en ${meta.chat_nombre ?? "un chat"} y ha salido ${meta.opcion ?? "…"}.`,
    };
  } catch {
    return { href: null, label: "ha hecho un sorteo." };
  }
}

/** vuelo_*: entity_id = {origen, destino, ciudad, hora_salida, hora_llegada, chat_id | ticket_id}. */
function vueloMeta(tipo: string, entityId: string | null): { href: string | null; label: string } {
  let meta: FlightNoticeMeta = {};
  try {
    meta = JSON.parse(entityId ?? "") as FlightNoticeMeta;
  } catch {
    /* sin datos: el texto sale sin horas */
  }
  return { href: flightNotificationPath(tipo, meta), label: flightNotificationLabel(tipo, meta) ?? "" };
}

/**
 * actividad_apuntado / _salio / _anadido / _quitado / _sin_fecha y gasto_recalculado / gasto_revisar (participantes por actividad):
 * entity_id = {plan_id, subplan_id, actividad, plan_titulo, accion, cuando, concepto?, importe_antes?, importe_despues?}.
 */
function actividadMeta(tipo: string, entityId: string | null, sinAutor = false): { href: string | null; label: string } {
  let m: { plan_id?: string; actividad?: string; accion?: string; cuando?: string; concepto?: string; importe_antes?: number; importe_despues?: number; gastos?: number; total?: number; actividades?: number; plan_titulo?: string; por_fechas?: boolean; dias?: number[] } = {};
  try {
    m = JSON.parse(entityId ?? "") as typeof m;
  } catch {
    /* sin datos: el texto sale genérico */
  }
  const actividad = m.actividad ?? "una actividad";
  const concepto = m.concepto ?? "un gasto";
  const plan = m.plan_id ? `/plans/${m.plan_id}` : null;
  const gastos = plan ? `${plan}?tab=gastos` : null;
  switch (tipo) {
    case "actividad_apuntado": return { href: plan, label: `se ha apuntado a ${actividad}.` };
    case "actividad_salio": return { href: plan, label: `ya no va a ${actividad}.` };
    case "actividad_anadido": return { href: plan, label: `te ha añadido a ${actividad}${m.cuando ? `, que es el ${m.cuando}` : ""}.` };
    case "actividad_quitado": return { href: plan, label: `te ha quitado de ${actividad}.` };
    case "actividades_eliminadas": {
      const dias = m.dias ?? [];
      const cuales = dias.length > 1 ? `de los días ${dias.slice(0, -1).join(", ")} y ${dias[dias.length - 1]}` : `del día ${dias[0] ?? "que se ha quitado"}`;
      return { href: m.plan_id ? `${plan}?tab=itinerario` : null, label: `Al cambiar las fechas${m.plan_titulo ? ` de ${m.plan_titulo}` : ""} se han eliminado todas las actividades ${cuales}.` };
    }
    case "actividad_sin_fecha": {
      if (m.por_fechas) {
        const que = (m.actividades ?? 1) > 1 ? `${m.actividades} actividades en las que estabas han pasado` : `«${actividad}» ha pasado`;
        return { href: m.plan_id ? `${plan}?ideas=1` : null, label: `Al cambiar las fechas${m.plan_titulo ? ` de ${m.plan_titulo}` : ""}, ${que} a Sin fecha.` };
      }
      const suyos = !m.gastos ? "" : m.gastos === 1
        ? ` Su gasto de ${formatMoney(m.total ?? 0)} sigue apuntado.`
        : ` Sus gastos, ${formatMoney(m.total ?? 0)} en total, siguen apuntados.`;
      return { href: m.gastos ? gastos : plan, label: `ha dejado ${actividad} sin fecha.${suyos}` };
    }
    case "gasto_revisar": return { href: gastos, label: `${m.accion === "apuntado" ? "se ha apuntado a" : "ya no va a"} ${actividad}. Mira cómo se reparte «${concepto}».` };
    default: {
      // gasto_recalculado: con autor («Ana ya no va a …») o, si es para quien se ha movido, sin él (firma Frimee).
      const apuntado = m.accion === "apuntado";
      const motivo = sinAutor
        ? `te avisa de que, como ${apuntado ? "te has apuntado a" : "ya no vas a"} ${actividad}`
        : `${apuntado ? "se ha apuntado a" : "ya no va a"} ${actividad}, así que`;
      const cambio = typeof m.importe_antes === "number" && typeof m.importe_despues === "number"
        ? `«${concepto}» pasa de ${formatMoney(m.importe_antes)} a ${formatMoney(m.importe_despues)} por persona`
        : `cambia el reparto de «${concepto}»`;
      return { href: gastos, label: `${motivo}${sinAutor ? "," : ""} ${cambio}.` };
    }
  }
}

/** idea_nueva / idea_borrada / idea_con_dia («Sin fecha»): entity_id = {plan_id, plan_titulo, idea, total?, actividad?, inicio_at?}. */
function ideaMeta(tipo: string, entityId: string | null): { href: string | null; label: string } {
  let m: { plan_id?: string; plan_titulo?: string; idea?: string; total?: number; actividad?: string; inicio_at?: string } = {};
  try {
    m = JSON.parse(entityId ?? "") as typeof m;
  } catch {
    /* sin datos: el texto sale genérico */
  }
  if (tipo === "idea_con_dia") {
    const dia = m.inicio_at ? new Date(m.inicio_at).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" }).replace(",", "") : null;
    return { href: m.plan_id ? `/plans/${m.plan_id}?tab=itinerario` : null, label: `ha puesto «${m.actividad ?? "una idea"}»${dia ? ` el ${dia}` : " en el itinerario"}${m.plan_titulo ? `, en ${m.plan_titulo}` : ""}.` };
  }
  const href = m.plan_id ? `/plans/${m.plan_id}?ideas=1` : null;
  if (tipo === "idea_borrada") return { href, label: `ha borrado ${m.idea ? `tu idea «${m.idea}»` : "una idea tuya"}${m.plan_titulo ? ` de ${m.plan_titulo}` : ""}.` };
  const total = m.total ?? 1;
  return { href, label: `ha apuntado ${total > 1 ? `${total} ideas nuevas` : `la idea «${m.idea ?? "sin nombre"}»`}${m.plan_titulo ? ` en ${m.plan_titulo}` : ""}.` };
}

/**
 * propuesta_nueva / propuesta_resultado / propuesta_recordatorio / propuesta_pendiente (proponer al grupo):
 * entity_id = {plan_id, proposal_id, objeto, tipo, titulo, plan_titulo, resultado, si, no}.
 */
function propuestaMeta(tipo: string, entityId: string | null): { href: string | null; label: string; proposalId?: number } {
  let m: { proposal_id?: string; plan_id?: string; objeto?: string; tipo?: string; titulo?: string; resultado?: string; si?: number; no?: number } = {};
  try {
    m = JSON.parse(entityId ?? "") as typeof m;
  } catch {
    /* sin datos: el texto sale genérico */
  }
  const href = m.plan_id ? `/plans/${m.plan_id}?tab=chat` : null;
  const titulo = m.titulo ?? "una propuesta";
  const cuenta = typeof m.si === "number" && typeof m.no === "number" ? `${m.si} a ${m.no}` : "";
  const sujeto = m.objeto === "fechas" ? "El cambio de fechas" : `«${titulo}»`;
  if (tipo === "propuesta_nueva") {
    const que = m.objeto === "fechas" ? "cambiar las fechas del plan"
      : m.objeto === "nombre" ? `llamar al plan «${titulo}»`
      : m.tipo === "abierta" ? `${titulo}, para quien quiera apuntarse` : titulo;
    return { href, label: `propone ${que}.` };
  }
  if (tipo === "propuesta_pendiente") {
    const que = m.objeto === "fechas" ? "cambiar las fechas del plan" : m.objeto === "nombre" ? `llamar al plan «${titulo}»` : `«${titulo}»`;
    return { href, proposalId: Number(m.proposal_id) || undefined, label: `propuso ${que} y el grupo ha dicho que sí${cuenta ? ` por ${cuenta}` : ""}. Falta que lo aceptes.` };
  }
  if (tipo === "propuesta_recordatorio") {
    return { href, label: `está esperando tu voto sobre ${m.objeto === "fechas" ? "las fechas del plan" : `«${titulo}»`}.` };
  }
  if (m.resultado === "pendiente") return { href, label: `${sujeto} ha salido${cuenta ? ` por ${cuenta}` : " que sí"}. Falta que lo acepte un admin.` };
  if (m.resultado === "vetada") return { href, label: `Un admin no ha aceptado ${m.objeto === "fechas" ? "el cambio de fechas" : `«${titulo}»`}, así que el plan sigue igual.` };
  if (m.resultado === "aprobada") return { href, label: `${sujeto} sale adelante${cuenta ? ` por ${cuenta}` : ""}.` };
  if (m.resultado === "empate") return { href, label: `${sujeto} ha quedado en empate${cuenta ? ` (${cuenta})` : ""}, así que el plan sigue igual.` };
  return { href, label: `${sujeto} no sale adelante${cuenta ? ` (${cuenta})` : ""}, así que el plan sigue igual.` };
}

/** pago_marcado / pago_confirmado / pago_rechazado: entity_id = {plan_id, plan_titulo, importe, pago_id}. */
function pagoMeta(tipo: string, entityId: string | null): { href: string; label: string } {
  let importe = "";
  let plan = "";
  try {
    const meta = JSON.parse(entityId ?? "") as { importe?: number; plan_titulo?: string };
    if (typeof meta.importe === "number") importe = ` de ${formatMoney(meta.importe)}`;
    if (meta.plan_titulo) plan = ` en ${meta.plan_titulo}`;
  } catch {
    /* sin datos: el texto sale sin importe */
  }
  if (tipo === "pago_marcado") return { href: "/mis-gastos", label: `te ha marcado un pago${importe}${plan}.` };
  if (tipo === "pago_confirmado") return { href: "/mis-gastos", label: `ha confirmado tu pago${importe}${plan}.` };
  return { href: "/mis-gastos", label: `dice que no ha recibido tu pago${importe}${plan}, así que sigue pendiente.` };
}

function recordatorioLabel(entityId: string | null): string {
  try {
    const meta = JSON.parse(entityId ?? "") as { plan_titulo?: string; importe?: number; has_tasks?: boolean };
    const plan = meta.plan_titulo ? ` en ${meta.plan_titulo}` : "";
    const deuda = (meta.importe ?? 0) > 0.01;
    const tareas = meta.has_tasks;
    if (deuda && tareas) return normalizeNotificationText(`te recuerda que le debes ${formatMoney(meta.importe!)} y que tienes tareas pendientes${plan}.`);
    if (deuda) return normalizeNotificationText(`te recuerda que todavía le debes ${formatMoney(meta.importe!)}${plan}.`);
    return normalizeNotificationText(`te recuerda que tienes tareas pendientes${plan}.`);
  } catch {
    return "te ha enviado un recordatorio.";
  }
}

function recordatorioDeudaLabel(entityId: string | null): string {
  try {
    const meta = JSON.parse(entityId ?? "") as { mensaje?: string };
    return normalizeNotificationText(meta.mensaje ?? "Tienes deudas pendientes de un viaje pasado.");
  } catch {
    return "Tienes deudas pendientes de un viaje pasado.";
  }
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "ahora";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

export function groupByPeriod(notifs: NotificacionDto[]): { label: string; items: NotificacionDto[] }[] {
  // By calendar day in local time, not by hours: something from 23:00 is «Ayer» at 10:00.
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const DAY = 86_400_000;
  const groups: Record<string, NotificacionDto[]> = { Hoy: [], Ayer: [], "Esta semana": [], "Este mes": [], Anteriores: [] };
  for (const n of notifs) {
    const d = new Date(n.created_at);
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const daysAgo = Math.round((today - day) / DAY);
    if (daysAgo <= 0) groups["Hoy"].push(n);
    else if (daysAgo === 1) groups["Ayer"].push(n);
    else if (daysAgo < 7) groups["Esta semana"].push(n);
    else if (daysAgo < 30) groups["Este mes"].push(n);
    else groups["Anteriores"].push(n);
  }
  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

function Avatar({ src, name }: { src: string | null; name: string | null }) {
  const letter = (name ?? "?")[0].toUpperCase();
  if (src) {
    return <Image src={src} alt={name ?? ""} width={40} height={40} className="size-10 rounded-full border border-app object-cover shrink-0" unoptimized referrerPolicy="no-referrer" />;
  }
  return (
    <div className="size-10 rounded-full border border-app bg-[var(--surface-2)] flex items-center justify-center text-body-sm font-[var(--fw-medium)] shrink-0">
      {letter}
    </div>
  );
}

// ─── NotifItem ───────────────────────────────────────────────────────────────

export function NotificationsSkeleton() {
  return (
    <div className="flex flex-col gap-[var(--space-4)] px-[var(--space-4)] py-[var(--space-3)]" aria-label="Cargando notificaciones" role="status">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-[var(--space-3)]">
          <div className="skeleton-shimmer size-12 shrink-0 rounded-full" />
          <div className="skeleton-shimmer h-[14px] w-[148px] rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function NotifItem({
  n,
  onAction,
  onPlanAccepted,
  onNavigate,
  edgePadding = "default",
}: {
  n: NotificacionDto;
  onAction: (id: number) => void;
  onPlanAccepted?: (planId: string) => void;
  /** Opening a link from the item (a poll's «Ver» / «Votar»): the panel closes first. */
  onNavigate?: (href: string) => void;
  edgePadding?: "default" | "none";
}) {
  const [acting, setActing] = useState(false);
  const isFriendRequest = n.tipo === "friend_request" && n.actor_id;
  const isPlanInvite = n.tipo === "plan_invite" && n.entity_id;
  const added = n.tipo === "plan_added" || n.tipo === "plan_join_request" ? planChatMeta(n.tipo, n.entity_id) : null;
  const isJoinRequest = n.tipo === "plan_join_request" && Boolean(added?.planId && added.userId);
  const pollReopen = n.tipo === "sello_nuevo" ? { href: `/passport/new-stamp?plan=${n.entity_id}`, label: "" } : n.tipo === "poll_reopen" ? pollReopenMeta(n.entity_id) : n.tipo === "poll_draw" ? pollDrawMeta(n.entity_id) : n.tipo.startsWith("pago_") ? pagoMeta(n.tipo, n.entity_id) : n.tipo.startsWith("vuelo_") ? vueloMeta(n.tipo, n.entity_id) : null;
  // Participantes por actividad: el aviso de gasto para quien se ha movido llega sin autor y se firma como Frimee.
  const actividad = n.tipo.startsWith("actividad_") || n.tipo === "actividades_eliminadas" || n.tipo.startsWith("gasto_")
    ? actividadMeta(n.tipo, n.entity_id, !n.actor_id)
    : n.tipo.startsWith("propuesta_") ? propuestaMeta(n.tipo, n.entity_id)
    : n.tipo.startsWith("idea_") ? ideaMeta(n.tipo, n.entity_id) : null;
  const comoFrimee = n.tipo === "recordatorio_deuda" || n.tipo === "sello_nuevo" || n.tipo.startsWith("vuelo_propio_")
    || ((n.tipo === "gasto_recalculado" || n.tipo === "actividad_sin_fecha" || n.tipo === "actividades_eliminadas") && !n.actor_id) || n.tipo === "propuesta_resultado";
  // Lo que el grupo ha aprobado y espera a un admin se responde desde aquí.
  const pendingId = n.tipo === "propuesta_pendiente" ? propuestaMeta(n.tipo, n.entity_id).proposalId : undefined;
  const router = useRouter();
  const [joinError, setJoinError] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);
  const handleProposal = async (accept: boolean) => {
    if (!pendingId || acting) return;
    setActing(true);
    setDecideError(null);
    try {
      await decidirPropuestaEndpoint(pendingId, accept);
      onAction(n.id);
    } catch (e) {
      console.error("[notificaciones] decidir propuesta:", e);
      // Los mensajes de la base de datos ya vienen en español (por ejemplo, «La propuesta ya está resuelta»).
      const msg = (e as { code?: string; message?: string }).code === "22023" ? (e as { message: string }).message : null;
      setDecideError(msg ?? "No se pudo responder. Inténtalo otra vez.");
    } finally {
      setActing(false);
    }
  };
  const handleJoinRequest = async (accept: boolean) => {
    if (!added?.planId || !added.userId || acting) return;
    setActing(true);
    setJoinError(false);
    try {
      await responderSolicitudEndpoint(Number(added.planId), added.userId, accept);
      onAction(n.id);
    } catch (e) {
      console.error("[notificaciones] responder solicitud:", e);
      setJoinError(true);
    } finally {
      setActing(false);
    }
  };

  const handleFriend = async (accept: boolean) => {
    if (!n.actor_id || acting) return;
    setActing(true);
    try {
      if (accept) await acceptFriendRequest(n.actor_id);
      else await rejectFriendRequest(n.actor_id);
      onAction(n.id);
    } catch (e) {
      console.error(e);
    } finally {
      setActing(false);
    }
  };

  const handlePlanInvite = async (accept: boolean) => {
    if (!n.entity_id || acting) return;
    setActing(true);
    try {
      if (accept) {
        await acceptPlanInvite(Number(n.entity_id), n.id);
        onAction(n.id);
        onPlanAccepted?.(n.entity_id);
      } else {
        await rejectPlanInvite(Number(n.entity_id), n.id);
        onAction(n.id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setActing(false);
    }
  };

  return (
    <li
      className={`flex items-start gap-3 py-3 transition-colors ${edgePadding === "none" ? "px-0" : "px-5"} ${
        !n.leida ? "bg-[var(--surface)]" : "hover:bg-[var(--surface)]"
      }`}
    >
      <div className="relative shrink-0">
        {comoFrimee
          ? <div className="size-10 rounded-full border border-app bg-[var(--primary)]/15 flex items-center justify-center text-body-sm font-[var(--fw-semibold)] text-[var(--primary)] shrink-0">F</div>
          : <Avatar src={n.actor_foto} name={n.actor_nombre} />
        }
        {!n.leida && (
          <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-blue-500 border-2 border-[var(--bg)]" />
        )}
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-body-sm leading-snug">
              {comoFrimee ? (
                <>
                  <span className="font-[var(--fw-semibold)] text-[var(--primary)]">Frimee</span>
                  {" "}
                  <span className="text-muted">{actividad ? actividad.label : n.tipo.startsWith("vuelo_propio_") ? pollReopen?.label : n.tipo === "sello_nuevo" ? "Tu último viaje ya tiene sello en el pasaporte." : recordatorioDeudaLabel(n.entity_id)}</span>
                </>
              ) : (
                <>
                  {/* «Falta tu voto en …» reads on its own, without who reopened it. */}
                  {n.tipo !== "poll_reopen" && <><span className="font-[var(--fw-semibold)]">{n.actor_nombre ?? "Alguien"}</span>{" "}</>}
                  <span className="text-muted">
                    {added ? added.label : actividad ? actividad.label : pollReopen ? pollReopen.label : normalizeNotificationText(n.tipo === "recordatorio" ? recordatorioLabel(n.entity_id) : (TIPO_LABELS[n.tipo] ?? n.tipo))}
                  </span>
                </>
              )}
            </p>
            <p className="mt-0.5 text-caption text-muted">{timeAgo(n.created_at)}</p>
            {joinError && <p role="alert" className="mt-0.5 text-caption text-[var(--error)]">No se pudo responder. Inténtalo otra vez.</p>}
            {decideError && <p role="alert" className="mt-0.5 text-caption text-[var(--error)]">{decideError}</p>}
          </div>

          {n.tipo === "plan_added" && added?.planId && onPlanAccepted && (
            <button
              type="button"
              onClick={() => onPlanAccepted(added.planId!)}
              className="shrink-0 rounded-full border border-app px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-app transition-opacity hover:opacity-80"
            >
              Ver plan
            </button>
          )}
          {actividad?.href && !pendingId && (
            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate(actividad.href!) : router.push(actividad.href!))}
              className="shrink-0 rounded-full border border-app px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-app transition-opacity hover:opacity-80"
            >
              {n.tipo === "gasto_revisar" ? "Revisar gasto" : n.tipo === "propuesta_recordatorio" ? "Votar" : "Ver"}
            </button>
          )}
          {pollReopen?.href && (
            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate(pollReopen.href!) : router.push(pollReopen.href!))}
              className="shrink-0 rounded-full bg-[var(--primary)] px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-[var(--contrast)] transition-opacity hover:opacity-80"
            >
              {n.tipo === "poll_draw" || n.tipo === "sello_nuevo" || n.tipo.startsWith("pago_") || n.tipo.startsWith("vuelo_") ? "Ver" : "Votar"}
            </button>
          )}
          {pendingId && (
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleProposal(true)}
                className="rounded-full bg-[var(--primary)] px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-[var(--contrast)] transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                Aceptar
              </button>
              <IconButton disabled={acting} onClick={() => void handleProposal(false)} aria-label="No aceptar">
                <X className="size-5" aria-hidden />
              </IconButton>
            </div>
          )}
          {isJoinRequest && (
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleJoinRequest(true)}
                className="rounded-full bg-[var(--primary)] px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-[var(--contrast)] transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                Aceptar
              </button>
              <IconButton disabled={acting} onClick={() => void handleJoinRequest(false)} aria-label="Rechazar">
                <X className="size-5" aria-hidden />
              </IconButton>
            </div>
          )}
          {(isFriendRequest || isPlanInvite) && (
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={acting}
                onClick={() => void (isFriendRequest ? handleFriend(true) : handlePlanInvite(true))}
                className="rounded-full bg-[var(--primary)] px-3 py-1 text-[14px] font-[var(--fw-semibold)] text-[var(--contrast)] transition-opacity hover:opacity-80 disabled:opacity-50"
              >
                Aceptar
              </button>
              <IconButton
                disabled={acting}
                onClick={() => void (isFriendRequest ? handleFriend(false) : handlePlanInvite(false))}
                aria-label="Rechazar"
              >
                <X className="size-5" aria-hidden />
              </IconButton>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

// ─── panel ──────────────────────────────────────────────────────────────────

type Props = {
  open: boolean;
  onClose: () => void;
  onRead: () => void; // called when all are marked read → reset badge
  desktopPosition?: "left" | "right";
}

type NotificationsFeedProps = {
  active: boolean;
  onRead?: () => void;
  onPlanAccepted?: (planId: string) => void;
  onNavigate?: (href: string) => void;
  className?: string;
  edgePadding?: "default" | "none";
};

export function NotificationsFeed({
  active,
  onRead,
  onPlanAccepted,
  onNavigate,
  className = "flex-1 overflow-y-auto overscroll-contain",
  edgePadding = "default",
}: NotificationsFeedProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [notifs, setNotifs] = useState<NotificacionDto[]>([]);
  const [loading, setLoading] = useState(active);
  const [cursor, setCursor] = useState<number | undefined>();
  const [hasMore, setHasMore] = useState(true);
  const markedRef = useRef(false);

  const load = useCallback(async (cur?: number) => {
    if (!user) return;
    try {
      const data = await listNotificaciones(30, cur);
      setNotifs((prev) => (cur ? [...prev, ...data] : data));
      setHasMore(data.length === 30);
      if (data.length > 0) setCursor(data[data.length - 1].id);
    } catch (e) {
      console.error("[NotificationsPanel] load error:", e);
    }
  }, [user]);

  useEffect(() => {
    if (!active || !user) return;
    markedRef.current = false;
    const run = async () => {
      setLoading(true);
      try {
        await load();
      } finally {
        setLoading(false);
      }
    };
    void run();
  }, [active, user, load]);

  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      if (markedRef.current) return;
      markedRef.current = true;
      marcarNotificacionesLeidas()
        .then(() => {
          setNotifs((prev) => prev.map((n) => ({ ...n, leida: true })));
          onRead?.();
        })
        .catch((e) => console.error("[NotificationsPanel] marcar leidas error:", e));
    }, 1200);
    return () => clearTimeout(t);
  }, [active, onRead]);

  useEffect(() => {
    if (!user?.id) return;
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(createRealtimeTopic("notif-panel", user.id))
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notificaciones", filter: `user_id=eq.${user.id}` },
        () => { void load(); }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "notificaciones", filter: `user_id=eq.${user.id}` },
        () => { void load(); }
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, load]);

  const groups = groupByPeriod(notifs);
  const handlePlanAccepted = onPlanAccepted ?? ((planId: string) => router.push(`/plans/${planId}`));

  return (
    <div className={className}>
      {loading ? (
        <NotificationsSkeleton />
      ) : notifs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 px-6 text-center">
          <Bell className="size-12 opacity-20" aria-hidden />
          <p className="text-body-sm text-muted">No tienes notificaciones aún</p>
        </div>
      ) : (
        <>
          {groups.map(({ label, items }) => (
            <div key={label}>
              <p className={`${edgePadding === "none" ? "px-0" : "px-5"} pt-5 pb-2 text-body-sm font-[var(--fw-semibold)]`}>{label}</p>
              <ul>
                {items.map((n) => (
                  <NotifItem
                    key={n.id}
                    n={n}
                    edgePadding={edgePadding}
                    onAction={(id) =>
                      setNotifs((prev) => prev.filter((x) => x.id !== id))
                    }
                    onPlanAccepted={handlePlanAccepted}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </div>
          ))}

          {hasMore && (
            <div className="flex justify-center py-4">
              <button
                onClick={() => void load(cursor)}
                className="text-body-sm text-muted hover:text-app transition-colors"
              >
                Cargar más
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function NotificationsPanel({ open, onClose, onRead, desktopPosition = "right" }: Props) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const handleChange = () => {
      if (!mediaQuery.matches) onClose();
    };

    handleChange();
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [open, onClose]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, onClose]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  return (
    <>
      {/* Backdrop — only on desktop */}
      <div
        className={`fixed inset-0 bg-black/40 transition-opacity duration-200 hidden md:block ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        style={{ zIndex: "var(--z-modal)" }}
        aria-hidden="true"
      />

      {/* Panel — desktop only; mobile uses /notifications as a real screen. */}
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Notificaciones"
        aria-hidden={!open}
        className={`fixed inset-0 hidden h-dvh w-full flex-col bg-[var(--bg)] pb-safe transition-transform duration-300 [transition-timing-function:var(--ease-standard)] md:inset-auto md:top-0 md:flex md:max-w-[408px] md:shadow-elev-3 md:pb-0 ${
          open ? "pointer-events-auto translate-x-0" : "pointer-events-none translate-x-full"
        } ${
          desktopPosition === "left"
            ? `md:left-0 md:border-r md:border-[var(--border)] ${open ? "md:translate-x-0" : "md:-translate-x-full"}`
            : `md:right-0 md:border-l md:border-[var(--border)] ${open ? "md:translate-x-0" : "md:translate-x-full"}`
        }`}
        style={{ zIndex: "calc(var(--z-modal) + 1)" }}
      >
        {/* Header */}
        <div className="flex items-center gap-[var(--space-3)] border-b border-[var(--border)] px-[var(--space-4)] pb-[var(--space-3)] pt-[max(var(--space-2),env(safe-area-inset-top))] md:py-[var(--space-3)]">
          <h1 className="flex-1 text-[var(--font-h2)] font-[var(--fw-regular)] leading-[1.15] text-app">Notificaciones</h1>
          <CloseButton onClick={onClose} className="hidden md:inline-flex" />
        </div>

        <NotificationsFeed
          active={open}
          onRead={onRead}
          onPlanAccepted={(planId) => {
            onClose();
            router.push(`/plans/${planId}`);
          }}
          onNavigate={(href) => {
            onClose();
            router.push(href);
          }}
        />
      </div>
    </>
  );
}
