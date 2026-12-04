"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, ChevronRight, Lightbulb, MoreHorizontal, Plus, Star, Check, Vote, Hourglass } from "lucide-react";
import type { IdeaRow } from "@/services/api/endpoints/ideas.endpoint";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { CloseX } from "@/components/ui/CloseX";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { useModalCloseAnimation } from "@/hooks/useModalCloseAnimation";
import type { WhoGoesPerson } from "@/lib/who-goes";
import { ideasPreview, ideaVote, sortIdeas } from "./ideasModel";

/** «Sin fecha» (sf-* boards): the plan's ideas with no day yet. */

/** Above this many ideas the list uses compact rows. */
const COMPACT_OVER = 8;
/** The desktop card shows this many; with more, «Ver las N». */
const CARD_LIMIT = 3;
export const IDEA_DRAG_TYPE = "text/frimee-idea";

export type IdeaHandlers = {
  people: WhoGoesPerson[];
  meId: string;
  /** Edit, and give a day. */
  canEdit: boolean;
  canDelete: (idea: IdeaRow) => boolean;
  onToggleInterest: (idea: IdeaRow) => void;
  onSchedule: (idea: IdeaRow) => void;
  onEdit: (idea: IdeaRow) => void;
  onDelete: (idea: IdeaRow) => void;
  /** «Proponer al grupo»: not there with fewer than 3 people or without the plan's chat. */
  onPropose?: (idea: IdeaRow) => void;
  /** To the vote, in the plan's chat. */
  onSeeVote?: () => void;
};

const firstName = (nombre: string) => nombre.split(" ")[0];

function Count({ n }: { n: number }) {
  return <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-surface-2 px-[7px] text-caption tabular-nums">{n}</span>;
}

function IdeaIcon() {
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
      <Lightbulb className="size-[18px]" />
    </span>
  );
}

