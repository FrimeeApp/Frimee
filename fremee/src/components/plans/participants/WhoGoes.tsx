"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, ChevronLeft, ChevronRight, RotateCw, Users, WifiOff } from "lucide-react";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { SearchInput } from "@/components/ui/SearchInput";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CheckMark } from "@/components/chat/nuevo/people";
import { useIsDesktop } from "@/components/plans/calendar/hooks";
import {
  filterPeople, firstName, goingCountLabel, orderPeople, relevantConflicts, validateWhoGoes,
  whoGoesDetail, whoGoesSummary, type WhoGoesConflict, type WhoGoesPerson,
} from "@/lib/who-goes";
import "@/styles/components/who-goes.css";

export type WhoGoesStatus = "ready" | "loading" | "error";

type WhoGoesProps = {
  /** Miembros del plan. */
  people: WhoGoesPerson[];
  /** Ids de quien va. Controlado: los cambios se aplican al momento. */
  value: string[];
  onChange: (ids: string[]) => void;
  meId?: string | null;
  /** Nota bajo tu nombre en la lista: «Creas la actividad». */
  meNote?: string;
  /** Solapes de cada persona con otras actividades del plan a esa hora. */
  conflicts?: WhoGoesConflict[];
  /** Error que pone el padre al intentar guardar (p. ej. el de validateWhoGoes). */
  error?: string | null;
  /** Estado de la carga de miembros. */
  status?: WhoGoesStatus;
  onRetry?: () => void;
  /** Sin red: se ve la lista, pero no se cambia. */
  offline?: boolean;
  /** Para el subtítulo de la lista: «5 de 8 · Copas en Malasaña». */
  activityTitle?: string;
  label?: string;
  hint?: string;
  /** Sin la cabecera «Quién va · por defecto, todo el plan» (cuando el padre ya pone una). */
  hideHeader?: boolean;
};

/**
 * Campo «Quién va» del asistente «Nueva actividad» y del panel «Añadir al plan».
 * Móvil: la lista se abre como hoja encima del asistente (necesita un antecesor posicionado,
 * como .wz-panel). Escritorio: popover bajo el campo. En un plan de una persona no se muestra.
 */
