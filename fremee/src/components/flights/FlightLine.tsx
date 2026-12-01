"use client";
/**
 * Frimee · Vuelos de amistades (tablero «Vuelos»).
 *
 *  - <FlightLine>   arriba del chat 1 a 1: la tarjeta «Estela» mientras vuela, y una línea de 56 px en los demás estados
 *  - <FlightCard>   tarjeta de retraso o cancelado en el perfil de tu amistad (en el aire va FriendFlightCard)
 *  - <FlightBadge>  avión pequeño en el avatar de la lista de chats
 *
 * Los colores salen de las variables --fl-* (styles/components/flight-line.css).
 */

import { useState } from "react";
import { Clock, Info, Plane, PlaneLanding, PlaneTakeoff, X } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { useFlightWatch } from "@/components/flights/watch";
import { FriendFlightCard } from "@/components/flights/FriendFlightCard";
import {
  duration, flightProgress, flightStateAt, hhmm, useNow,
  type FlightState, type FriendFlight,
} from "@/components/flights/flight-data";

const FOCUS_RING = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--fl-pr)] focus-visible:ring-inset";

/* ---------------- textos por estado ---------------- */

type Copy = { Icon: typeof Plane; title: React.ReactNode; sub: string; mute?: boolean };

function copyFor(f: FriendFlight, state: FlightState, now: number, live: boolean): Copy {
  const route = <span className="font-medium text-[var(--fl-tx2)]"> · {f.from.iata} → {f.to.iata}</span>;
  const local = f.to.tz !== f.from.tz ? " hora local" : "";
  switch (state) {
    case "delayed":
      return { Icon: Clock, mute: true, title: <>{f.friendName} sale con retraso</>,
        sub: `${hhmm(f.depAt, f.from.tz)} en vez de ${hhmm(f.scheduledDepAt, f.from.tz)} · +${duration(new Date(f.depAt).getTime() - new Date(f.scheduledDepAt).getTime())}` };
    case "cancelled":
      return { Icon: Info, mute: true, title: <>Su vuelo se ha cancelado{route}</>,
        sub: `Salía a las ${hhmm(f.scheduledDepAt, f.from.tz)}` };
    case "scheduled":
      return { Icon: PlaneTakeoff, mute: true, title: <>{f.friendName} vuela pronto{route}</>,
        sub: `Sale a las ${hhmm(f.depAt, f.from.tz)} · dentro de ${duration(new Date(f.depAt).getTime() - now)}` };
    case "airborne":
      return { Icon: Plane, title: <>{f.friendName} está volando{route}</>,
        sub: live
          ? `Quedan ${duration(new Date(f.arrAt).getTime() - now)} · llega ${hhmm(f.arrAt, f.to.tz)}${local}`
          : `Estimado · llega sobre las ${hhmm(f.arrAt, f.to.tz)}` };
    case "landed":
      // Sin confirmación no se afirma que haya aterrizado.
      if (f.status !== "aterrizado") {
        return { Icon: PlaneLanding, mute: true, title: <>{f.friendName} debería estar en {f.to.city}</>,
          sub: `Estimado · llegaba sobre las ${hhmm(f.arrAt, f.to.tz)}${local}` };
      }
      return { Icon: PlaneLanding, title: <>{f.friendName} ya está en {f.to.city}</>,
        sub: f.arrExact ? `Aterrizó a las ${hhmm(f.arrAt, f.to.tz)}${local}` : `${f.from.iata} → ${f.to.iata}` };
  }
}

/* ---------------- cita de la fuente ---------------- */

/** Lo exige el plan de AeroDataBox: se cita cuando se enseñan sus datos. */
function Attribution() {
  return (
    <a href="https://aerodatabox.com" target="_blank" rel="noopener noreferrer"
      className={`mt-2 inline-block rounded text-[11px] text-[var(--fl-tx2)] underline underline-offset-2 ${FOCUS_RING}`}>
      Datos: AeroDataBox
    </a>
  );
}

/* ---------------- avisarme de sus vuelos ---------------- */

function WatchRow({ flight }: { flight: FriendFlight }) {
  const { active, ready, toggle } = useFlightWatch(flight.userId);
  return (
    <div className="mt-2 flex items-center justify-between gap-3 border-t border-[var(--fl-bd)] pt-1">
      <span className="text-[14px] text-[var(--fl-tx)]">Avisarme de sus vuelos</span>
      <Switch checked={active} onChange={toggle} disabled={!ready} label={`Avisarme de los vuelos de ${flight.friendName}`} />
    </div>
  );
}

/* ---------------- línea del chat ---------------- */

const dismissKey = (flightId: string) => `frimee:vuelo-quitado:${flightId}`;

function readFlag(key: string) {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}
function writeFlag(key: string, on: boolean) {
  try { if (on) localStorage.setItem(key, "1"); else localStorage.removeItem(key); } catch { /* sin almacenamiento */ }
}