function InterestButton({ idea, h, compact }: { idea: IdeaRow; h: IdeaHandlers; compact?: boolean }) {
  const on = idea.interesados.includes(h.meId);
  const n = idea.interesados.length;
  const interested = h.people.filter((p) => idea.interesados.includes(p.id));
  const who = interested.map((p) => (p.id === h.meId ? "tú" : firstName(p.nombre))).join(", ");
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => h.onToggleInterest(idea)}
      aria-label={`${on ? "Quitar «Me interesa»" : "Me interesa"}. ${n ? `Interesa a ${n}: ${who}` : "Sin interesados"}`}
      className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-[13px] font-[var(--fw-semibold)] ${on ? "text-app" : "text-muted"}`}
    >
      <Star className={`size-[18px] ${on ? "fill-current text-primary-token" : ""}`} aria-hidden />
      {compact ? (
        <span className="tabular-nums">{n}</span>
      ) : (
        <>
          <span>{on ? "Te interesa" : "Me interesa"}{n > 0 && <span className="tabular-nums"> · {n}</span>}</span>
          {interested.length > 0 && <AvatarStack people={interested} max={3} size={22} />}
        </>
      )}
    </button>
  );
}

function IdeaMeta({ idea, h, withLink }: { idea: IdeaRow; h: IdeaHandlers; withLink?: boolean }) {
  const creator = h.people.find((p) => p.id === idea.creado_por_user_id);
  const by = creator ? (creator.id === h.meId ? "tú" : `de ${firstName(creator.nombre)}`) : null;
  // Only web links: anything else is not made clickable.
  const link = withLink && idea.link && /^https?:\/\//i.test(idea.link) ? idea.link : null;
  return (
    <span className="block truncate text-[13px] text-muted">
      {[idea.ubicacion_nombre.split(",")[0], by].filter(Boolean).join(" · ")}
      {link && (
        <> · <a href={link} target="_blank" rel="noreferrer noopener" className="underline">enlace</a></>
      )}
    </span>
  );
}

/** «En votación» or «Falta un admin» (both to the chat) or «Aprobada · 4 a 1»: icon and text, not only colour. */
function IdeaVote({ idea, h }: { idea: IdeaRow; h: IdeaHandlers }) {
  const vote = ideaVote(idea);
  if (!vote) return null;
  const Icon = vote.estado === "aprobada" ? Check : vote.estado === "esperando" ? Hourglass : Vote;
  const cls = "mt-1 inline-flex min-h-[26px] items-center gap-1.5 rounded-lg border border-app bg-surface-2 px-2 text-[12px] font-[var(--fw-semibold)] tabular-nums text-app";
  const inner = <><Icon className="size-[13px]" aria-hidden />{vote.texto}</>;
  return vote.estado !== "aprobada" && h.onSeeVote
    ? <button type="button" onClick={h.onSeeVote} aria-label={`${vote.texto}. Ver en el chat`} className={`${cls} min-h-11`}>{inner}</button>
    : <span className={cls}>{inner}</span>;
}

/** «Más»: what does not fit on the row. */
function IdeaMenu({ idea, h, withSchedule }: { idea: IdeaRow; h: IdeaHandlers; withSchedule?: boolean }) {
  const [open, setOpen] = useState(false);
  const items = [
    ...(withSchedule && h.canEdit ? [{ label: "Ponerle día", run: () => h.onSchedule(idea), danger: false }] : []),
    ...(h.canEdit ? [{ label: "Editar", run: () => h.onEdit(idea), danger: false }] : []),
    ...(h.onPropose && !idea.votacion_id ? [{ label: "Proponer al grupo", run: () => h.onPropose?.(idea), danger: false }] : []),
    ...(h.canDelete(idea) ? [{ label: "Borrar", run: () => h.onDelete(idea), danger: true }] : []),
  ];
  if (items.length === 0) return null;
  return (
    <div className="relative shrink-0" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button
        type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Más opciones de ${idea.titulo}`}
        onClick={(e) => { e.currentTarget.focus(); setOpen((v) => !v); }}
        className="flex size-11 items-center justify-center text-muted"
      >
        <MoreHorizontal className="size-[18px]" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[44px] z-20 min-w-[160px] rounded-lg border border-app bg-app py-1 shadow-elev-3">
          {items.map((item) => (
            <button
              key={item.label} type="button" role="menuitem"
              onClick={() => { setOpen(false); item.run(); }}
              className={`flex min-h-11 w-full items-center px-3 text-left text-body-sm hover:bg-surface-2 ${item.danger ? "text-[var(--error)]" : "text-app"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function IdeaItem({ idea, h, compact, draggable }: { idea: IdeaRow; h: IdeaHandlers; compact: boolean; draggable?: boolean }) {
  const drag = draggable && h.canEdit
    ? {
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
          e.dataTransfer.setData(IDEA_DRAG_TYPE, String(idea.id));
          e.dataTransfer.effectAllowed = "move" as const;
        },
      }
    : {};
  if (compact) {
    return (
      <li {...drag} className={`flex min-h-[60px] items-center gap-2 border-b border-app last:border-b-0 ${draggable && h.canEdit ? "cursor-grab" : ""}`}>
        <div className="min-w-0 flex-1 py-1">
          <button type="button" disabled={!h.canEdit} onClick={() => h.onSchedule(idea)} className="block w-full min-w-0 text-left">
            <span className="block truncate text-[15px] font-[var(--fw-semibold)] text-app">{idea.titulo}</span>
            <IdeaMeta idea={idea} h={h} />
          </button>
          <IdeaVote idea={idea} h={h} />
        </div>
        <InterestButton idea={idea} h={h} compact />
        <IdeaMenu idea={idea} h={h} withSchedule />
      </li>
    );
  }
  return (
    <li {...drag} className="grid grid-cols-[36px_1fr] gap-x-3 border-b border-app pb-1.5 pt-3 last:border-b-0">
      <IdeaIcon />
      <div className="min-w-0">
        <span className="block truncate text-body font-[var(--fw-semibold)] text-app">{idea.titulo}</span>
        <IdeaMeta idea={idea} h={h} withLink />
        <IdeaVote idea={idea} h={h} />
        <div className="-ml-1.5 mt-1 flex items-center gap-0.5">
          <InterestButton idea={idea} h={h} />
          <span className="flex-1" />
          {/* Dragging onto a day is a shortcut on desktop, never the only way. */}
          {h.canEdit && (
            <button type="button" onClick={() => h.onSchedule(idea)} className="inline-flex min-h-11 items-center gap-1.5 px-1.5 text-body-sm font-[var(--fw-semibold)] text-primary-token">
              <CalendarPlus className="size-4" aria-hidden />Ponerle día
            </button>
          )}
          <IdeaMenu idea={idea} h={h} />
        </div>
      </div>
    </li>
  );
}

/** Phone: one row above the first day. Not there without ideas. */
export function SinFechaRow({ ideas, onOpen }: { ideas: IdeaRow[]; onOpen: () => void }) {
  if (ideas.length === 0) return null;
  return (
    <button
      type="button" onClick={onOpen}
      aria-label={`Sin fecha, ${ideas.length} ${ideas.length === 1 ? "idea" : "ideas"}. Abrir`}
      className="mb-[var(--space-4)] flex min-h-[60px] w-full items-center gap-3 rounded-lg border border-app bg-surface py-2 pl-3 pr-1 text-left lg:hidden"
    >
      <IdeaIcon />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[15px] font-[var(--fw-semibold)] text-app">Sin fecha <Count n={ideas.length} /></span>
        <span className="block truncate text-[13px] text-muted">{ideasPreview(ideas)}</span>
      </span>
      <ChevronRight className="mx-1.5 size-[18px] shrink-0 text-muted" aria-hidden />
    </button>
  );
}

/** Desktop: compact card under the map, with the most wanted. */
export function SinFechaCard({ ideas, h, onOpen, onAdd, onProposeNew }: { ideas: IdeaRow[]; h: IdeaHandlers; onOpen: () => void; onAdd?: () => void; onProposeNew?: () => void }) {
  if (ideas.length === 0) return null;
  return (
    <section aria-label="Sin fecha" className="mb-[var(--space-8)] hidden rounded-lg border border-app bg-surface px-3 lg:block">
      <div className="flex min-h-11 items-center gap-2 text-[15px] font-[var(--fw-semibold)] text-app">
        Sin fecha <Count n={ideas.length} />
        <span className="flex-1" />
        {onAdd && (
          <button type="button" onClick={onAdd} aria-label="Añadir idea" className="-mr-2 flex size-11 items-center justify-center text-primary-token">
            <Plus className="size-[18px]" aria-hidden />
          </button>
        )}
        {!onAdd && onProposeNew && (
          <button type="button" onClick={onProposeNew} aria-label="Proponer al grupo" className="-mr-2 flex size-11 items-center justify-center text-primary-token">
            <Vote className="size-[18px]" aria-hidden />
          </button>
        )}
      </div>
      <ul className="border-t border-app">
        {sortIdeas(ideas).slice(0, CARD_LIMIT).map((idea) => <IdeaItem key={idea.id} idea={idea} h={h} compact draggable />)}
      </ul>
      {ideas.length > CARD_LIMIT && (
        <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-center justify-center border-t border-app text-body-sm font-[var(--fw-semibold)] text-primary-token">
          Ver las {ideas.length}
        </button>
      )}
    </section>
  );
}

/** The whole list: a sheet on the phone, a centred window on desktop. */
export function SinFechaSheet({ ideas, h, onClose, onAdd, onProposeNew }: { ideas: IdeaRow[]; h: IdeaHandlers; onClose: () => void; onAdd?: () => void; onProposeNew?: () => void }) {
  const { isClosing, requestClose } = useModalCloseAnimation(onClose);
  const compact = ideas.length > COMPACT_OVER;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") requestClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);
  return createPortal(
    <div data-closing={isClosing ? "true" : "false"} className="app-modal-overlay fixed inset-0 z-[1300] flex items-end justify-center md:items-center" onClick={requestClose}>
      <DraggableBottomSheet
        isClosing={isClosing}
        onDismiss={requestClose}
        handleLabel="Arrastrar «Sin fecha»"
        handleClassName="md:hidden"
        role="dialog"
        aria-modal
        aria-label="Sin fecha"
        className="app-mobile-sheet-panel relative flex max-h-[calc(100dvh-52px)] w-full flex-col rounded-t-2xl bg-app shadow-elev-4 md:max-h-[80dvh] md:max-w-[560px] md:rounded-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pb-1 pt-5">
          <h2 className="flex items-center gap-2 text-body font-[var(--fw-semibold)] text-app">Sin fecha <Count n={ideas.length} /></h2>
          <span className="flex-1" />
          {!onAdd && onProposeNew && (
            <button type="button" onClick={onProposeNew} className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-button)] bg-primary-token px-3 text-body-sm font-[var(--fw-semibold)] text-white">
              <Vote className="size-4" aria-hidden />Proponer al grupo
            </button>
          )}
          {onAdd && (
            <button type="button" onClick={onAdd} className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-button)] bg-primary-token px-3 text-body-sm font-[var(--fw-semibold)] text-white">
              <Plus className="size-4" aria-hidden />Añadir idea
            </button>
          )}
          <button type="button" onClick={requestClose} aria-label="Cerrar" className="flex size-11 items-center justify-center text-muted">
            <CloseX />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(var(--space-6),env(safe-area-inset-bottom))]">
          {ideas.length === 0 ? (
            <p className="py-[var(--space-8)] text-center text-body-sm text-muted">No hay ideas sin fecha.</p>
          ) : (
            <ul>{sortIdeas(ideas).map((idea) => <IdeaItem key={idea.id} idea={idea} h={h} compact={compact} />)}</ul>
          )}
        </div>
      </DraggableBottomSheet>
    </div>,
    document.body,
  );
}

/** Finished trip: what never got a day, under the days. */
export function LeftoverIdeas({ ideas, h }: { ideas: IdeaRow[]; h: IdeaHandlers }) {
  if (ideas.length === 0) return null;
  return (
    <section aria-label="Se quedaron sin hacer" className="mt-[var(--space-6)]">
      <h3 className="flex min-h-11 items-center gap-2 text-body font-[var(--fw-semibold)] text-app">Se quedaron sin hacer <Count n={ideas.length} /></h3>
      <ul className="border-t border-app">
        {sortIdeas(ideas).map((idea) => (
          <li key={idea.id} className="flex min-h-[60px] items-center gap-3 border-b border-app last:border-b-0">
            <IdeaIcon />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-[var(--fw-semibold)] text-app">{idea.titulo}</span>
              <span className="block truncate text-[13px] text-muted">
                {[idea.ubicacion_nombre.split(",")[0], idea.interesados.length ? `interesa a ${idea.interesados.length}` : null].filter(Boolean).join(" · ")}
              </span>
            </span>
            {h.canDelete(idea) && (
              <button type="button" onClick={() => h.onDelete(idea)} className="min-h-11 px-2 text-body-sm font-[var(--fw-semibold)] text-[var(--error)]">Borrar</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
