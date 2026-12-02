"use client";

import { useId, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { firstName, groupConflicts, listNames, orderPeople, overlapHeadline, type WhoGoesConflict, type WhoGoesPerson } from "@/lib/who-goes";
import "@/styles/components/who-goes.css";

type OverlapNoticeProps = {
  /** Solo los de quien va a esta actividad (filtra antes con relevantConflicts). */
  conflicts: WhoGoesConflict[];
  people: WhoGoesPerson[];
  meId?: string | null;
  onView?: (subplanId: number) => void;
  /** Filas visibles al desplegar; el resto, «y N más». */
  maxRows?: number;
  className?: string;
};

/**
 * Banda ámbar de solape (tablero pa-sistema · «Aviso de solape»). No bloquea: avisa y deja guardar.
 * Va organizada por actividad: una fila por actividad con las personas a las que se les pisa.
 * role="status": se anuncia sin interrumpir. Sin solapes no pinta nada.
 */
export function OverlapNotice({ conflicts, people, meId, onView, maxRows = 4, className = "" }: OverlapNoticeProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  const groups = groupConflicts(conflicts);
  const headline = overlapHeadline(conflicts, people, meId);
  if (!headline) return null;

  const single = groups.length === 1;
  const first = groups[0];
  const namesOf = (ids: string[]) => {
    const ordered = orderPeople(ids.map((id) => people.find((p) => p.id === id) ?? { id, nombre: "Alguien" }), meId);
    const names = ordered.map((p) => (p.id === meId ? "Tú" : firstName(p.nombre)));
    return names.length <= 3 ? listNames(names) : `${names.slice(0, 3).join(", ")} y ${names.length - 3} más`;
  };
  const shown = groups.slice(0, maxRows);
  const rest = groups.length - shown.length;

  return (
    <div role="status" className={`wg wg-amb ${className}`}>
      <AlertTriangle aria-hidden className="wg-amb-ic" />
      <div className="min-w-0 flex-1">
        <p className="wg-amb-t">{headline}</p>
        <p className="wg-amb-s">
          Puedes guardar igual{single && first.horas ? ` (${first.horas})` : ""}.
        </p>

        {single ? (
          onView && first.subplanId != null && (
            <button type="button" className="wg-tbtn" onClick={() => onView(first.subplanId!)}>Ver actividad</button>
          )
        ) : (
          <>
            <button type="button" className="wg-tbtn" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((o) => !o)}>
              {open ? "Ocultar detalle" : "Ver detalle"}
              {open ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
            </button>
            <ul id={listId} hidden={!open} className="wg-amb-list">
              {shown.map((g) => (
                <li key={g.key} className="wg-amb-row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-[var(--fw-semibold)]">{g.actividad}{g.horas ? ` · ${g.horas}` : ""}</span>
                    <span className="wg-row-sub truncate">{namesOf(g.personIds)}</span>
                  </span>
                  {onView && g.subplanId != null && (
                    <button
                      type="button" className="wg-tbtn pr-[4px]"
                      aria-label={`Ver ${g.actividad}`}
                      onClick={() => onView(g.subplanId!)}
                    >
                      Ver
                    </button>
                  )}
                </li>
              ))}
              {rest > 0 && <li className="wg-amb-row wg-row-sub">y {rest} más</li>}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
