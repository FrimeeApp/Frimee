import { createBrowserSupabaseClient } from "@/services/supabase/client";

export type FlightVisibility = "AMISTADES" | "NADIE";

/** Quién ve que estás volando: tus amistades (por defecto) o nadie. */
export async function fetchFlightVisibility(): Promise<FlightVisibility> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_vuelos_visibilidad_get");
  if (error) throw error;
  return data === "NADIE" ? "NADIE" : "AMISTADES";
}

export async function saveFlightVisibility(visibility: FlightVisibility): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_vuelos_visibilidad_set", { p_visibilidad: visibility });
  if (error) throw error;
}

export type FlightWatchFriend = { userId: string; name: string; photo: string | null; active: boolean };

/** Mis amistades con su interruptor «Avisarme de sus vuelos» (las activadas primero). */
export async function fetchFlightWatches(): Promise<FlightWatchFriend[]> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_vuelos_avisar_lista");
  if (error) throw error;
  return ((data ?? []) as { user_id: string; nombre: string; foto: string | null; activo: boolean }[]).map((r) => ({
    userId: r.user_id, name: r.nombre, photo: r.foto, active: r.activo,
  }));
}

export async function saveFlightWatch(friendId: string, active: boolean): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_vuelos_avisar_set", { p_friend: friendId, p_activo: active });
  if (error) throw error;
}
