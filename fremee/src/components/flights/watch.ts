"use client";
/**
 * «Avisarme de sus vuelos»: a qué amistades sigo. Una sola carga compartida por la línea del vuelo, la tarjeta del
 * perfil y Ajustes, así que al cambiarlo en un sitio se ve en los demás. Se guarda al momento y, si falla, vuelve atrás.
 */
import { useSyncExternalStore } from "react";
import { fetchFlightWatches, saveFlightWatch, type FlightWatchFriend } from "@/services/api/endpoints/vuelos.endpoint";

type Snapshot = { loaded: boolean; friends: FlightWatchFriend[] };
const EMPTY: Snapshot = { loaded: false, friends: [] };
let snapshot: Snapshot = EMPTY;
const listeners = new Set<() => void>();
let loading = false;

const emit = () => listeners.forEach((l) => l());

async function load() {
  if (loading || snapshot.loaded) return;
  loading = true;
  try {
    snapshot = { loaded: true, friends: await fetchFlightWatches() };
    emit();
  } catch {
    /* sin sesión o sin red: se vuelve a intentar al volver a mirar */
  } finally {
    loading = false;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  void load();
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) snapshot = EMPTY;
  };
}

function setLocal(friendId: string, active: boolean) {
  snapshot = { ...snapshot, friends: snapshot.friends.map((f) => (f.userId === friendId ? { ...f, active } : f)) };
  emit();
}

async function toggle(friendId: string) {
  const current = snapshot.friends.find((f) => f.userId === friendId);
  if (!current) return;
  const next = !current.active;
  setLocal(friendId, next);
  try {
    await saveFlightWatch(friendId, next);
  } catch {
    setLocal(friendId, !next);
  }
}

/** Todas mis amistades con su interruptor (las activadas primero). */
export function useFlightWatchList() {
  const snap = useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
  return { loaded: snap.loaded, friends: snap.friends, toggle };
}

/** El interruptor de una amistad. */
export function useFlightWatch(friendId: string) {
  const snap = useSyncExternalStore(subscribe, () => snapshot, () => EMPTY);
  const active = snap.friends.find((f) => f.userId === friendId)?.active ?? false;
  return { active, ready: snap.loaded, toggle: () => void toggle(friendId) };
}
