"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";
import { WhoGoesBadge } from "@/components/plans/participants/WhoGoes";
import { goingIds } from "@/components/plans/participants/participantsModel";
import type { WhoGoesPerson } from "@/lib/who-goes";
import { hhmm } from "./itineraryModel";

type Props = {
  rows: SubplanRow[];
  people: WhoGoesPerson[];
  meId: string;
  timeColumn: string;
  /** Undefined on finished days: nothing to join any more. */
  onJoin?: (row: SubplanRow) => void;
  joiningId: number | null;
};

/** «2 del grupo»: lo que no es tuyo ese día, plegado al final de la línea (vm-sistema 4). */
export function GroupFold({ rows, people, meId, timeColumn, onJoin, joiningId }: Props) {
  const [open, setOpen] = useState(false);
  const memberIds = people.map((p) => p.id);
  const n = rows.length;
  return (
    <div className="mb-[var(--space-2)]">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${n} ${n === 1 ? "actividad" : "actividades"} del grupo a ${n === 1 ? "la que" : "las que"} no vas. ${open ? "Plegar" : "Desplegar"}`}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[56px] w-full items-center border-0 border-t border-dashed border-[var(--border-strong)] text-left"
      >
        <span className={timeColumn} />
        <span className="flex w-[28px] shrink-0 justify-center" aria-hidden>
          <span className="block size-[14px] rounded-full border-2 border-dashed border-[var(--text-secondary)]" />
        </span>
        <span className="min-w-0 flex-1 pl-[var(--space-3)] text-body-sm font-[var(--fw-semibold)] text-app">{n} del grupo</span>
        <span className="flex w-[32px] shrink-0 justify-center text-muted">
          <ChevronDown className={`size-[18px] transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {open && rows.map((r) => (
        <div key={r.id} className="flex min-h-[68px] pt-[var(--space-2)]">
          <div className={`${timeColumn} pt-[2px] text-right text-caption tabular-nums text-muted`}>{r.all_day ? "Sin hora" : hhmm(r.inicio_at)}</div>
          <div className="flex w-[28px] shrink-0 justify-center" aria-hidden>
            <span className="mt-[2px] block size-[24px] rounded-full border-2 border-[var(--border-strong)]" />
          </div>
          <div className="min-w-0 flex-1 pl-[var(--space-3)]">
            <h4 className="text-body font-[var(--fw-medium)] [font-family:var(--font-inter),sans-serif]">{r.titulo}</h4>
            <div className="mt-[4px] flex flex-wrap items-center gap-x-3 gap-y-1">
              {people.length >= 2 && <WhoGoesBadge people={people} value={goingIds(r, memberIds)} meId={meId} hideNotGoing />}
              {onJoin && (
                <button
                  type="button" className="wg wg-tbtn" style={{ minHeight: 44 }}
                  disabled={joiningId !== null} aria-busy={joiningId === r.id || undefined}
                  aria-label={`Apuntarme a ${r.titulo}`}
                  onClick={() => onJoin(r)}
                >
                  {joiningId === r.id ? "Apuntándote…" : "Apuntarme"}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