function IconBubble({ Icon, mute }: { Icon: typeof Plane; mute?: boolean }) {
  return (
    <span className={`flex size-8 flex-none items-center justify-center rounded-full border ${
      mute ? "border-[var(--fl-bd)] bg-[var(--fl-sf2)] text-[var(--fl-tx2)]" : "border-[var(--fl-meb)] bg-[var(--fl-tint)] text-[var(--fl-prtx)]"}`}>
      <Icon size={16} aria-hidden="true" />
    </span>
  );
}


export function FlightLine({ flight, initialOpen = false, avatarUrl }: {
  flight: FriendFlight;
  avatarUrl?: string | null;
  /** Abre la tarjeta al montarse (aviso de vuelo). */
  initialOpen?: boolean;
}) {
  const now = useNow();
  const [dismissed, setDismissed] = useState(() => readFlag(dismissKey(flight.id)));
  if (dismissed) return null;

  const state = flightStateAt(flight, now);

  // En el aire: tarjeta «Estela», en la misma columna que los mensajes.
  if (state === "airborne") {
    return (
      <section aria-label={`Vuelo de ${flight.friendName}`} className="flex-none border-b border-[var(--fl-bd)] bg-[var(--fl-bg)] px-4 py-3">
        <div className="mx-auto w-full max-w-[780px]">
          <FriendFlightCard flight={flight} name={flight.friendName} avatarUrl={avatarUrl} defaultExpanded={initialOpen} />
        </div>
      </section>
    );
  }

  const { live } = flightProgress(flight, now);
  const c = copyFor(flight, state, now, live);

  return (
    <section aria-label={`Vuelo de ${flight.friendName}`} className="flex-none border-b border-[var(--fl-bd)] bg-[var(--fl-bg)]">
      {/* Misma columna que los mensajes de la Bitácora: el icono cae sobre su línea vertical (27 px) y el texto empieza en 56 px. */}
      <div className="mx-auto w-full max-w-[780px]">
        <div className="relative">
          <div className="flex min-h-14 items-center gap-[13px] pl-[11px] pr-1">
            <IconBubble Icon={c.Icon} mute={c.mute} />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[14px] font-semibold text-[var(--fl-tx)]">{c.title}</span>
              <span className="mt-px block truncate text-[12px] tabular-nums text-[var(--fl-tx2)]">{c.sub}</span>
            </span>
            {state === "landed" && (
              <button type="button" aria-label="Quitar el aviso del vuelo"
                onClick={() => { writeFlag(dismissKey(flight.id), true); setDismissed(true); }}
                className={`flex size-11 flex-none items-center justify-center rounded-lg text-[var(--fl-tx2)] ${FOCUS_RING}`}>
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {(state === "scheduled" || state === "delayed") && <div className="pb-2 pl-[56px] pr-4"><WatchRow flight={flight} /></div>}
      </div>
    </section>
  );
}

/* ---------------- perfil de tu amistad ---------------- */

/** Encima del pasaporte: mientras vuela (siempre desplegada, sin chevron) o si va con retraso o cancelado. */
export function FlightCard({ flight }: { flight: FriendFlight }) {
  const now = useNow();
  const state = flightStateAt(flight, now);
  if (state === "scheduled" || state === "landed") return null;
  const { live } = flightProgress(flight, now);
  const c = copyFor(flight, state, now, live);
  return (
    <section aria-label={`Vuelo de ${flight.friendName}`} className="overflow-hidden rounded-lg border border-[var(--fl-bd)] bg-[var(--fl-bg)]">
      <div className="flex min-h-14 items-center gap-3 px-4">
        <IconBubble Icon={c.Icon} mute={c.mute} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-[var(--fl-tx)]">{c.title}</span>
          <span className="mt-px block truncate text-[12px] tabular-nums text-[var(--fl-tx2)]">{c.sub}</span>
        </span>
      </div>
      <div className="px-4 pb-3">{state === "delayed" && <WatchRow flight={flight} />}{flight.status && !flight.example && <Attribution />}</div>
    </section>
  );
}

/* ---------------- insignia del avatar (lista) ---------------- */

/** Envuelve el avatar: <span className="relative">{avatar}<FlightBadge state="airborne" /></span> */
export function FlightBadge({ state }: { state: FlightState }) {
  if (state === "landed" || state === "cancelled") return null;
  const air = state === "airborne";
  return (
    <span aria-hidden="true"
      className={`absolute -bottom-[3px] -right-[3px] flex size-[22px] items-center justify-center rounded-full border-2 border-[var(--fl-bg)] ${
        air ? "bg-[var(--fl-fill)] text-[var(--fl-onfill)]"
            : "bg-[var(--fl-sf2)] text-[var(--fl-prtx)] shadow-[inset_0_0_0_1px_var(--fl-meb)]"}`}>
      {air ? <Plane size={12} /> : <PlaneTakeoff size={12} />}
    </span>
  );
}
