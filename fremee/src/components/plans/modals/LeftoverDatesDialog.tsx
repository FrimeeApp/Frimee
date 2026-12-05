"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LeftoverActivity } from "@/services/api/endpoints/plans.endpoint";

/** Cuántas se nombran; el resto se cuenta. */
const SHOWN = 6;
const ZONE = "Europe/Madrid";
const dayOf = (iso: string) => Date.parse(new Date(iso).toLocaleDateString("sv-SE", { timeZone: ZONE }));
const datePart = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleDateString("es-ES", { ...options, timeZone: ZONE }).replace(".", "");

type Choice = "sin_fecha" | "eliminar";

type Props = {
  activities: LeftoverActivity[];
  /** Inicio actual del plan, para decir en qué día está cada una. */
  planStart: string;
  onChoose: (choice: Choice | null) => void;
};

/** Al acortar el plan: qué hacer con lo que cae en días que ya no existen. */
export function LeftoverDatesDialog({ activities, planStart, onChoose }: Props) {
  const [choice, setChoice] = useState<Choice>("sin_fecha");
  const options = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Antes que el «Escape» del formulario del plan, que sigue debajo.
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onChoose(null); } };
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [onChoose]);
  useEffect(() => { options.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus(); }, []);

  const n = activities.length;
  const one = n === 1;
  const title = one ? "Una actividad ya no cabe" : `${n} actividades ya no caben`;

  /** Flechas dentro del grupo, como en cualquier radio. */
  const arrows = (e: React.KeyboardEvent) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    const next: Choice = choice === "sin_fecha" ? "eliminar" : "sin_fecha";
    setChoice(next);
    options.current?.querySelector<HTMLButtonElement>(`[data-choice="${next}"]`)?.focus();
  };

  const option = (value: Choice, label: string, text: string) => {
    const on = choice === value;
    return (
      <button
        type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-choice={value} onClick={() => setChoice(value)}
        className={`flex w-full items-start gap-3 rounded-[8px] text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${on ? "border-2 border-[var(--primary)] bg-[var(--chat-me)] p-[11px]" : "border border-[var(--border-strong,var(--border))] p-3"}`}
      >
        <span aria-hidden className={`relative mt-[1px] size-5 shrink-0 rounded-full border-2 ${on ? "border-[var(--primary)]" : "border-[var(--border-strong,var(--border))]"}`}>
          {on && <span className="absolute inset-[3px] rounded-full bg-[var(--primary)]" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-[600] text-app">{label}</span>
          <span className="mt-[2px] block text-[13px] leading-[1.4] text-muted">{text}</span>
        </span>
      </button>
    );
  };

  return createPortal(
    <div className="app-modal-overlay fixed inset-0 z-[1500] flex items-end justify-center px-4 pb-[max(var(--space-6),env(safe-area-inset-bottom))] sm:items-center" onClick={(e) => { e.stopPropagation(); onChoose(null); }}>
      <div role="alertdialog" aria-modal aria-label={title} className="app-modal-panel w-full max-w-[380px] rounded-[18px] bg-app p-5 shadow-elev-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[18px] font-[700] leading-tight text-app">{title}</h3>

        <ul className="mt-4 flex max-h-[28dvh] flex-col gap-3 overflow-y-auto">
          {activities.slice(0, SHOWN).map((a) => (
            <li key={a.id} className="flex items-center gap-3">
              <span aria-hidden className="flex size-11 shrink-0 flex-col items-center justify-center rounded-[8px] bg-[var(--surface-2)] leading-none">
                <span className="text-[16px] font-[700] tabular-nums text-app">{datePart(a.inicio_at, { day: "numeric" })}</span>
                <span className="mt-[3px] text-[11px] text-muted">{datePart(a.inicio_at, { month: "short" })}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-[600] text-app">{a.titulo}</span>
                <span className="block text-[13px] text-muted">
                  <span className="sr-only">{datePart(a.inicio_at, { day: "numeric", month: "long" })}. </span>
                  Era el día {Math.round((dayOf(a.inicio_at) - dayOf(planStart)) / 86_400_000) + 1}
                </span>
              </span>
            </li>
          ))}
          {n > SHOWN && <li className="text-[13px] text-muted">y {n - SHOWN} más</li>}
        </ul>

        <div ref={options} role="radiogroup" aria-label={one ? "Qué hacer con ella" : "Qué hacer con ellas"} onKeyDown={arrows} className="mt-4 flex flex-col gap-2">
          {option("sin_fecha", one ? "Pasarla a Sin fecha" : "Pasarlas a Sin fecha", one ? "Podrás ponerle otro día" : "Podrás ponerles otro día")}
          {option("eliminar", one ? "Eliminarla" : "Eliminarlas", "Los gastos se quedan en el plan")}
        </div>

        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => onChoose(null)} className="min-h-11 flex-1 rounded-full border border-app text-[14px] font-[600] text-app transition-colors hover:bg-surface">
            Cancelar
          </button>
          <button type="button" onClick={() => onChoose(choice)} className={`min-h-11 flex-1 rounded-full text-[14px] font-[700] transition-opacity hover:opacity-90 ${choice === "eliminar" ? "bg-[var(--error,#dc2626)] text-white" : "bg-primary-token text-contrast-token"}`}>
            Cambiar fechas
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
