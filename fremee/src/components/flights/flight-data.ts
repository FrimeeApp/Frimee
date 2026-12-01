"use client";
/**
 * Vuelos de amistades: carga de datos.
 *
 * Los billetes de vuelo de tus amistades llegan de fn_vuelos_amistades (solo nombre, título, número, ruta,
 * horas y estado, y solo si esa persona deja verlos). El estado y los textos están en flight-state.ts; el
 * progreso sale de la posición del avión en OpenSky cuando se encuentra, y si no, de las horas.
 * Una sola carga compartida (cada 60 s) mientras haya alguna pantalla que lo use.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { buildInternalApiUrl, buildOpenSkyStatesUrl } from "@/config/external";
import { AIRPORTS, airportTz, flightProgressFromPosition } from "@/lib/airports";
import { flightCallsign, normalizeFlightNumber } from "@/lib/airlines";
import { flightStateAt, pickFlight, type FlightAirport, type FlightStatus, type FriendFlight } from "@/components/flights/flight-state";

export * from "@/components/flights/flight-state";

type Row = {
  id: string; user_id: string; nombre: string; title: string;
  from_label: string | null; to_label: string | null; starts_at: string; ends_at: string;
  flight_number: string | null; estado: FlightStatus | null;
  salida_estimada: string | null; salida_real: string | null;
  llegada_estimada: string | null; llegada_real: string | null; llegada_exacta: boolean | null;
  salida_prevista: string | null; llegada_prevista: string | null;
  ejemplo: boolean | null;
};

/* ---------------- reloj ---------------- */

export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

/* ---------------- carga compartida ---------------- */

const toAirport = (label: string | null): FlightAirport => {
  const iata = (label ?? "").trim().toUpperCase();
  return { iata: iata || "—", city: AIRPORTS[iata]?.city ?? (label?.trim() || "—"), tz: airportTz(iata) };
};

function toFlight(r: Row, prev?: FriendFlight): FriendFlight {
  const number = r.flight_number ?? normalizeFlightNumber(r.title);
  return {
    id: r.id,
    userId: r.user_id,
    friendName: r.nombre.trim().split(/\s+/)[0] || "Alguien",
    // «IB6251» → «IB 6251»
    flightNumber: number?.replace(/^([A-Z]{3}|[A-Z0-9]{2})(?=\d)/, "$1 ") ?? null,
    callsign: flightCallsign(number ?? r.title),
    from: toAirport(r.from_label),
    to: toAirport(r.to_label),
    depAt: r.salida_real ?? r.salida_estimada ?? r.salida_prevista ?? r.starts_at,
    arrAt: r.llegada_real ?? r.llegada_estimada ?? r.llegada_prevista ?? r.ends_at,
    // La hora oficial del vuelo, si se conoce; si no, la del billete.
    scheduledDepAt: r.salida_prevista ?? r.starts_at,
    status: r.estado,
    arrExact: r.estado !== "aterrizado" || !!r.llegada_exacta,
    example: !!r.ejemplo,
    liveProgress: prev?.liveProgress ?? null,
    updatedAt: prev?.updatedAt ?? new Date().toISOString(),
  };
}

/** Posición del avión → progreso 0..1 sobre su ruta. null si no se encuentra o no conocemos la ruta. */
async function fetchLiveProgress(f: FriendFlight): Promise<number | null> {
  if (!f.callsign) return null;
  try {
    let lat: number | null = null;
    let lon: number | null = null;
    if (process.env.NEXT_PUBLIC_BUILD_TARGET === "capacitor") {
      const res = await fetch(buildOpenSkyStatesUrl(f.callsign), { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const data = (await res.json()) as { states: unknown[][] | null };
      const s = data.states?.[0];
      if (!s) return null;
      lat = s[6] as number | null;
      lon = s[5] as number | null;
    } else {
      const res = await fetch(buildInternalApiUrl(`/api/flights/track?${new URLSearchParams({ callsign: f.callsign })}`));
      if (!res.ok) return null;
      const data = (await res.json()) as { latitude: number | null; longitude: number | null };
      lat = data.latitude;
      lon = data.longitude;
    }
    if (lat == null || lon == null) return null;
    return flightProgressFromPosition(f.from.iata, f.to.iata, lat, lon);
  } catch {
    return null;
  }
}

type Snapshot = { flights: FriendFlight[] };
const EMPTY: Snapshot = { flights: [] };
let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

const emit = () => listeners.forEach((l) => l());

async function load() {
  try {
    const { data, error } = await createBrowserSupabaseClient().rpc("fn_vuelos_amistades");
    if (error) throw error;
    const prev = new Map(snapshot.flights.map((f) => [f.id, f]));
    const flights = ((data ?? []) as Row[]).map((r) => toFlight(r, prev.get(r.id)));
    snapshot = { flights };
    emit();
    const now = Date.now();
    const live = await Promise.all(
      flights.map(async (f) => (flightStateAt(f, now) === "airborne" ? await fetchLiveProgress(f) : null)),
    );
    snapshot = {
      flights: flights.map((f, i) => (live[i] != null ? { ...f, liveProgress: live[i], updatedAt: new Date().toISOString() } : { ...f, liveProgress: null })),
    };
    emit();
  } catch {
    /* sin sesión o sin red: se queda lo que había */
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (listeners.size === 1) {
    void load();
    timer = setInterval(() => void load(), 60_000);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      snapshot = EMPTY;
    }
  };
}

/** Los vuelos de tus amistades que están en ventana (3 h antes de salir hasta 1 h después de aterrizar). */
export function useFriendFlights(): FriendFlight[] {
  return useSyncExternalStore(subscribe, () => snapshot, () => EMPTY).flights;
}

/** El vuelo de una amistad concreta, si lo hay. */
export function useFriendFlight(userId: string | null | undefined): FriendFlight | null {
  const flights = useFriendFlights();
  const now = useNow();
  return userId ? pickFlight(flights.filter((f) => f.userId === userId), now) : null;
}
