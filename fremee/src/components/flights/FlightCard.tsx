"use client";

/**
 * FlightCard · Frimee (dirección A2 · «Estela»)
 *
 * Tarjeta del vuelo de un miembro del grupo con la animación de la estela:
 * la ruta se dibuja, el avión la recorre (offset-path) y lo que falta fluye
 * hacia el destino. La posición se calcula con las horas del vuelo.
 *
 * Colores: usa las variables CSS del Design System de Frimee (--surface,
 * --primary, …). Si en theme.css se llaman distinto, cámbialas en `v` abajo.
 */

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Plane, RotateCw, TriangleAlert } from "lucide-react";
import s from "./FlightCard.module.css";

/* ---------- Tipos ---------- */

export type Airport = {
  code: string; // "MAD"
  city: string; // "Madrid"
  timeZone: string; // "Europe/Madrid"
};

export type Flight = {
  number: string; // "IB 6251"
  from: Airport;
  to: Airport;
  departure: string; // ISO con zona: "2026-12-01T12:05:00+01:00"
  arrival: string; // llegada estimada (ISO)
  scheduledArrival?: string; // llegada prevista original, para detectar retrasos
  landedAt?: string; // hora real de aterrizaje, si se conoce
};

export type FlightCardProps = {
  traveler: { name: string; avatarUrl?: string };
  flight?: Flight;
  loading?: boolean;
  /** Último momento en que se actualizó bien, si la actualización falla. */
  error?: { lastUpdate: string } | null;
  onRetry?: () => void;
  notify: boolean;
  onNotifyChange: (value: boolean) => void;
  defaultExpanded?: boolean;
  /** Para pruebas o el modo invitado: fija «ahora». */
  now?: Date;
};

type Phase = "scheduled" | "airborne" | "landing" | "landed";

/* ---------- Tokens (Design System Frimee) ---------- */

const v = {
  surface: "var(--surface)",
  surface2: "var(--surface-2)",
  inset: "var(--surface-inset)",
  border: "var(--border)",
  borderStrong: "var(--border-strong)",
  text: "var(--text-primary)",
  text2: "var(--text-secondary)",
  text3: "var(--text-tertiary)",
  primary: "var(--primary)",
  onPrimary: "var(--contrast)",
  chatMeBorder: "var(--chat-me-border)",
  warning: "var(--warning)",
  error: "var(--error)",
};

const LANDING_WINDOW_MIN = 30;
const ARC_H = 104;

/* ---------- Utilidades ---------- */

const pad = (n: number) => n.toFixed(1);

function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function formatTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone }).format(
    new Date(iso),
  );
}

/** Arco cuadrático partido en el punto t (de Casteljau). */
function splitArc(width: number, t: number) {
  type P = [number, number];
  const lerp = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const P0: P = [14, 84];
  const P1: P = [width / 2, -4];
  const P2: P = [width - 14, 84];
  const tt = Math.min(1, Math.max(0.004, t));
  const Q0 = lerp(P0, P1, tt);
  const Q1 = lerp(P1, P2, tt);
  const M = lerp(Q0, Q1, tt);
  const p = (q: P) => `${pad(q[0])} ${pad(q[1])}`;
  return {
    full: `M${p(P0)} Q${p(P1)} ${p(P2)}`,
    done: `M${p(P0)} Q${p(Q0)} ${p(M)}`,
    rest: `M${p(M)} Q${p(Q1)} ${p(P2)}`,
    start: P0,
    end: P2,
  };
}

/** «Ahora» que se refresca cada 30 s mientras el vuelo está en el aire. */
function useNow(active: boolean, fixed?: Date) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (fixed || !active) return;
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, [active, fixed]);
  return fixed ?? now;
}

/** Ancho real del escenario, para que el arco no se deforme. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Pausa los bucles cuando la tarjeta sale de pantalla (moto g15). */
function useOnScreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, visible] as const;
}

/* ---------- Componente ---------- */

