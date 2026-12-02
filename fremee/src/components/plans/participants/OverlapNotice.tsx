"use client";

import { useId, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { firstName, orderPeople, overlapHeadline, type WhoGoesConflict, type WhoGoesPerson } from "@/lib/who-goes";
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
 * role="status": se anuncia sin interrumpir. Sin solapes no pinta nada.
 */
export function OverlapNotice({ conflicts, people, meId, onView, maxRows = 4, className = "" }: OverlapNoticeProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  // Una fila por persona (la primera actividad que se le pisa).
  const byPerson = new Map<string, WhoGoesConflict>();
  for (const c of conflicts) if (!byPerson.has(c.personId)) byPerson.set(c.personId, c);
  const headline = overlapHeadline(conflicts, people, meId);
  if (!headline) return null;

  const single = byPerson.size === 1;
  const first = [...byPerson.values()][0];
  const nameOf = (id: string) => (id === meId ? "Tú" : firstName(people.find((p) => p.id === id)?.nombre ?? "Alguien"));
  const rows = orderPeople([...byPerson.keys()].map((id) => people.find((p) => p.id === id) ?? { id, nombre: "Alguien" }), meId);
  const shown = rows.slice(0, maxRows);
  const rest = rows.length - shown.length;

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
              {shown.map((p) => {
                const c = byPerson.get(p.id)!;
                return (
                  <li key={p.id} className="wg-amb-row">
                    <span aria-hidden className="wg-amb-av">{(p.nombre.trim()[0] ?? "?").toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-[var(--fw-semibold)]">{nameOf(p.id)}</span>
                      <span className="wg-row-sub truncate">{c.actividad}{c.horas ? ` · ${c.horas}` : ""}</span>
                    </span>
                    {onView && c.subplanId != null && (
                      <button
                        type="button" className="wg-tbtn pr-[4px]"
                        aria-label={`Ver ${c.actividad}`}
                        onClick={() => onView(c.subplanId!)}
                      >
                        Ver
                      </button>
                    )}
                  </li>
                );
              })}
              {rest > 0 && <li className="wg-amb-row wg-row-sub">y {rest} más</li>}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
