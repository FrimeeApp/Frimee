"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";
import { formatMoney } from "@/lib/formatters";
import { DayTimeline } from "./DayTimeline";
import { UntimedBlock } from "./UntimedBlock";
import { DayDropZone } from "./DayDropZone";
import { useAuth } from "@/providers/AuthProvider";
import { usePlanPeople } from "@/components/plans/participants/usePlanPeople";
import { goesMe, myPreviousStops, type ItineraryView } from "@/components/plans/participants/participantsModel";
import type { LegRequest } from "@/hooks/useComputeMissingLegs";
import { TIPOS_TRANSPORTE } from "@/services/api/endpoints/subplanes.endpoint";
import { useMyLegs } from "./useMyLegs";
import {
  dayCountText, dayDetailText, dayLabel, dayRangeLabel, foldText, isUntimed, pastText,
  type Entry, type ItineraryDay, type ItineraryModel,
} from "./itineraryModel";
import {
  BandRow, DayAddButton, DayHeader, DonePill, FinishedDayRow, FoldRow, LongEmptyState, TodayPill, TripSummary, useNow,
} from "./parts";

type Props = {
  planId: number;
  model: ItineraryModel;
  finished: boolean;
  /** Open, edit and give a day or an hour. */
  canEdit: boolean;
  /** Add activities. */
  canCreate: boolean;
  openDays: Set<string>;
  onToggleDay: (key: string) => void;
  onOpenDays: (keys: string[]) => void;
  dayExpenses: Map<string, { total: number; currency: string }>;
  expenseTotal: { total: number; currency: string; count: number };
  editingTransporteId: number | null;
  onEditTransporte: (subplanId: number | null) => void;
  onTransporteChange: (subplanId: number, transporte: string | null) => void;
  onEdit: (row: SubplanRow) => void;
  /** «Ponerle hora» on an activity that has a day but no hour. */
  onSetTime: (row: SubplanRow) => void;
  /** Desktop: an idea of «Sin fecha» dropped on a day. */
  onDropIdea?: (ideaId: number, dayKey: string) => void;
  /** Apuntarte a una actividad desde el itinerario. */
  onJoin?: (row: SubplanRow) => Promise<void> | void;
  onAdd: (dateKey?: string) => void;
  onOpenAlbum: () => void;
  /** «Solo lo mío»: `model` llega ya filtrado. */
  view: ItineraryView;
  onDecline: (row: SubplanRow) => Promise<void> | void;
  onShowGroup: () => void;
};

export const itineraryDayId = (key: string) => `itinerario-dia-${key}`;

