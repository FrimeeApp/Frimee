"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle, ChevronDown, ChevronLeft, ChevronUp, Loader2, LogOut, Plus, Receipt, RotateCw, UserMinus, UserPlus, Users, WifiOff,
} from "lucide-react";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { SearchInput } from "@/components/ui/SearchInput";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CheckMark } from "@/components/chat/nuevo/people";
import { useIsDesktop } from "@/components/plans/calendar/hooks";
import { formatMoney } from "@/lib/formatters";
import { filterPeople, firstName, listNames, orderPeople, type WhoGoesPerson } from "@/lib/who-goes";
import "@/styles/components/who-goes.css";

export type ParticipantsMode = "todos" | "elegidos" | "abierta";

export type ParticipantsExpenses = {
  count: number;
  total: number;
  currency: string;
  /** Nombre de quien pagó: «Ana». */
  paidBy: string;
  /** Tu parte en esos gastos, si tienes. */
  myShare?: number;
};

type Action = { kind: "join" } | { kind: "leave" } | { kind: "add"; ids: string[] } | { kind: "remove"; id: string };

type ParticipantsSectionProps = {
  people: WhoGoesPerson[];
  going: string[];
  meId: string;
  isAdmin: boolean;
  mode: ParticipantsMode;
  activityTitle: string;
  expenses?: ParticipantsExpenses;
  /** La acción que pidió esta sección se está guardando. */
  busy?: boolean;
  /** Error de la última acción (usa participantsErrorText). Con él sale «Reintentar». */
  error?: string | null;
  /** Sin red: se ve quién va, pero no se cambia. */
  offline?: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onAdd?: (ids: string[]) => void;
  onRemove?: (id: string) => void;
  /** «Quitar del plan» cuando ya no va nadie (solo admin). */
  onRemoveActivity?: () => void;
};

/** Textos de error del tablero pa-estados, para pasarlos en `error`. */
export function participantsErrorText(kind: Action["kind"], who?: string): string {
  switch (kind) {
    case "join": return "No se pudo apuntarte. Comprueba la conexión y vuelve a intentarlo.";
    case "leave": return "No se pudo salir de la actividad. Comprueba la conexión y vuelve a intentarlo.";
    case "add": return "No se pudo añadir a nadie. Comprueba la conexión y vuelve a intentarlo.";
    case "remove": return `No se pudo quitar a ${who ?? "esa persona"}. Sigue en la actividad. Vuelve a intentarlo.`;
  }
}

const BUSY_LABEL: Record<Action["kind"], string> = {
  join: "Apuntándote…",
  leave: "Saliendo…",
  add: "Añadiendo…",
  remove: "Quitando…",
};

/**
 * Sección «Quién va» del detalle de una actividad (tableros pa-m-detalle, -salir, -salir-gasto, -admin, -uno, -nadie).
 * Solo por props: el padre guarda y pasa `busy` y `error`. En un plan de una persona no pinta nada.
 */
