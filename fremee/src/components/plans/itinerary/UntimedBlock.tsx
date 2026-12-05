"use client";

import { webLink } from "@/components/plans/ideas/ideasModel";
import { Clock, ClockPlus, Link as LinkIcon } from "lucide-react";
import type { SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";
import { WhoGoesBadge } from "@/components/plans/participants/WhoGoes";
import { goingIds } from "@/components/plans/participants/participantsModel";
import type { WhoGoesPerson } from "@/lib/who-goes";

type Props = {
  /** The day's activities that have no hour yet. */
  rows: SubplanRow[];
  people: WhoGoesPerson[];
  meId?: string | null;
  onOpen?: (row: SubplanRow) => void;
  onSetTime?: (row: SubplanRow) => void;
};

/** «Sin hora» (sf-* boards): under the day's hour line, without node nor hour. */
export function UntimedBlock({ rows, people, meId, onOpen, onSetTime }: Props) {
  if (rows.length === 0) return null;
  const allIds = people.map((p) => p.id);
  return (
    <section aria-label={`Sin hora, ${rows.length}`} className="mb-[var(--space-3)] mt-[var(--space-1)] border-t border-app pt-[var(--space-3)]">
      <div className="flex min-h-8 items-center gap-2 text-body-sm font-[var(--fw-semibold)] text-app">
        <Clock className="size-4 text-muted" aria-hidden />
        Sin hora
        <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-surface-2 px-[7px] text-caption tabular-nums">{rows.length}</span>
      </div>
      <ul className="mt-1">
        {rows.map((row) => {
          const body = (
            <>
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong,var(--border))] text-muted">
                <Clock className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-[var(--fw-semibold)] text-app">{row.titulo}</span>
                <span className="block text-[13px] text-muted">
                  <WhoGoesBadge people={people} value={goingIds(row, allIds)} meId={meId} />
                </span>
              </span>
            </>
          );
          return (
            <li key={row.id} className="flex min-h-16 items-center gap-x-3 border-b border-app py-1.5 last:border-b-0">
              {onOpen ? (
                <button type="button" onClick={() => onOpen(row)} className="flex min-w-0 flex-1 items-center gap-x-3 text-left">{body}</button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-x-3">{body}</div>
              )}
              {webLink(row.link) && (
                <a href={webLink(row.link)!} target="_blank" rel="noreferrer noopener" aria-label={`Abrir el enlace de ${row.titulo}`} className="inline-flex size-11 shrink-0 items-center justify-center text-muted hover:text-primary-token">
                  <LinkIcon className="size-4" aria-hidden />
                </a>
              )}
              {onSetTime && (
                <button type="button" onClick={() => onSetTime(row)} aria-label={`Ponerle hora a ${row.titulo}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1.5 text-body-sm font-[var(--fw-semibold)] text-primary-token">
                  <ClockPlus className="size-4" aria-hidden />Ponerle hora
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