export function WhoGoes({
  people, value, onChange, meId, meNote, conflicts = [], error, status = "ready", onRetry, offline = false,
  activityTitle, label = "Quién va", hint = "por defecto, todo el plan", hideHeader = false,
}: WhoGoesProps) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const errId = useId();

  const selected = useMemo(() => new Set(value), [value]);
  const ordered = useMemo(() => orderPeople(people, meId), [people, meId]);

  if (status === "ready" && people.length < 2) return null;

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const goingPeople = ordered.filter((p) => selected.has(p.id));
  const summary = status === "ready" ? whoGoesSummary(people, selected, meId) : "Cargando…";
  const detail = status === "ready" ? whoGoesDetail(people, selected, meId) : "";
  const shownError = error ?? null;

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      className={`wg-field${shownError ? " err" : ""}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`${label}: ${summary}${detail ? `. ${detail}` : ""}`}
      aria-describedby={shownError ? errId : undefined}
      disabled={status !== "ready"}
      onClick={isDesktop ? undefined : () => setOpen(true)}
    >
      {status === "loading" ? (
        <span aria-hidden className="wg-skl" style={{ width: 96, height: 26, borderRadius: 13 }} />
      ) : goingPeople.length > 0 ? (
        <AvatarStack people={goingPeople} max={5} size={26} ring="var(--wg-sheet)" />
      ) : (
        <span aria-hidden className="wg-empty-av"><Users className="size-4" /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className="wg-sum">{summary}</span>
        {detail && <span className="wg-sub">{detail}</span>}
      </span>
      {status === "ready" && !offline && <span className="wg-change">Cambiar</span>}
      <ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted" />
    </button>
  );

  const list = (
    <WhoGoesList
      variant={isDesktop ? "pop" : "sheet"}
      people={ordered}
      selected={selected}
      onChange={onChange}
      meId={meId}
      meNote={meNote}
      conflicts={conflicts}
      status={status}
      onRetry={onRetry}
      offline={offline}
      subtitle={`${goingPeople.length} de ${people.length}${activityTitle ? ` · ${activityTitle}` : ""}`}
      onDone={close}
    />
  );

  return (
    <div className="wg">
      {!hideHeader && (
        <div className="wg-sec">
          <b>{label}</b>
          <span className="wg-opc">{hint}</span>
        </div>
      )}

      {isDesktop ? (
        <Popover open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            align="start"
            sideOffset={6}
            // Por encima del asistente (z 1310); el ancho, el del campo.
            style={{ zIndex: 1370, width: "max(var(--radix-popover-trigger-width), 420px)", padding: "12px 14px" }}
            className="wg"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            {list}
          </PopoverContent>
        </Popover>
      ) : (
        <>
          {trigger}
          {open && list}
        </>
      )}

      {shownError && (
        <p id={errId} role="alert" className="wg-err">
          <AlertCircle aria-hidden className="mt-[1px] size-[15px] shrink-0" />
          <span>{shownError}</span>
        </p>
      )}
      {offline && status === "ready" && (
        <p className="wg-note"><WifiOff aria-hidden className="size-[14px] shrink-0" />Sin conexión: podrás cambiarlo cuando vuelvas a tener red</p>
      )}
    </div>
  );
}

type WhoGoesListProps = {
  variant: "sheet" | "pop";
  people: WhoGoesPerson[];
  selected: ReadonlySet<string>;
  onChange: (ids: string[]) => void;
  meId?: string | null;
  meNote?: string;
  conflicts: WhoGoesConflict[];
  status: WhoGoesStatus;
  onRetry?: () => void;
  offline: boolean;
  subtitle: string;
  onDone: () => void;
};

/** La lista con buscador, «Marcar a todos / Quitar a todos» y casillas (mismo patrón que «Crear plan · quién entra»). */
export function WhoGoesList({
  variant, people, selected, onChange, meId, meNote, conflicts, status, onRetry, offline, subtitle, onDone,
}: WhoGoesListProps) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const listErrId = useId();

  useEffect(() => {
    // En móvil, el foco a la búsqueda abre el teclado y tapa la lista: solo en escritorio.
    if (variant === "pop") searchRef.current?.focus();
  }, [variant]);

  const shown = filterPeople(people, query, meId);
  const conflictBy = useMemo(() => {
    const m = new Map<string, WhoGoesConflict>();
    for (const c of relevantConflicts(conflicts, selected)) if (!m.has(c.personId)) m.set(c.personId, c);
    return m;
  }, [conflicts, selected]);
  const none = selected.size === 0;
  const allOn = people.length > 0 && people.every((p) => selected.has(p.id));
  const disabled = offline || status !== "ready";

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    // Mantener el orden de la lista para que el padre reciba siempre lo mismo.
    onChange(people.filter((p) => next.has(p.id)).map((p) => p.id));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onDone();
    }
  };

  let body: ReactNode;
  if (status === "loading") {
    body = (
      <div aria-busy="true">
        {[120, 90, 150, 100].map((w) => (
          <div key={w} className="flex min-h-[52px] items-center gap-[12px] px-[4px]">
            <span className="wg-skl size-[34px] rounded-full" />
            <span className="wg-skl h-[12px] flex-1" style={{ maxWidth: w }} />
            <span className="wg-skl size-[22px]" />
          </div>
        ))}
        <p role="status" className="wg-row-sub py-[8px]">Cargando las personas del plan…</p>
      </div>
    );
  } else if (status === "error") {
    body = (
      <div className="py-[12px]">
        <div role="alert" className="wg-ban">
          <AlertCircle aria-hidden className="size-[18px]" />
          <span><b className="font-[var(--fw-semibold)]">No se pudieron cargar las personas del plan.</b> Comprueba la conexión y vuelve a intentarlo.</span>
        </div>
        {onRetry && (
          <div className="flex justify-end">
            <button type="button" className="wg-tbtn" onClick={onRetry}><RotateCw aria-hidden className="size-[14px]" />Reintentar</button>
          </div>
        )}
      </div>
    );
  } else if (shown.length === 0) {
    body = <p className="wg-row-sub py-[16px]">Nadie se llama «{query.trim()}» en este plan.</p>;
  } else {
    body = shown.map((p) => {
      const on = selected.has(p.id);
      const isMe = p.id === meId;
      const c = conflictBy.get(p.id);
      return (
        <label key={p.id} className="wg-row" aria-disabled={disabled || undefined}>
          <input
            type="checkbox"
            className="peer sr-only"
            checked={on}
            disabled={disabled}
            onChange={() => toggle(p.id)}
            aria-describedby={c ? `${listErrId}-${p.id}` : undefined}
          />
          <AvatarFor person={p} />
          <span className="min-w-0 text-left">
            <span className="wg-row-name">{isMe ? "Tú" : p.nombre}</span>
            {isMe && meNote && <span className="wg-row-sub">{meNote}</span>}
            {c && (
              <span id={`${listErrId}-${p.id}`} className="wg-row-warn">
                <AlertTriangle aria-hidden className="size-[13px]" />
                Ya {isMe ? "tienes" : "tiene"} {c.actividad} a esa hora
              </span>
            )}
          </span>
          <CheckMark on={on} />
        </label>
      );
    });
  }

  const footSummary = whoGoesSummary(people, selected, meId);
  const noneMsg = validateWhoGoes(selected);

  return (
    <section
      role="dialog"
      aria-modal={variant === "sheet" || undefined}
      aria-labelledby={titleId}
      className={`wg wg-panel wg-panel--${variant}`}
      onKeyDown={onKeyDown}
    >
      {variant === "sheet" ? (
        <div className="wg-head">
          <button type="button" className="wg-ib" aria-label="Volver" title="Volver" onClick={onDone}>
            <ChevronLeft aria-hidden className="size-[22px]" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="wg-title">Quién va</h2>
            <div className="wg-row-sub tabular-nums">{subtitle}</div>
          </div>
        </div>
      ) : (
        <h2 id={titleId} className="sr-only">Quién va</h2>
      )}

      <div className="wg-tools">
        {people.length > 6 && (
          <SearchInput
            ref={searchRef}
            value={query}
            onChange={setQuery}
            placeholder="Buscar en el plan"
            className="h-[46px]"
            inputProps={{ "aria-label": "Buscar en el plan", disabled }}
          />
        )}
        <div className="wg-bulk">
          <button type="button" className="wg-tbtn" disabled={disabled || allOn} onClick={() => onChange(people.map((p) => p.id))}>
            Marcar a todos
          </button>
          <button type="button" className="wg-tbtn" disabled={disabled || none} onClick={() => onChange([])}>
            Quitar a todos
          </button>
        </div>
      </div>

      <div role="group" aria-label="Personas del plan" className="wg-list">{body}</div>

      {status === "ready" && (
        <div className="wg-foot">
          <span className="wg-foot-t">
            {none ? <span className="text-muted">Nadie marcado</span> : <b className="font-[var(--fw-semibold)]">{footSummary}</b>}
          </span>
          <button type="button" className="wg-fbtn" disabled={none} onClick={onDone}>Listo</button>
        </div>
      )}
      {status === "ready" && none && noneMsg && (
        <p role="alert" className="wg-err px-[16px] pb-[12px]" style={variant === "pop" ? { padding: "6px 0 0" } : undefined}>
          <AlertCircle aria-hidden className="mt-[1px] size-[15px] shrink-0" />
          <span>{noneMsg}</span>
        </p>
      )}
    </section>
  );
}

function AvatarFor({ person }: { person: WhoGoesPerson }) {
  return (
    <span
      aria-hidden
      className="flex size-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-app bg-surface-2 text-[13px] font-[var(--fw-semibold)] text-app"
    >
      {person.foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar de storage, cualquier tamaño
        <img src={person.foto} alt="" className="size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
      ) : (
        (person.nombre.trim()[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}

/**
 * Marca mínima del itinerario y del detalle: pila + recuento, y «Tú no vas» si no estás.
 * En un plan de una persona no pinta nada.
 */
export function WhoGoesBadge({
  people, value, meId, size = 22, ring = "var(--bg)", hideNotGoing = false,
}: { people: WhoGoesPerson[]; value: string[]; meId?: string | null; size?: number; ring?: string; hideNotGoing?: boolean }) {
  const selected = new Set(value);
  if (people.length < 2) return null;
  const going = orderPeople(people.filter((p) => selected.has(p.id)), meId);
  const names = going.map((p) => (p.id === meId ? "tú" : firstName(p.nombre)));
  const label = going.length === 0 ? "No va nadie" : `Van: ${names.join(", ")}`;
  return (
    <span className="wg wg-badge">
      {going.length > 0 && <AvatarStack people={going} max={4} size={size} ring={ring} label={label} />}
      <span>{goingCountLabel(people, selected, meId)}</span>
      {!hideNotGoing && meId && !selected.has(meId) && <span className="wg-notgoing">Tú no vas</span>}
    </span>
  );
}