export function ParticipantsSection({
  people, going, meId, isAdmin, mode, activityTitle, expenses, busy = false, error = null, offline = false,
  onJoin, onLeave, onAdd, onRemove, onRemoveActivity,
}: ParticipantsSectionProps) {
  const [last, setLast] = useState<Action | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const confirmRef = useRef<HTMLDivElement>(null);

  const goingSet = useMemo(() => new Set(going), [going]);
  const ordered = useMemo(() => orderPeople(people, meId), [people, meId]);
  const goingPeople = ordered.filter((p) => goingSet.has(p.id));
  const notGoing = ordered.filter((p) => !goingSet.has(p.id));
  const iGo = goingSet.has(meId);
  const n = goingPeople.length;
  const total = people.length;

  useEffect(() => {
    if (confirmLeave || confirmRemove) confirmRef.current?.focus();
  }, [confirmLeave, confirmRemove]);

  if (total < 2) return null;

  const locked = busy || offline;
  const nameOf = (p: WhoGoesPerson) => (p.id === meId ? "Tú" : firstName(p.nombre));
  const isBusy = (kind: Action["kind"], id?: string) =>
    busy && last?.kind === kind && (kind !== "remove" || (last.kind === "remove" && last.id === id));

  const run = (a: Action) => {
    setLast(a);
    setConfirmLeave(false);
    setConfirmRemove(null);
    if (a.kind === "join") onJoin();
    else if (a.kind === "leave") onLeave();
    else if (a.kind === "add") onAdd?.(a.ids);
    else onRemove?.(a.id);
  };

  const namesLine = (() => {
    if (n === 0) return "";
    if (n === total) return mode === "todos" ? "Todo el grupo" : "Va todo el grupo";
    const names = goingPeople.map(nameOf);
    if (n === 1) return names[0] === "Tú" ? "Solo vas tú" : `Solo va ${names[0]}`;
    return names.length <= 3 ? listNames(names) : `${names.slice(0, 3).join(", ")} y ${names.length - 3} más`;
  })();

  // ── cabecera ──
  const canAdd = isAdmin && !!onAdd && notGoing.length > 0;
  const header = (
    <div className="wg-ps-head">
      <span className="wg-lbl tabular-nums">Quién va · {n} de {total}</span>
      {!iGo && n > 0 && <span className="wg-notgoing">Tú no vas</span>}
      {canAdd && (
        <AddPeople
          people={notGoing} meId={meId} activityTitle={activityTitle} disabled={locked}
          busy={isBusy("add")} onConfirm={(ids) => run({ kind: "add", ids })}
        />
      )}
    </div>
  );

  // ── quién va ──
  let people_: ReactNode;
  if (n === 0) {
    people_ = (
      <div className="wg-ps-empty">
        <span aria-hidden className="wg-empty-av"><Users className="size-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px]">Ya no va nadie</span>
          <span className="wg-row-sub">Sigue en el itinerario hasta que alguien la quite.</span>
        </span>
      </div>
    );
  } else if (isAdmin) {
    people_ = (
      <>
        <ul className="wg-ps-list">
          {goingPeople.map((p) => (
            <li key={p.id}>
              <div className="wg-ps-row">
                <PersonDot person={p} />
                <span className="min-w-0 flex-1">
                  <span className="wg-row-name">{p.id === meId ? "Tú" : p.nombre}</span>
                </span>
                {p.id !== meId && onRemove && (
                  <button
                    type="button" className="wg-ib wg-ib--s"
                    aria-label={`Quitar a ${firstName(p.nombre)} de la actividad`} title="Quitar"
                    disabled={locked} onClick={() => setConfirmRemove(p.id)}
                  >
                    {isBusy("remove", p.id) ? <Loader2 aria-hidden className="size-[18px] animate-spin motion-reduce:animate-none" /> : <UserMinus aria-hidden className="size-[18px]" />}
                  </button>
                )}
              </div>
              {confirmRemove === p.id && (
                <div ref={confirmRef} tabIndex={-1} role="alertdialog" aria-label={`Quitar a ${firstName(p.nombre)}`} className="wg-cnf">
                  <p className="wg-cnf-t">¿Quitar a {firstName(p.nombre)} de {activityTitle}?</p>
                  <p className="wg-cnf-s">Se le avisará. Puede volver a apuntarse.</p>
                  <div className="wg-cnf-a">
                    <button type="button" className="wg-tbtn wg-tbtn--mute" onClick={() => setConfirmRemove(null)}>Cancelar</button>
                    <button type="button" className="wg-tbtn" onClick={() => run({ kind: "remove", id: p.id })}>Quitar</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {notGoing.length > 0 && (
          <>
            <div className="wg-lbl wg-ps-grp">{mode === "abierta" ? "Aún no van" : "No van"} · {notGoing.length}</div>
            <p className="text-[14px] text-muted">{listNames(notGoing.map(nameOf))}</p>
          </>
        )}
      </>
    );
  } else {
    people_ = (
      <>
        <button
          type="button" className="wg-ps-sum" aria-expanded={expanded} aria-controls={listId}
          onClick={() => setExpanded((e) => !e)}
        >
          <AvatarStack people={goingPeople} max={5} size={30} ring="var(--wg-sheet)" />
          <span className="min-w-0 flex-1 truncate text-[14px]">{namesLine}</span>
          {expanded ? <ChevronUp aria-hidden className="size-[18px] text-muted" /> : <ChevronDown aria-hidden className="size-[18px] text-muted" />}
        </button>
        <div id={listId} hidden={!expanded}>
          <ul className="wg-ps-list">
            {goingPeople.map((p) => (
              <li key={p.id} className="wg-ps-row">
                <PersonDot person={p} />
                <span className="wg-row-name">{p.id === meId ? "Tú" : p.nombre}</span>
              </li>
            ))}
          </ul>
          {notGoing.length > 0 && (
            <>
              <div className="wg-lbl wg-ps-grp">{mode === "abierta" ? "Aún no van" : "No van"} · {notGoing.length}</div>
              <p className="text-[14px] text-muted">{listNames(notGoing.map(nameOf))}</p>
            </>
          )}
        </div>
      </>
    );
  }

  // ── notas ──
  const note =
    n === 1 && !iGo ? "Puedes apuntarte cuando quieras."
    : mode === "abierta" ? "Actividad abierta: se apunta quien quiera."
    : null;

  // ── acciones ──
  const spinner = <Loader2 aria-hidden className="size-[18px] animate-spin motion-reduce:animate-none" />;
  let actions: ReactNode;
  if (confirmLeave) {
    const exp = expenses && expenses.count > 0 ? expenses : null;
    actions = (
      <div ref={confirmRef} tabIndex={-1} role="alertdialog" aria-label="Salir de la actividad" className="wg-cnf">
        <p className="wg-cnf-t">¿Salir de {activityTitle}?</p>
        {exp ? (
          <>
            <div className="wg-amb wg-amb--plain">
              <Receipt aria-hidden className="wg-amb-ic" />
              <span className="text-[14px] leading-[1.4]">
                {exp.count === 1 ? (
                  <>Ya hay un gasto de <b className="tabular-nums">{formatMoney(exp.total, exp.currency)}</b> en esta actividad. No se cambia; se avisará a quien lo pagó.</>
                ) : (
                  <>Ya hay {exp.count} gastos (<b className="tabular-nums">{formatMoney(exp.total, exp.currency)}</b>) en esta actividad. No se cambian; se avisará a quien los pagó.</>
                )}
              </span>
            </div>
            {exp.myShare != null && exp.myShare > 0 && (
              <p className="wg-cnf-s">
                Tu parte ({formatMoney(exp.myShare, exp.currency)}) sigue contando hasta que {exp.paidBy} revise el reparto.
              </p>
            )}
          </>
        ) : (
          <p className="wg-cnf-s">Dejarás de recibir sus avisos. Puedes volver a apuntarte cuando quieras.</p>
        )}
        <div className="wg-cnf-a">
          <button type="button" className="wg-tbtn wg-tbtn--mute" onClick={() => setConfirmLeave(false)}>Cancelar</button>
          <button type="button" className="wg-tbtn" onClick={() => run({ kind: "leave" })}>Salir</button>
        </div>
      </div>
    );
  } else if (iGo) {
    actions = (
      <button type="button" className="wg-gbtn wg-w" disabled={locked} aria-busy={isBusy("leave") || undefined} onClick={() => setConfirmLeave(true)}>
        {isBusy("leave") ? spinner : <LogOut aria-hidden className="size-[18px]" />}
        {isBusy("leave") ? BUSY_LABEL.leave : "Salir de la actividad"}
      </button>
    );
  } else {
    const join = (
      <button type="button" className="wg-fbtn wg-w" disabled={locked} aria-busy={isBusy("join") || undefined} onClick={() => run({ kind: "join" })}>
        {isBusy("join") ? spinner : <Plus aria-hidden className="size-[18px]" />}
        {isBusy("join") ? BUSY_LABEL.join : "Apuntarme"}
      </button>
    );
    actions = n === 0 && isAdmin && onRemoveActivity ? (
      <div className="flex gap-[8px]">
        {join}
        <button type="button" className="wg-gbtn wg-w" disabled={locked} onClick={onRemoveActivity}>Quitar del plan</button>
      </div>
    ) : join;
  }

  return (
    <section className="wg wg-ps" aria-label="Quién va">
      {offline && (
        <div role="status" className="wg-off">
          <WifiOff aria-hidden className="size-[18px] shrink-0" />
          <span>Sin conexión. Puedes ver quién va, pero no cambiarlo.</span>
        </div>
      )}
      {header}
      {people_}
      {note && <p className="wg-row-sub mt-[4px] text-[13px]">{note}</p>}

      {error && (
        <div className="mt-[12px]">
          <div role="alert" className="wg-ban">
            <AlertCircle aria-hidden className="size-[18px]" />
            <span>{error}</span>
          </div>
          {last && !busy && !offline && (
            <div className="flex justify-end">
              <button type="button" className="wg-tbtn" onClick={() => run(last)}>
                <RotateCw aria-hidden className="size-[14px]" />Reintentar
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-[12px]">{actions}</div>
      {offline && (
        <p className="wg-note">
          <WifiOff aria-hidden className="size-[14px] shrink-0" />
          {iGo ? "Podrás salir cuando vuelvas a tener red" : "Podrás apuntarte cuando vuelvas a tener red"}
        </p>
      )}
      {busy && last && <p role="status" className="sr-only">{BUSY_LABEL[last.kind]}</p>}
    </section>
  );
}

function PersonDot({ person }: { person: WhoGoesPerson }) {
  return (
    <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-app bg-surface-2 text-[13px] font-[var(--fw-semibold)] text-app">
      {person.foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar de storage, cualquier tamaño
        <img src={person.foto} alt="" className="size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
      ) : (
        (person.nombre.trim()[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}

/** «Añadir personas» (solo admin): quien no va todavía, con casillas. Popover en escritorio, hoja en móvil. */
function AddPeople({
  people, meId, activityTitle, disabled, busy, onConfirm,
}: {
  people: WhoGoesPerson[]; meId: string; activityTitle: string; disabled: boolean; busy: boolean; onConfirm: (ids: string[]) => void;
}) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const close = () => {
    setOpen(false);
    setPicked([]);
    setQuery("");
    triggerRef.current?.focus();
  };
  const shown = filterPeople(people, query, meId);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const panel = (variant: "sheet" | "pop") => (
    <section
      role="dialog" aria-modal={variant === "sheet" || undefined} aria-labelledby={titleId}
      className={`wg wg-panel wg-panel--${variant}`}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
    >
      <div className="wg-head">
        {variant === "sheet" && (
          <button type="button" className="wg-ib" aria-label="Volver" title="Volver" onClick={close}>
            <ChevronLeft aria-hidden className="size-[22px]" />
          </button>
        )}
        <div className="min-w-0 flex-1" style={variant === "pop" ? { paddingLeft: 4 } : undefined}>
          <h2 id={titleId} className="wg-title">Añadir personas</h2>
          <div className="wg-row-sub">Solo quien no va todavía</div>
        </div>
      </div>
      {people.length > 6 && (
        <div className="wg-tools">
          <SearchInput value={query} onChange={setQuery} placeholder="Buscar en el plan" className="h-[46px]" inputProps={{ "aria-label": "Buscar en el plan" }} />
        </div>
      )}
      <div role="group" aria-label="Quien no va" className="wg-list">
        {shown.length === 0 ? (
          <p className="wg-row-sub py-[16px]">Nadie se llama «{query.trim()}» en este plan.</p>
        ) : shown.map((p) => {
          const on = picked.includes(p.id);
          return (
            <label key={p.id} className="wg-row">
              <input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggle(p.id)} />
              <PersonDot person={p} />
              <span className="wg-row-name min-w-0">{p.id === meId ? "Tú" : p.nombre}</span>
              <CheckMark on={on} />
            </label>
          );
        })}
      </div>
      <p className="wg-row-sub px-[16px] pt-[8px]" style={variant === "pop" ? { padding: "8px 4px 0" } : undefined}>
        Se les avisará: «Te han añadido a {activityTitle}».
      </p>
      <div className="wg-foot">
        <button type="button" className="wg-tbtn wg-tbtn--mute mr-auto" onClick={close}>Cancelar</button>
        <button
          type="button" className="wg-fbtn" disabled={picked.length === 0}
          onClick={() => { onConfirm(people.filter((p) => picked.includes(p.id)).map((p) => p.id)); close(); }}
        >
          {picked.length > 0 ? `Añadir a ${picked.length}` : "Añadir"}
        </button>
      </div>
    </section>
  );

  const trigger = (
    <button
      ref={triggerRef} type="button" className="wg-tbtn ml-auto" aria-haspopup="dialog" aria-expanded={open}
      disabled={disabled} aria-busy={busy || undefined}
      onClick={isDesktop ? undefined : () => setOpen(true)}
    >
      {busy ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <UserPlus aria-hidden className="size-4" />}
      {busy ? BUSY_LABEL.add : "Añadir personas"}
    </button>
  );

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent align="end" sideOffset={6} style={{ zIndex: 1370, width: 340, padding: "8px 14px 12px" }} className="wg">
          {panel("pop")}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <>
      {trigger}
      {open && panel("sheet")}
    </>
  );
}
