"use client";

import { useCallback, useSyncExternalStore } from "react";
import { User, Users } from "lucide-react";
import type { ItineraryView } from "@/components/plans/participants/participantsModel";

/** La vista se recuerda por plan y por dispositivo; se empieza en «Todo el grupo». */
const storageKey = (planId: string) => `frimee:itinerario:vista:${planId}`;
const listeners = new Set<() => void>();
const memory = new Map<string, ItineraryView>(); // sin almacenamiento (modo privado), dura lo que la página

function read(planId: string): ItineraryView {
  const kept = memory.get(planId);
  if (kept) return kept;
  try {
    return window.localStorage.getItem(storageKey(planId)) === "mio" ? "mio" : "grupo";
  } catch {
    return "grupo";
  }
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
};

export function useItineraryView(planId: string): [ItineraryView, (view: ItineraryView) => void] {
  const view = useSyncExternalStore(subscribe, () => read(planId), () => "grupo" as const);
  const change = useCallback((next: ItineraryView) => {
    memory.set(planId, next);
    try { window.localStorage.setItem(storageKey(planId), next); } catch { /* sin almacenamiento */ }
    listeners.forEach((l) => l());
  }, [planId]);
  return [view, change];
}

const OPTIONS = [
  { value: "grupo", label: "Todo el grupo", Icon: Users },
  { value: "mio", label: "Solo lo mío", Icon: User },
] as const;

/** Dos iconos: junto a las pestañas y, `floating`, sobre el mapa a pantalla completa. */
export function ViewToggle({ value, onChange, floating = false }: {
  value: ItineraryView; onChange: (view: ItineraryView) => void; floating?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Qué actividades ver"
      className={`inline-flex shrink-0 items-center ${floating ? "rounded-full border border-app bg-app px-[2px] shadow-elev-2" : "-mr-[6px]"}`}
    >
      {OPTIONS.map(({ value: v, label, Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          onClick={() => onChange(v)}
          className={`group flex size-[44px] items-center justify-center focus-visible:outline-none ${value === v ? "text-app" : "text-muted"}`}
        >
          <span
            className={`flex size-[32px] items-center justify-center rounded-full border transition-colors duration-[120ms] group-focus-visible:ring-2 group-focus-visible:ring-[var(--focus-ring-color)] motion-reduce:transition-none ${
              value === v ? "border-[var(--border-strong)] bg-surface-2" : "border-transparent group-hover:bg-surface-2"
            }`}
          >
            <Icon className="size-[18px]" aria-hidden />
          </span>
        </button>
      ))}
    </div>
  );
}

/** «Solo lo mío» sin ninguna parada que dibujar. */
export function NoStops({ wholePlan, onShowGroup, className = "" }: { wholePlan: boolean; onShowGroup?: () => void; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-[var(--space-1)] rounded-[8px] border border-dashed border-[var(--border-strong)] bg-surface-inset px-[var(--space-6)] text-center text-body-sm text-muted ${className}`}>
      <p className="font-[var(--fw-semibold)] text-app">{wholePlan ? "Tu ruta aparecerá cuando te apuntes a algo" : "Este día no tienes paradas"}</p>
      {!wholePlan && onShowGroup && (
        <button type="button" onClick={onShowGroup} className="min-h-[44px] font-[var(--fw-semibold)] text-primary-token">
          Ver las del grupo
        </button>
      )}
    </div>
  );
}
