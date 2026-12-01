/**
 * Estado, progreso y textos de un vuelo. Sin red ni React.
 *
 * El estado real (retraso, despegue, aterrizaje, cancelación) lo trae el servidor cuando se conoce; sin él,
 * se calcula con las horas del billete.
 */

export type FlightState = "scheduled" | "delayed" | "airborne" | "landed" | "cancelled";
/** Estado que guarda el servidor (flight_status). */
export type FlightStatus = "programado" | "retrasado" | "en_vuelo" | "aterrizado" | "cancelado";

export type FlightAirport = { iata: string; city: string; tz: string };

export type FriendFlight = {
  id: string;
  userId: string;
  friendName: string;
  /** «IB 3157», si el billete lo trae. */
  flightNumber: string | null;
  /** Indicativo ICAO para seguir el avión («IBE3157»). */
  callsign: string | null;
  from: FlightAirport;
  to: FlightAirport;
  /** Salida y llegada más recientes que se conocen (ISO). */
  depAt: string;
  arrAt: string;
  /** Salida que figura en el billete. */
  scheduledDepAt: string;
  /** null = el servidor todavía no sabe nada. */
  status: FlightStatus | null;
  /** false = ha aterrizado, pero no se sabe a qué hora. */
  arrExact: boolean;
  /** Vuelo de ejemplo (cuenta de invitado): no viene de la API. */
  example: boolean;
  /** 0..1 según la posición real del avión. null si no se encuentra. */
  liveProgress: number | null;
  updatedAt: string; // ISO
};

const ms = (iso: string) => new Date(iso).getTime();
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function flightStateAt(f: FriendFlight, now: number): FlightState {
  if (f.status === "cancelado") return "cancelled";
  if (f.status === "aterrizado") return "landed";
  if (f.status === "en_vuelo") return "airborne"; // hasta que se confirme que ha aterrizado
  if (now < ms(f.depAt)) return f.status === "retrasado" ? "delayed" : "scheduled";
  return now > ms(f.arrAt) ? "landed" : "airborne";
}

/** GPS si lo hay; si no, por las horas. */
export function flightProgress(f: FriendFlight, now: number): { p: number; live: boolean } {
  const state = flightStateAt(f, now);
  if (state === "landed") return { p: 1, live: false };
  if (state !== "airborne") return { p: 0, live: false };
  if (f.liveProgress != null) return { p: clamp01(f.liveProgress), live: true };
  return { p: clamp01((now - ms(f.depAt)) / (ms(f.arrAt) - ms(f.depAt))), live: false };
}

/** En un viaje con enlace, el primero que no esté cancelado ni aterrizado. */
export function pickFlight(list: FriendFlight[], now: number): FriendFlight | null {
  const alive = list.find((f) => !["landed", "cancelled"].includes(flightStateAt(f, now)));
  return alive ?? list[0] ?? null;
}

export function hhmm(iso: string, tz: string) {
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
}

export function duration(msLeft: number) {
  const m = Math.max(0, Math.round(msLeft / 60000));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Texto para la fila de la lista de chats (cuando no hay mensajes sin leer). */
export function flightPreview(f: FriendFlight, now: number): string {
  const state = flightStateAt(f, now);
  const route = `${f.from.iata} → ${f.to.iata}`;
  if (state === "cancelled") return `Vuelo cancelado · ${route}`;
  if (state === "delayed") return `Con retraso · sale ${hhmm(f.depAt, f.from.tz)} · ${route}`;
  if (state === "scheduled") return `Vuela pronto · sale ${hhmm(f.depAt, f.from.tz)} · ${route}`;
  if (state === "airborne") return `En el aire · llega ${hhmm(f.arrAt, f.to.tz)}${f.to.tz !== f.from.tz ? " h. local" : ""}`;
  return f.status === "aterrizado" ? `Ha aterrizado en ${f.to.city}` : `Llegada estimada a ${f.to.city}`;
}

/** Para el aria-label de la fila: «Ana, en el aire · llega 11:40». */
export function flightA11y(f: FriendFlight, now: number) {
  return `${f.friendName}, ${flightPreview(f, now).toLowerCase()}`;
}
