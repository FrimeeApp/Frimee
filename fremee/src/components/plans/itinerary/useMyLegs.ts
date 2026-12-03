import { useEffect, useRef, useState } from "react";
import { requestDirections } from "@/components/plans/DayRouteMap";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { formatCompactRouteDistance, formatCompactRouteDuration } from "@/lib/route-formatters";
import type { LegRequest } from "@/hooks/useComputeMissingLegs";

export type MyLeg = { duracion: string; distancia: string };

/**
 * Trayectos de «Solo lo mío» entre dos actividades mías que en el grupo no van seguidas.
 * Solo se enseñan: el trayecto guardado de la actividad es el del grupo y no se toca.
 */
export function useMyLegs(requests: LegRequest[]): Map<number, MyLeg> {
  const [done, setDone] = useState<Map<string, MyLeg>>(() => new Map());
  const requested = useRef(new Set<string>());

  useEffect(() => {
    const pending = requests.filter((leg) => !requested.current.has(leg.key));
    if (pending.length === 0) return;
    pending.forEach((leg) => requested.current.add(leg.key));
    void (async () => {
      const { data: { session } } = await createBrowserSupabaseClient().auth.getSession();
      for (const leg of pending) {
        try {
          const data = await requestDirections({
            waypoints: [`${leg.from.lat},${leg.from.lng}`, `${leg.to.lat},${leg.to.lng}`],
            from: leg.from,
            to: leg.to,
            travelMode: leg.mode,
            accessToken: session?.access_token,
          });
          const result = data.legs?.[0];
          if (!result?.duration) continue;
          const value = { duracion: formatCompactRouteDuration(result.duration), distancia: formatCompactRouteDistance(result.distance) };
          setDone((prev) => new Map(prev).set(leg.key, value));
        } catch (error) {
          console.warn("[trayectos] No se pudo calcular tu tramo", leg.key, error);
        }
      }
    })();
  }, [requests]);

  const byDest = new Map<number, MyLeg>();
  for (const leg of requests) {
    const value = done.get(leg.key);
    if (value) byDest.set(leg.destId, value);
  }
  return byDest;
}