/** The plan's itinerary (it-* boards): days, folded runs, the trip in progress and the finished trip. */
export function Itinerary(props: Props) {
  const { model, finished, canEdit, canCreate, openDays, onToggleDay, onOpenDays, dayExpenses, onEdit, onAdd } = props;
  const now = useNow(model.during);
  // Quién va a cada actividad: los miembros del plan y yo.
  const { people } = usePlanPeople(props.planId);
  const { user } = useAuth();
  // Folded runs the user unfolded («3 días libres», «Hechos»).
  const [unfolded, setUnfolded] = useState<Set<string>>(() => new Set());
  const editable = !finished && canCreate;
  const meId = user?.id;
  const view: ItineraryView = meId ? props.view : "grupo";

  // «Solo lo mío»: mi actividad anterior a cada una, mirando el día entero.
  const myPrevious = useMemo(() => {
    const out = new Map<string, Map<number, { from: SubplanRow; sameAsGroup: boolean }>>();
    if (view !== "mio" || !meId) return out;
    for (const day of model.days.values()) {
      const all = [...day.starts, ...day.groupOnly.filter((r) => !isUntimed(r))].sort((a, b) => a.inicio_at.localeCompare(b.inicio_at) || a.orden - b.orden);
      out.set(day.key, myPreviousStops(all, meId));
    }
    return out;
  }, [model, view, meId]);
  const legRequests = useMemo(() => {
    const legs: LegRequest[] = [];
    for (const key of openDays) {
      for (const dest of model.days.get(key)?.starts ?? []) {
        const prev = myPrevious.get(key)?.get(dest.id);
        const mode = dest.transporte_llegada;
        if (!prev || prev.sameAsGroup || !mode || dest.ubicacion_lat == null || dest.ubicacion_lng == null) continue;
        const f = prev.from;
        const atEnd = TIPOS_TRANSPORTE.includes(f.tipo) && f.ubicacion_fin_lat != null && f.ubicacion_fin_lng != null;
        const lat = atEnd ? f.ubicacion_fin_lat : f.ubicacion_lat;
        const lng = atEnd ? f.ubicacion_fin_lng : f.ubicacion_lng;
        if (lat == null || lng == null) continue;
        const to = { lat: dest.ubicacion_lat, lng: dest.ubicacion_lng };
        legs.push({ destId: dest.id, key: [dest.id, mode, `${lat},${lng}`, `${to.lat},${to.lng}`].join("|"), from: { lat, lng }, to, mode });
      }
    }
    return legs;
  }, [model, myPrevious, openDays]);
  const myLegs = useMyLegs(legRequests);

  // Para «No vas a ninguna actividad»: lo que hay en el plan y lo mío.
  const allStarts = [...model.days.values()].flatMap((d) => [...d.starts, ...d.untimed, ...d.groupOnly]);
  const myCount = meId ? allStarts.filter((r) => goesMe(r, meId)).length : 0;

  const timeline = (day: ItineraryDay, readOnly: boolean) => (
    <>
    <DayTimeline
      items={day.starts}
      spans={model.spans}
      readOnly={readOnly}
      canEdit={canEdit}
      canCreate={canCreate}
      // «Hecho» on each activity only today; a finished day says it once, on its header (ticks stay).
      live={day.today}
      pastDay={day.past}
      showNowLine={day.today}
      now={now}
      addLabel={`Añadir actividad en ${dayLabel(day.key)}`}
      people={people}
      meId={user?.id}
      onJoin={props.onJoin}
      editingTransporteId={props.editingTransporteId}
      onEditTransporte={props.onEditTransporte}
      onTransporteChange={props.onTransporteChange}
      onEdit={onEdit}
      onAdd={() => onAdd(day.key)}
      view={view}
      groupOnly={day.groupOnly}
      myPrevious={myPrevious.get(day.key)}
      myLegs={myLegs}
      onDecline={props.onDecline}
      hasUntimed={day.untimed.length > 0}
    />
    <UntimedBlock
      rows={day.untimed}
      people={people}
      meId={meId}
      onOpen={!readOnly && canEdit ? onEdit : undefined}
      onSetTime={!readOnly && canEdit ? props.onSetTime : undefined}
    />
    </>
  );

  const nothingMine = view === "mio" && myCount === 0 && allStarts.length > 0 && (
    <div className="mb-[var(--space-6)] flex flex-col items-center gap-[var(--space-1)] py-[var(--space-6)] text-center">
      <p className="text-body font-[var(--fw-semibold)] text-app">No vas a ninguna actividad</p>
      <p className="text-body-sm text-muted">
        El grupo tiene {allStarts.length} en {model.keys.length} {model.keys.length === 1 ? "día" : "días"}.
      </p>
      <button type="button" onClick={props.onShowGroup} className="min-h-[44px] px-[var(--space-4)] text-body-sm font-[var(--fw-semibold)] text-primary-token">
        Ver todo el grupo
      </button>
    </div>
  );

  const bands = (day: ItineraryDay, readOnly: boolean) =>
    day.bands.length > 0 && (
      <div className="mb-[var(--space-4)] flex flex-col gap-[var(--space-2)]">
        {day.bands.map((b) => (
          <BandRow key={b.span.row.id} band={b} onOpen={!readOnly && canEdit ? () => onEdit(b.span.row) : undefined} />
        ))}
      </div>
    );

  if (finished) {
    const shown = model.keys.map((k) => model.days.get(k)!).filter((d) => d.starts.length > 0 || d.untimed.length > 0 || d.bands.length > 0 || d.groupOnly.length > 0);
    const activities = model.keys.reduce((n, k) => n + model.days.get(k)!.starts.length + model.days.get(k)!.untimed.length, 0);
    const stats = [
      { value: String(model.keys.length), label: model.keys.length === 1 ? "día" : "días" },
      { value: String(activities), label: `${activities === 1 ? "actividad" : "actividades"}${view === "mio" ? (activities === 1 ? " tuya" : " tuyas") : ""}` },
      ...(props.expenseTotal.count > 0
        ? [{ value: formatMoney(props.expenseTotal.total, props.expenseTotal.currency), label: "en gastos" }]
        : []),
    ];
    return (
      <div>
        <TripSummary stats={stats} />
        {nothingMine}
        {shown.length === 0 && <p className="py-[var(--space-8)] text-center text-body-sm text-muted">Este plan no tuvo actividades.</p>}
        <div className="flex flex-col">
          {shown.map((day) => {
            const open = openDays.has(day.key);
            return (
              <div key={day.key} id={itineraryDayId(day.key)} className="border-b border-app last:border-b-0">
                <FinishedDayRow
                  number={day.number}
                  title={dayLabel(day.key)}
                  detail={view === "mio"
                    ? [
                        `Día ${day.number}`,
                        day.starts.length + day.untimed.length ? `${day.starts.length + day.untimed.length} ${day.starts.length + day.untimed.length === 1 ? "tuya" : "tuyas"}` : "nada tuyo",
                        ...(day.groupOnly.length ? [`${day.groupOnly.length} del grupo`] : []),
                      ].join(" · ")
                    : `Día ${day.number} · ${dayCountText(day)}`}
                  expanded={open}
                  onToggle={() => onToggleDay(day.key)}
                />
                {open && (
                  <div className="pb-[var(--space-4)] pt-[var(--space-2)]">
                    {bands(day, true)}
                    {timeline(day, true)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={props.onOpenAlbum}
          className="mt-[var(--space-6)] flex min-h-[44px] w-full items-center justify-center rounded-[var(--radius-button)] border border-app bg-surface px-[var(--space-4)] text-body-sm font-[var(--fw-semibold)] text-app transition-colors hover:bg-surface-2"
        >
          Volver a ver el viaje
        </button>
      </div>
    );
  }

  if (model.emptyLong) {
    const first = model.keys[0];
    const last = model.keys[model.keys.length - 1];
    return (
      <LongEmptyState
        days={model.keys.length}
        range={dayRangeLabel(first, last).toLocaleLowerCase("es-ES")}
        onAdd={editable ? () => onAdd() : undefined}
      />
    );
  }

  const renderDay = (day: ItineraryDay): ReactNode => {
    const empty = day.starts.length === 0 && day.untimed.length === 0 && day.bands.length === 0 && day.groupOnly.length === 0;
    const open = openDays.has(day.key);
    const expense = dayExpenses.get(day.key);
    const detail = [dayDetailText(day, view, meId ?? ""), ...(expense ? [formatMoney(expense.total, expense.currency)] : [])].join(" · ");
    const title = dayLabel(day.key);
    return (
      <DayDropZone key={day.key} id={itineraryDayId(day.key)} dayKey={day.key} label={title} onDropIdea={!finished && canEdit ? props.onDropIdea : undefined} className={`${open && !empty ? "mb-[var(--space-6)]" : "mb-[var(--space-4)]"} last:mb-0`}>
        <div className={`-mx-[var(--page-margin-x)] border-b border-app px-[var(--page-margin-x)] md:mx-0 md:px-0 ${open && !empty ? "mb-[var(--space-5)] pb-[var(--space-4)]" : "pb-[var(--space-4)]"}`}>
          <DayHeader
            title={title}
            detail={detail}
            expanded={empty ? null : open}
            onToggle={() => onToggleDay(day.key)}
            pill={day.today ? <TodayPill /> : day.past ? <DonePill label="Hecho" /> : undefined}
            action={empty && editable && !day.past ? <DayAddButton onClick={() => onAdd(day.key)} label={`Añadir actividad en ${title}`} /> : undefined}
          />
        </div>
        {!empty && (
          <div
            className={`grid overflow-hidden transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${
              open ? "mt-[var(--space-1)] grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0"
            }`}
            inert={!open}
          >
            <div className="overflow-hidden">
              {bands(day, false)}
              {timeline(day, false)}
            </div>
          </div>
        )}
      </DayDropZone>
    );
  };

  const renderEntry = (entry: Entry): ReactNode => {
    if (entry.kind === "day") return renderDay(entry.day);
    if (unfolded.has(entry.id)) return entry.days.map(renderDay);
    const unfold = () => {
      setUnfolded((prev) => new Set(prev).add(entry.id));
      // Quiet days only hold their bands: open them right away.
      if (entry.kind === "fold") onOpenDays(entry.days.map((d) => d.key));
    };
    const wrap = (node: ReactNode) => (
      <div key={entry.id} className="-mx-[var(--page-margin-x)] mb-[var(--space-4)] border-b border-app px-[var(--page-margin-x)] pb-[var(--space-2)] last:mb-0 md:mx-0 md:px-0">
        {node}
      </div>
    );
    if (entry.kind === "past") {
      const { title, detail } = pastText(entry, view);
      return wrap(<FoldRow title={title} detail={detail} pill={<DonePill label="Hechos" />} onExpand={unfold} />);
    }
    const { title, detail } = foldText(entry);
    return wrap(
      <FoldRow
        title={title}
        detail={detail}
        onExpand={unfold}
        onAdd={editable ? () => onAdd(entry.days[0].key) : undefined}
        addLabel={`Añadir actividad en ${dayLabel(entry.days[0].key)}`}
      />,
    );
  };

  return (
    <>
      <p role="status" className="sr-only">{view === "mio" ? `Solo lo tuyo: ${myCount} ${myCount === 1 ? "actividad" : "actividades"}` : ""}</p>
      {nothingMine}
      {model.entries.map(renderEntry)}
    </>
  );
}