export function FlightCard({
  traveler,
  flight,
  loading = false,
  error = null,
  onRetry,
  notify,
  onNotifyChange,
  defaultExpanded = true,
  now: fixedNow,
}: FlightCardProps) {
  const [open, setOpen] = useState(defaultExpanded);
  const [run, setRun] = useState(0);
  const [cardRef, onScreen] = useOnScreen<HTMLElement>();
  const [stageRef, width] = useWidth<HTMLDivElement>();
  const notifyId = useId();

  const dep = flight ? new Date(flight.departure).getTime() : 0;
  const arr = flight ? new Date(flight.landedAt ?? flight.arrival).getTime() : 0;
  const now = useNow(!!flight && !flight.landedAt && !loading, fixedNow).getTime();

  const name = traveler.name;
  const firstName = name.split(" ")[0];

  const info = useMemo(() => {
    if (!flight) return null;
    const progress = Math.min(1, Math.max(0, (now - dep) / (arr - dep)));
    const remaining = arr - now;
    const phase: Phase = flight.landedAt || now >= arr
      ? "landed"
      : now < dep
        ? "scheduled"
        : remaining <= LANDING_WINDOW_MIN * 60000
          ? "landing"
          : "airborne";
    const delayMin = flight.scheduledArrival
      ? Math.round((new Date(flight.arrival).getTime() - new Date(flight.scheduledArrival).getTime()) / 60000)
      : 0;
    const delayed = delayMin >= 5 && phase !== "landed";
    return { progress, remaining, phase, delayMin, delayed };
  }, [flight, now, dep, arr]);

  /* Textos según el estado */
  let title = `Buscando el vuelo de ${firstName}…`;
  let sub = flight ? `${flight.number} · ${flight.from.city} → ${flight.to.city}` : "";
  let hero = "";
  let heroLabel = "";

  if (error && flight) {
    title = "No se pudo actualizar el vuelo";
    sub = `Comprueba la conexión · último dato ${formatTime(error.lastUpdate, flight.from.timeZone)}`;
    hero = "—";
    heroLabel = "SIN DATOS";
  } else if (!loading && flight && info) {
    const arrLocal = formatTime(flight.landedAt ?? flight.arrival, flight.to.timeZone);
    switch (info.phase) {
      case "scheduled":
        title = `${firstName} vuela hoy`;
        hero = formatTime(flight.departure, flight.from.timeZone);
        heroLabel = "DESPEGA";
        break;
      case "airborne":
      case "landing":
        title = info.phase === "landing" ? `${firstName} está aterrizando` : `${firstName} está volando`;
        sub = info.delayed ? `Retrasado ${formatDuration(info.delayMin * 60000)}` : `${flight.number} · posición estimada`;
        hero = formatDuration(info.remaining);
        heroLabel = "PARA ATERRIZAR";
        break;
      case "landed":
        title = `${firstName} ha llegado a ${flight.to.city}`;
        sub = `${flight.number} · ${formatDuration(arr - dep)} de vuelo`;
        hero = arrLocal;
        heroLabel = "ATERRIZÓ";
        break;
    }
  }

  const phase = info?.phase;
  const isError = !!error;
  const landed = phase === "landed" && !isError;
  const showLoop = onScreen && !isError && !loading && (phase === "airborne" || phase === "landing");
  const arc = width > 0 ? splitArc(width, info?.progress ?? 0) : null;

  const planeClass = isError
    ? ""
    : phase === "scheduled"
      ? s.fadeIn
      : landed
        ? s.rideOut
        : s.ride;

  const BadgeIcon = isError ? TriangleAlert : landed ? Check : Plane;

  return (
    <section
      ref={cardRef}
      aria-label={`Vuelo de ${name}`}
      className={`rounded-[8px] border p-4 tabular-nums ${showLoop ? "" : s.paused}`}
      style={{ background: v.surface, borderColor: v.border, color: v.text }}
    >
      {/* Cabecera */}
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 flex-none" aria-hidden="true">
          {traveler.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={traveler.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full text-base font-semibold"
              style={{ background: v.chatMeBorder, color: v.text }}
            >
              {firstName.charAt(0).toUpperCase()}
            </div>
          )}
          <span
            className="absolute -bottom-1 -right-1 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2"
            style={{
              background: isError ? v.error : v.primary,
              borderColor: v.surface,
              color: v.onPrimary,
            }}
          >
            <BadgeIcon size={12} strokeWidth={3} fill={BadgeIcon === Plane ? "currentColor" : "none"} />
          </span>
        </div>

        <div className="min-w-0 flex-1" role="status" aria-busy={loading}>
          <p className="text-base font-semibold leading-[1.35]">{title}</p>
          <p className="flex items-center gap-1.5 text-sm leading-normal" style={{ color: v.text2 }}>
            {info?.delayed && !isError && (
              <TriangleAlert size={16} aria-hidden="true" className="flex-none" style={{ color: v.warning }} />
            )}
            <span className="truncate">{sub}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setOpen((o) => !o);
            setRun((r) => r + 1);
          }}
          aria-expanded={open}
          aria-label={open ? "Ocultar el detalle del vuelo" : "Ver el detalle del vuelo"}
          className="flex h-11 w-11 flex-none items-center justify-center rounded-[8px] focus-visible:outline-2"
          style={{ color: v.text2 }}
        >
          {open ? <ChevronUp size={22} aria-hidden="true" /> : <ChevronDown size={22} aria-hidden="true" />}
        </button>
      </div>

      {open && (
        <div key={run}>
          {/* Escenario del arco */}
          <div
            ref={stageRef}
            aria-hidden="true"
            className="relative mt-3 w-full overflow-hidden rounded-[8px]"
            style={{ height: ARC_H, background: v.inset }}
          >
            {arc && (
              <>
                <svg width={width} height={ARC_H} viewBox={`0 0 ${width} ${ARC_H}`} fill="none" className="absolute inset-0">
                  {loading ? (
                    <>
                      <path d={arc.full} stroke={v.border} strokeWidth={2} strokeLinecap="round" strokeDasharray="0 6" />
                      <path className={s.scan} d={arc.full} pathLength={1} stroke={v.primary} strokeWidth={2} strokeLinecap="round" />
                    </>
                  ) : isError ? (
                    <>
                      <path d={arc.full} stroke={v.text3} strokeWidth={2} strokeLinecap="round" strokeDasharray="0 6" />
                      <path d={arc.done} stroke={v.text3} strokeWidth={2.5} strokeLinecap="round" />
                    </>
                  ) : (
                    <>
                      <path className={s.rest} d={arc.rest} stroke={v.text3} strokeWidth={2} strokeLinecap="round" strokeDasharray="0 6" />
                      <path className={s.draw} d={arc.done} pathLength={1} stroke={v.primary} strokeOpacity={0.2} strokeWidth={9} strokeLinecap="round" />
                      <path className={s.draw} d={arc.done} pathLength={1} stroke={v.primary} strokeWidth={2.5} strokeLinecap="round" />
                      {phase === "landing" && (
                        <circle className={s.ringPulse} cx={arc.end[0]} cy={arc.end[1]} r={7} stroke={v.primary} strokeWidth={2} />
                      )}
                    </>
                  )}
                  <circle cx={arc.start[0]} cy={arc.start[1]} r={5} fill={isError ? v.text3 : v.primary} stroke={v.inset} strokeWidth={2} />
                  <circle
                    cx={arc.end[0]}
                    cy={arc.end[1]}
                    r={6}
                    fill={v.inset}
                    stroke={phase === "landing" || landed ? v.primary : v.text3}
                    strokeWidth={2}
                  />
                </svg>

                {!loading && (
                  <div
                    className={`absolute left-0 top-0 h-[30px] w-[30px] ${planeClass}`}
                    style={{
                      offsetPath: `path('${arc.done}')`,
                      offsetAnchor: "50% 50%",
                      offsetRotate: "auto",
                      offsetDistance: "100%",
                    }}
                  >
                    {!isError && !landed && phase !== "scheduled" && (
                      <span className={`absolute inset-0 rounded-full ${s.halo}`} style={{ background: v.primary }} />
                    )}
                    <svg width={30} height={30} viewBox="0 0 24 24" className="absolute inset-0 rotate-45">
                      <path
                        d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"
                        fill={isError ? v.text3 : v.primary}
                        stroke={v.inset}
                        strokeWidth={1.4}
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                )}

                {landed && (
                  <div
                    className={`absolute flex h-[30px] w-[30px] items-center justify-center rounded-full border-2 ${s.seal}`}
                    style={{
                      left: arc.end[0] - 15,
                      top: arc.end[1] - 15,
                      background: v.primary,
                      borderColor: v.inset,
                      color: v.onPrimary,
                    }}
                  >
                    <Check size={15} strokeWidth={3} />
                  </div>
                )}
              </>
            )}
          </div>

          {/* Origen · cuenta atrás · destino */}
          {flight && (
            <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div>
                <p className="text-xl font-semibold leading-[1.2] tracking-[0.01em]">{flight.from.code}</p>
                <p className="text-sm" style={{ color: v.text2 }}>{flight.from.city}</p>
                <p className="text-sm font-semibold">{formatTime(flight.departure, flight.from.timeZone)}</p>
              </div>

              <div className={`text-center ${s.hero}`}>
                {loading ? (
                  <div className={`h-7 w-24 rounded-[8px] ${s.skeleton}`} style={{ background: v.surface2 }} />
                ) : (
                  <>
                    <p
                      className="whitespace-nowrap text-[30px] leading-none"
                      style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
                    >{hero}</p>
                    <p className="mt-1 text-xs font-semibold tracking-[0.02em]" style={{ color: v.text2 }}>
                      {heroLabel}
                    </p>
                  </>
                )}
              </div>

              <div className="text-right">
                <p className="text-xl font-semibold leading-[1.2] tracking-[0.01em]">{flight.to.code}</p>
                <p className="text-sm" style={{ color: v.text2 }}>{flight.to.city}</p>
                <p className="text-sm font-semibold">
                  {info?.delayed && flight.scheduledArrival && (
                    <>
                      <s className="font-normal" style={{ color: v.text2 }}>
                        <span className="sr-only">Antes </span>
                        {formatTime(flight.scheduledArrival, flight.to.timeZone)}
                      </s>{" "}
                    </>
                  )}
                  {formatTime(flight.landedAt ?? flight.arrival, flight.to.timeZone)}
                </p>
              </div>
            </div>
          )}

          {isError && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[8px] border text-sm font-semibold"
              style={{ background: v.surface2, borderColor: v.borderStrong, color: v.text }}
            >
              <RotateCw size={18} aria-hidden="true" />
              Reintentar
            </button>
          )}

          {/* Avisos */}
          <div className="mt-3 flex items-center justify-between border-t pt-1" style={{ borderColor: v.border }}>
            <span id={notifyId} className="text-sm" style={{ color: v.text2 }}>
              Avisarme de los vuelos de {firstName}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={notify}
              aria-labelledby={notifyId}
              onClick={() => onNotifyChange(!notify)}
              className="flex h-11 w-14 items-center justify-end"
            >
              <span
                className="relative block h-[26px] w-11 rounded-full border transition-colors duration-[120ms]"
                style={{
                  background: notify ? v.primary : v.surface2,
                  borderColor: notify ? v.primary : v.borderStrong,
                }}
              >
                <span
                  className="absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-[160ms]"
                  style={{
                    background: notify ? v.onPrimary : v.text2,
                    transform: `translateX(${notify ? 18 : 0}px)`,
                  }}
                />
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default FlightCard;
