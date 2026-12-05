"use client";

import { webLink } from "@/components/plans/ideas/ideasModel";
import { Fragment, useState } from "react";
import Image from "next/image";
import { Check, MapPin, Pencil, Plus, Users, Link as LinkIcon } from "lucide-react";
import type { SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";
import { buildGoogleMapsDirectionsUrl, buildWazeDirectionsUrl } from "@/config/external";
import { formatCompactRouteDistance, formatCompactRouteDuration } from "@/lib/route-formatters";
import { ACTIVITY_TYPE_OPTIONS, TRANSPORT_LLEGADA, TRANSPORT_MAP } from "@/app/(app)/plans/[id]/_components/AddSubplanSheet";
import { activityDone, hhmm, spanPill, spanRangeText, startsInMinutes, type Span } from "./itineraryModel";
import { NowLine } from "./parts";
import { WhoGoesBadge } from "@/components/plans/participants/WhoGoes";
import { goesMe, goingIds, sharesPeople, type ItineraryView } from "@/components/plans/participants/participantsModel";
import { GroupFold } from "./GroupFold";
import type { MyLeg } from "./useMyLegs";
import type { WhoGoesPerson } from "@/lib/who-goes";

type Props = {
  items: SubplanRow[];
  spans: Map<number, Span>;
  /** Plan finished: read only. */
  readOnly: boolean;
  canEdit: boolean;
  canCreate: boolean;
  /** Today, during the trip: «Hecho» on finished activities and «Empieza en…». */
  live: boolean;
  /** A day already lived during the trip: ticked nodes, without the «Hecho» pill. */
  pastDay: boolean;
  showNowLine: boolean;
  now: Date;
  addLabel: string;
  /** Miembros del plan y tú: para «Van 6» y «Tú no vas». */
  people?: WhoGoesPerson[];
  meId?: string | null;
  /** Apuntarte desde el propio itinerario (actividades a las que no vas). */
  onJoin?: (row: SubplanRow) => Promise<void> | void;
  editingTransporteId: number | null;
  onEditTransporte: (subplanId: number | null) => void;
  onTransporteChange: (subplanId: number, transporte: string | null) => void;
  onEdit: (row: SubplanRow) => void;
  onAdd: () => void;
  /** «Solo lo mío»: `items` son las mías y las abiertas sin responder. */
  view?: ItineraryView;
  /** Lo que no es mío ese día. */
  groupOnly?: SubplanRow[];
  /** Mi actividad anterior a cada una, y si coincide con la del grupo. */
  myPrevious?: Map<number, { from: SubplanRow; sameAsGroup: boolean }>;
  /** Trayectos calculados aparte, por actividad de llegada. */
  myLegs?: Map<number, MyLeg>;
  /** «No voy» a una actividad abierta. */
  onDecline?: (row: SubplanRow) => Promise<void> | void;
  /** The day also has activities without an hour, listed below. */
  hasUntimed?: boolean;
};

const TIME_COL = "w-[54px] sm:w-[82px] shrink-0 pr-[var(--space-2)]";

function TypeIcon({ tipo, className }: { tipo: string; className?: string }) {
  const opt = ACTIVITY_TYPE_OPTIONS.find((o) => o.value === tipo) ?? ACTIVITY_TYPE_OPTIONS[0];
  return <opt.Icon className={className} aria-hidden />;
}

/** One day's activities on the hour line, with the travel legs between them. */
export function DayTimeline({
  items, spans, readOnly, canEdit, canCreate, live, pastDay, showNowLine, now, addLabel, people = [], meId, onJoin,
  editingTransporteId, onEditTransporte, onTransporteChange, onEdit, onAdd,
  view = "grupo", groupOnly = [], myPrevious, myLegs, onDecline, hasUntimed = false,
}: Props) {
  const mineView = view === "mio" && Boolean(meId);
  const memberIds = people.map((p) => p.id);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [decliningId, setDecliningId] = useState<number | null>(null);
  const answer = async (row: SubplanRow, action: Props["onJoin"], setBusy: (id: number | null) => void) => {
    if (!action || joiningId !== null || decliningId !== null) return;
    setBusy(row.id);
    try {
      await action(row);
    } finally {
      setBusy(null);
    }
  };
  const join = (row: SubplanRow) => answer(row, onJoin, setJoiningId);
  const canJoin = Boolean(onJoin) && !readOnly && !pastDay;
  // Days already lived keep the pencil but not «Añadir actividad».
  const showAdd = !readOnly && canCreate && !pastDay;
  // The «Ahora» line goes before the first activity still to start.
  const nowIndex = showNowLine
    ? (() => {
        const i = items.findIndex((s) => new Date(s.inicio_at).getTime() > now.getTime());
        return i === -1 ? items.length : i;
      })()
    : -1;
  // Only the next activity says how long until it starts.
  const soonId = live ? items.find((s) => startsInMinutes(s, now) !== null)?.id : undefined;

  return (
    <div className="relative pl-0">
      {items.map((s, idx) => {
        const isLast = idx === items.length - 1;
        const nextRow = !isLast ? items[idx + 1] : null;
        // «Solo lo mío»: el trayecto va de mi actividad anterior a la siguiente mía, aunque haya una abierta entre medias.
        const mine = mineView && nextRow && goesMe(nextRow, meId!) ? myPrevious?.get(nextRow.id) : undefined;
        // Un trayecto distinto del grupo se enseña con sus propios datos y no se edita desde aquí.
        const ownLeg = Boolean(mine && !mine.sameAsGroup);
        const computed = ownLeg ? myLegs?.get(nextRow!.id) : undefined;
        const nextItem = ownLeg
          ? { ...nextRow!, duracion_viaje: computed?.duracion ?? null, distancia_viaje: computed?.distancia ?? null }
          : nextRow;
        const legReadOnly = readOnly || ownLeg || !canEdit;
        const nextTransporte = nextItem ? TRANSPORT_MAP[nextItem.transporte_llegada ?? ""] : null;
        const origin = mine?.from ?? s;
        const routeOrigin = origin.ubicacion_fin_nombre ?? origin.ubicacion_nombre ?? "";
        const routeDestination = nextItem?.ubicacion_nombre ?? "";
        // En avión o barco no hay ruta por carretera: ni enlace a Maps ni a Waze.
        const byRoad = !nextTransporte || nextTransporte.googleMode !== null;
        const connectorMapsUrl = nextTransporte && routeDestination && nextTransporte.googleMode
          ? buildGoogleMapsDirectionsUrl({ origin: routeOrigin, destination: routeDestination, travelMode: nextTransporte.googleMode })
          : "";
        const connectorWazeUrl = routeDestination && byRoad ? buildWazeDirectionsUrl(routeDestination) : "";
        const hasTravelMeta = !!(nextItem?.duracion_viaje || nextItem?.distancia_viaje);
        const span = spans.get(s.id);
        // Sin nadie que vaya de una a otra no hay trayecto: ni «¿Cómo llegas?» ni línea en el mapa.
        const connected = !nextItem || (mineView ? Boolean(mine) : sharesPeople(s, nextItem));
        // Quién va: si no vas, el nodo pasa a anillo gris (la marca no depende solo del color: lleva «Tú no vas»).
        const goingList = goingIds(s, memberIds);
        const notMine = Boolean(meId) && memberIds.includes(meId!) && !goingList.includes(meId!);
        const done = (live || pastDay) && activityDone(s, now);
        const soon = s.id === soonId ? startsInMinutes(s, now) : null;
        const pendingOpen = mineView && notMine;

        return (
          <Fragment key={s.id}>
            {idx === nowIndex && <NowLine now={now} />}
            <div>
              <div className="relative flex gap-0 pb-[var(--space-2)]">
                <div className={`${TIME_COL} pt-[2px] text-right`}>
                  {s.all_day ? (
                    <span className="block text-[14px] font-[var(--fw-medium)] leading-[1.1] tracking-[0.01em] text-muted">Sin hora</span>
                  ) : span ? (
                    <span className="block tabular-nums text-caption font-[var(--fw-medium)] tracking-[0.01em] text-muted">{hhmm(s.inicio_at)}</span>
                  ) : (
                    <div className="ml-auto flex w-fit flex-col items-start text-left leading-[1.05] text-muted">
                      <span className="block tabular-nums text-caption font-[var(--fw-medium)] tracking-[0.01em]">{hhmm(s.inicio_at)} -</span>
                      <span className="mt-[2px] block tabular-nums text-caption font-[var(--fw-medium)] tracking-[0.01em]">{hhmm(s.fin_at)}</span>
                    </div>
                  )}
                </div>

                <div className="relative flex w-[28px] shrink-0 justify-center">
                  {(idx > 0 || idx === nowIndex) && (
                    <div className="absolute left-1/2 top-0 h-[14px] w-[1.5px] -translate-x-1/2 bg-[var(--border)]" />
                  )}
                  {(!isLast || showAdd || nowIndex === items.length) && (
                    <div className="absolute left-1/2 top-[14px] bottom-[-8px] w-[1.5px] -translate-x-1/2 bg-[var(--border)]" />
                  )}
                  {done ? (
                    <div className={`relative z-10 mt-[2px] flex h-[24px] w-[24px] items-center justify-center border-[2px] border-primary-token bg-primary-token text-[var(--contrast)] ${span ? "rounded-[6px]" : "rounded-full"}`}>
                      <Check className="size-[13px]" strokeWidth={3} aria-hidden />
                    </div>
                  ) : span ? (
                    <div className="relative z-10 mt-[2px] flex h-[24px] w-[24px] items-center justify-center rounded-[6px] border border-[var(--chat-me-border)] bg-[var(--chat-me)] text-primary-token">
                      <TypeIcon tipo={s.tipo} className="size-[14px]" />
                    </div>
                  ) : (
                    <div className={`relative z-10 mt-[2px] flex h-[24px] w-[24px] items-center justify-center rounded-full border-[2px] bg-app ${pendingOpen ? "border-dashed border-primary-token" : notMine ? "border-[var(--border-strong)]" : "border-primary-token"}`}>
                      {!notMine && <div className="h-[8px] w-[8px] rounded-full bg-primary-token" />}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 pl-[var(--space-3)]">
                  <div className="flex flex-wrap items-start gap-[6px]">
                    <h4
                      className={`min-w-0 shrink text-body ${done ? "font-[var(--fw-medium)] text-[var(--text-secondary)]" : "font-[var(--fw-semibold)]"}`}
                      style={{ fontFamily: "var(--font-inter), sans-serif" }}
                    >
                      {s.titulo}
                    </h4>
                    {span && (
                      <span className="inline-flex h-[22px] shrink-0 items-center rounded-full border border-[var(--chat-me-border)] bg-[var(--chat-me)] px-[8px] text-[12px] font-[var(--fw-semibold)] text-app">
                        {spanPill(span)}
                      </span>
                    )}
                    {done && live && (
                      <span className="inline-flex h-[22px] shrink-0 items-center gap-[4px] rounded-full bg-surface-2 px-[8px] text-[12px] font-[var(--fw-semibold)] text-[var(--text-secondary)]">
                        <Check className="size-[12px]" strokeWidth={2.6} aria-hidden />
                        Hecho
                      </span>
                    )}
                    {!readOnly && canEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(s)}
                        className="mt-[1px] inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center text-muted transition-colors hover:text-primary-token"
                        aria-label={`Editar ${s.titulo}`}
                      >
                        <Pencil className="size-[14px]" aria-hidden />
                      </button>
                    )}
                  </div>
                  {span && (
                    <p className="mt-[2px] text-body-sm text-muted">
                      {spanRangeText(span)}
                    </p>
                  )}
                  {soon !== null && (
                    <p className="mt-[2px] text-body-sm font-[var(--fw-semibold)] text-primary-token">Empieza en {soon} min</p>
                  )}
                  {s.descripcion && <p className="mt-[2px] line-clamp-2 text-body-sm text-muted">{s.descripcion}</p>}
                  {webLink(s.link) && (
                    <a href={webLink(s.link)!} target="_blank" rel="noreferrer noopener" aria-label={`Abrir el enlace de ${s.titulo}`} className="mt-[2px] inline-flex min-h-[28px] items-center gap-[4px] text-body-sm text-muted underline underline-offset-[3px] hover:text-primary-token">
                      <LinkIcon className="size-[13px] shrink-0" aria-hidden />Enlace
                    </a>
                  )}
                  {people.length >= 2 && (
                    <div className="mt-[6px] flex flex-wrap items-center gap-x-3 gap-y-1">
                      {s.participantes_modo === "abierta" && (
                        <span className="inline-flex h-[24px] items-center gap-[4px] rounded-full border border-[var(--chat-me-border)] px-[8px] text-[12px] font-[var(--fw-semibold)] text-muted">
                          <Users className="size-[12px]" aria-hidden />Abierta
                        </span>
                      )}
                      {/* Con el botón «Apuntarme» delante, «Tú no vas» sobra. */}
                      <WhoGoesBadge people={people} value={goingList} meId={meId} hideNotGoing={Boolean(notMine && canJoin)} />
                      {notMine && canJoin && (
                        <button
                          type="button" className="wg wg-tbtn" style={{ minHeight: 32 }}
                          disabled={joiningId !== null || decliningId !== null} aria-busy={joiningId === s.id || undefined}
                          aria-label={`Apuntarme a ${s.titulo}`}
                          onClick={() => void join(s)}
                        >
                          {joiningId === s.id ? "Apuntándote…" : "Apuntarme"}
                        </button>
                      )}
                      {pendingOpen && canJoin && onDecline && (
                        <button
                          type="button"
                          className="min-h-[32px] px-[var(--space-1)] text-caption font-[var(--fw-semibold)] text-muted transition-colors hover:text-app disabled:opacity-60"
                          disabled={joiningId !== null || decliningId !== null} aria-busy={decliningId === s.id || undefined}
                          aria-label={`No voy a ${s.titulo}`}
                          onClick={() => void answer(s, onDecline, setDecliningId)}
                        >
                          No voy
                        </button>
                      )}
                    </div>
                  )}
                  {s.ubicacion_nombre && !s.ubicacion_fin_nombre && (
                    <p className="mt-[4px] flex items-center gap-[4px] text-body-sm text-muted">
                      <MapPin className="size-[13px] shrink-0" aria-hidden />
                      {s.ubicacion_nombre}
                    </p>
                  )}
                  {s.ubicacion_nombre && s.ubicacion_fin_nombre && (
                    <div className="mt-[4px] flex flex-col gap-[2px] text-body-sm text-muted">
                      <p className="flex items-center gap-[4px]">
                        <MapPin className="size-[13px] shrink-0" aria-hidden />
                        {s.ubicacion_nombre}
                      </p>
                      <div className="pl-[18px] text-[14px] leading-none text-primary-token">↓</div>
                      <p className="flex items-center gap-[4px]">
                        <MapPin className="size-[13px] shrink-0" aria-hidden />
                        {s.ubicacion_fin_nombre}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Sin gente en común: solo se sigue la línea del tiempo, sin trayecto */}
              {nextItem && !connected && (
                <div className="relative flex gap-0 pb-[var(--space-3)]">
                  <div className={TIME_COL} />
                  <div className="relative flex h-[20px] w-[28px] shrink-0 justify-center">
                    <div className="absolute left-1/2 top-0 bottom-[-12px] w-[1.5px] -translate-x-1/2 bg-[var(--border)]" />
                  </div>
                </div>
              )}

              {/* Transport connector between activities */}
              {nextItem && connected && (
                <div className="relative flex gap-0 pb-[var(--space-4)]">
                  <div className={TIME_COL} />
                  <div className="relative flex w-[28px] shrink-0 items-center justify-center">
                    <div className="absolute left-1/2 top-0 bottom-[-16px] w-[1.5px] -translate-x-1/2 bg-[var(--border)]" />
                    {nextTransporte ? (
                      <div className="relative z-10 flex h-[24px] w-[24px] items-center justify-center rounded-full border border-app bg-app text-muted">
                        <nextTransporte.Icon className="size-[14px]" />
                      </div>
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 self-center pl-[var(--space-3)]">
                    {!legReadOnly && editingTransporteId === nextItem.id ? (
                      <div className="flex flex-wrap gap-[var(--space-2)]">
                        {TRANSPORT_LLEGADA.map((t) => (
                          <button
                            key={t.value}
                            onClick={() => onTransporteChange(nextItem.id, t.value)}
                            className={`flex items-center gap-[6px] rounded-chip border px-[var(--space-2)] py-[4px] text-caption transition-colors ${
                              nextItem.transporte_llegada === t.value
                                ? "border-primary-token bg-primary-token/10 text-primary-token"
                                : "border-app bg-surface-inset text-muted"
                            }`}
                          >
                            <t.Icon className="size-[14px] shrink-0" />
                            <span>{t.label}</span>
                          </button>
                        ))}
                        <button onClick={() => onEditTransporte(null)} className="px-[var(--space-2)] text-caption text-muted">✕</button>
                      </div>
                    ) : nextTransporte ? (
                      <div className="flex max-w-full items-center gap-[var(--space-2)]">
                        {(() => {
                          const meta = (
                            <>
                              <span className="hidden md:inline">{nextTransporte.label}</span>
                              {hasTravelMeta && (
                                <>
                                  <span className="hidden text-muted opacity-40 md:inline">·</span>
                                  {nextItem.duracion_viaje && <span>{formatCompactRouteDuration(nextItem.duracion_viaje)}</span>}
                                  {nextItem.distancia_viaje && <span className="text-caption text-muted">{formatCompactRouteDistance(nextItem.distancia_viaje)}</span>}
                                </>
                              )}
                            </>
                          );
                          const cls = `${hasTravelMeta ? "flex" : "hidden md:flex"} min-w-0 items-center gap-[6px] rounded-full border border-app bg-surface px-[var(--space-3)] py-[7px] text-caption text-muted md:border-0 md:bg-transparent md:px-0 md:py-0`;
                          return legReadOnly ? (
                            <span className={cls}>{meta}</span>
                          ) : (
                            <button onClick={() => onEditTransporte(nextItem.id)} className={`${cls} transition-colors hover:text-primary-token`}>{meta}</button>
                          );
                        })()}
                        {connectorMapsUrl && (
                          <a
                            href={connectorMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-app bg-surface text-muted transition-colors active:bg-surface-inset md:size-auto md:border-0 md:bg-transparent md:active:bg-transparent"
                            title="Abrir en Google Maps"
                          >
                            <Image src="/brands/google-maps.svg" alt="Google Maps" width={18} height={18} className="size-[18px] md:size-[14px]" />
                          </a>
                        )}
                        {connectorWazeUrl && (
                          <a
                            href={connectorWazeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-app bg-surface text-muted transition-colors active:bg-surface-inset md:size-auto md:border-0 md:bg-transparent md:active:bg-transparent"
                            title="Abrir en Waze"
                          >
                            <Image src="/brands/waze-icon.svg" alt="Waze" width={18} height={18} className="size-[18px] md:size-[14px]" />
                          </a>
                        )}
                      </div>
                    ) : !legReadOnly ? (
                      <button onClick={() => onEditTransporte(nextItem.id)} className="text-caption text-muted transition-colors hover:text-primary-token">
                        + ¿Cómo llegas?
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </Fragment>
        );
      })}
      {nowIndex === items.length && items.length > 0 && <NowLine now={now} />}

      {mineView && items.length === 0 && !hasUntimed && groupOnly.length > 0 && (
        <p className="pb-[var(--space-3)] text-body-sm text-muted">No tienes actividades este día</p>
      )}
      {mineView && groupOnly.length > 0 && (
        <GroupFold
          rows={groupOnly}
          people={people}
          meId={meId!}
          timeColumn={TIME_COL}
          onJoin={canJoin ? (row) => void join(row) : undefined}
          joiningId={joiningId}
        />
      )}

      {showAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="group relative flex w-full gap-0 bg-app pb-[var(--space-2)] pt-[var(--space-2)] text-left"
          aria-label={addLabel}
        >
          <div className={TIME_COL} />
          <div className="relative flex w-[28px] shrink-0 justify-center">
            <div className="absolute left-1/2 top-[-8px] h-[10px] w-[1.5px] -translate-x-1/2 bg-[var(--border)]" />
            <div className="relative z-10 mt-[2px] flex h-[22px] w-[22px] items-center justify-center rounded-full border border-primary-token/35 bg-primary-token/10 text-primary-token transition-colors group-hover:border-primary-token/55 group-hover:bg-primary-token/16">
              <Plus className="size-[12px]" aria-hidden />
            </div>
          </div>
          <div className="min-w-0 flex-1 self-center pl-[var(--space-3)]">
            <span className="text-body-sm font-[var(--fw-regular)] text-primary-token">Añadir actividad</span>
          </div>
        </button>
      )}
    </div>
  );
}
