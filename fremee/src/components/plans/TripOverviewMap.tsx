"use client";

import { goesMe } from "@/components/plans/participants/participantsModel";
import { requestDirections } from "@/components/plans/DayRouteMap";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { useEffect, useRef, useState, useCallback } from "react";
import { Maximize2, X } from "lucide-react";
import type { SubplanRow } from "@/services/api/endpoints/subplanes.endpoint";
import { TIPOS_TRANSPORTE } from "@/services/api/endpoints/subplanes.endpoint";
import { getGoogleMaps, loadGoogleMapsScript } from "@/lib/googleMaps";
import { groupStopsByPlace, stopPillIcon } from "@/lib/map-stop-markers";

type Props = {
  onExpandedChange?: (expanded: boolean) => void;
  /** «Solo lo mío»: solo las paradas de esta persona, numeradas de principio a fin. */
  onlyUserId?: string; subplanes: SubplanRow[]; heightClassName?: string };
type Coord = google.maps.LatLngLiteral;
type GoogleMapsApi = typeof google.maps;
type Point = { name: string; isDestination?: boolean; subplanIdx: number; coords: Coord | null };

function logTripOverviewMap(message: string, details?: unknown) {
  if (details !== undefined) {
    console.error(`[TripOverviewMap] ${message}`, details);
    return;
  }
  console.error(`[TripOverviewMap] ${message}`);
}

function isoDateOnly(iso: string) { return iso.slice(0, 10); }

function toCoord(lat: number | null | undefined, lng: number | null | undefined): Coord | null {
  if (lat == null || lng == null) return null;
  return { lat, lng };
}

async function geocode(address: string): Promise<Coord | null> {
  // A plan made without a place is saved as «Por decidir»: nothing to look up.
  if (!address.trim() || address.trim().toLowerCase() === "por decidir") return null;
  return new Promise((resolve) => {
    const maps = getGoogleMaps();
    const geocoder = new maps.Geocoder();
    geocoder.geocode({ address }, (results, status) => {
      if (status !== "OK" || !results?.[0]) {
        // A place Google does not know is not an error (the map just leaves it out).
        if (status !== "ZERO_RESULTS") logTripOverviewMap("Geocode sin resultado", { address, status });
        resolve(null);
        return;
      }
      const loc = results[0].geometry.location;
      resolve({ lat: loc.lat(), lng: loc.lng() });
    });
  });
}

function decodePath(encoded: string): Coord[] {
  const pts: Coord[] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < encoded.length) {
    let b, shift = 0, result = 0;
    do { b = encoded.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    shift = 0; result = 0;
    do { b = encoded.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    pts.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return pts;
}

const darkMapStyles = [
  { featureType: "all", elementType: "labels.text", stylers: [{ color: "#878787" }] },
  { featureType: "all", elementType: "labels.text.stroke", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "all", stylers: [{ color: "#f9f5ed" }] },
  { featureType: "road.highway", elementType: "all", stylers: [{ color: "#f5f5f5" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#c9c9c9" }] },
  { featureType: "water", elementType: "all", stylers: [{ color: "#aee0f4" }] },
];

const DAY_COLORS = ["#00C9A7", "#FF6B6B", "#4ECDC4", "#FFE66D", "#A855F7", "#F97316", "#3B82F6", "#EC4899"];

function delay(ms: number) { return new Promise<void>(r => setTimeout(r, ms)); }

function waitForMapIdle(map: google.maps.Map): Promise<void> {
  return new Promise((resolve) => {
    google.maps.event.addListenerOnce(map, "idle", () => resolve());
  });
}

function drawRoute(
  maps: GoogleMapsApi,
  map: google.maps.Map,
  path: Coord[],
  color: string,
  isArc: boolean,
) {
  if (path.length < 2) return;

  if (isArc) {
    new maps.Polyline({
      path,
      geodesic: true,
      strokeOpacity: 0,
      strokeWeight: 0,
      icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.5, strokeColor: color, scale: 3 }, offset: "0", repeat: "14px" }],
      map,
    });
    return;
  }

  new maps.Polyline({
    path,
    geodesic: true,
    strokeColor: color,
    strokeOpacity: 0.85,
    strokeWeight: 3,
    map,
  });
}

export default function TripOverviewMap({ subplanes, heightClassName = "h-[600px]", onExpandedChange, onlyUserId }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const abortedRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const mapObjRef = useRef<google.maps.Map | null>(null);
  const focusRef = useRef<google.maps.LatLngBounds | null>(null);

  const days = [...new Set(subplanes.filter(s => s.ubicacion_nombre && (!onlyUserId || goesMe(s, onlyUserId))).map(s => isoDateOnly(s.inicio_at)))].sort();
  const hasPoints = days.length > 0;

  const renderMap = useCallback(async () => {
    if (!hasPoints || !mapRef.current) return;
    abortedRef.current = true;
    await delay(10);
    abortedRef.current = false;

    setLoading(true);
    setError(null);

    try {
      await loadGoogleMapsScript();
      if (abortedRef.current || !mapRef.current) return;
      const maps = getGoogleMaps();

      mapRef.current.innerHTML = "";
      const map = new maps.Map(mapRef.current, {
        mapTypeId: "roadmap",
        disableDefaultUI: true,
        zoomControl: true,
        styles: darkMapStyles,
      });
      const bounds = new maps.LatLngBounds();
      // The view frames the stops at the destination: flights and boats (and where they leave
      // from) would pull it out to the whole country. Only a trip of just transport uses them.
      const focus = new maps.LatLngBounds();

      // Todas las paradas de todos los días: las que coinciden en un punto se dibujan juntas.
      const stops: Array<{ coord: Coord; text: string; color: string; title: string }> = [];

      let myNumber = 0;
      const session = onlyUserId ? (await createBrowserSupabaseClient().auth.getSession()).data.session : null;
      for (let di = 0; di < days.length; di++) {
        const date = days[di];
        const color = DAY_COLORS[di % DAY_COLORS.length];
        const items = subplanes
          .filter(s => isoDateOnly(s.inicio_at) === date && s.ubicacion_nombre)
          .sort((a, b) => a.inicio_at.localeCompare(b.inicio_at));

        const allPoints: Point[] = [];
        items.forEach((s, i) => {
          allPoints.push({ name: s.ubicacion_nombre, subplanIdx: i, coords: toCoord(s.ubicacion_lat, s.ubicacion_lng) });
          if (TIPOS_TRANSPORTE.includes(s.tipo) && s.ubicacion_fin_nombre) {
            allPoints.push({ name: s.ubicacion_fin_nombre, isDestination: true, subplanIdx: i, coords: toCoord(s.ubicacion_fin_lat, s.ubicacion_fin_lng) });
          }
        });
        // «Solo lo mío» deja mis paradas; `allIdx` dice si dos seguidas lo son también en el grupo.
        const points = allPoints
          .map((p, allIdx) => ({ ...p, allIdx }))
          .filter((p) => !onlyUserId || goesMe(items[p.subplanIdx], onlyUserId));
        if (points.length === 0) continue;

        const coords = await Promise.all(points.map(p => p.coords ? Promise.resolve(p.coords) : geocode(p.name)));
        if (abortedRef.current) return;

        coords.forEach((coord, i) => {
          if (!coord) return;
          bounds.extend(coord);
          const stop = items[points[i].subplanIdx];
          if (!points[i].isDestination && !TIPOS_TRANSPORTE.includes(stop?.tipo)) focus.extend(coord);
          stops.push({ coord, text: String(onlyUserId ? ++myNumber : i + 1), color, title: `Día ${di + 1} · ${points[i]?.name ?? ""}` });
        });

        for (let i = 0; i < points.length - 1; i++) {
          const from = coords[i];
          const to = coords[i + 1];
          if (!from || !to) continue;

          const fromSubplan = items[points[i].subplanIdx];
          const isArc = TIPOS_TRANSPORTE.includes(fromSubplan?.tipo) && !!points[i + 1]?.isDestination;
          const destSubplan = items[points[i + 1].subplanIdx];

          let path: Coord[];
          if (isArc) {
            path = Array.from({ length: 241 }, (_, t) => ({
              lat: from.lat + (to.lat - from.lat) * (t / 240),
              lng: from.lng + (to.lng - from.lng) * (t / 240),
            }));
          } else if (points[i + 1].allIdx !== points[i].allIdx + 1) {
            // El trayecto guardado es desde la actividad anterior del grupo: el mío se pide aparte.
            const mine = await requestDirections({
              waypoints: [`${from.lat},${from.lng}`, `${to.lat},${to.lng}`],
              from,
              to,
              travelMode: destSubplan?.transporte_llegada ?? "COCHE",
              accessToken: session?.access_token,
            }).catch(() => null);
            if (abortedRef.current) return;
            path = mine?.polyline ? decodePath(mine.polyline) : [from, to];
          } else if (destSubplan?.ruta_polyline) {
            path = maps.geometry?.encoding
              ? maps.geometry.encoding.decodePath(destSubplan.ruta_polyline).map((point) => ({ lat: point.lat(), lng: point.lng() }))
              : decodePath(destSubplan.ruta_polyline);
          } else {
            path = [from, to];
          }

          drawRoute(maps, map, path, color, isArc);
        }
      }

      if (abortedRef.current) return;
      for (const g of groupStopsByPlace(stops.map((s) => s.coord))) {
        const here = g.indexes.map((k) => stops[k]);
        if (here.length === 1) {
          const s = here[0];
          new maps.Marker({
            position: g.coord,
            map,
            label: { text: s.text, color: "#000", fontWeight: "bold", fontSize: "14px" },
            icon: { path: maps.SymbolPath.CIRCLE, fillColor: s.color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2, scale: 12 },
            title: s.title,
          });
          continue;
        }
        const pill = stopPillIcon(here.map((s) => ({ text: s.text, color: s.color })));
        new maps.Marker({
          position: g.coord,
          map,
          icon: { url: pill.url, scaledSize: new maps.Size(pill.width, pill.height), anchor: new maps.Point(pill.width / 2, pill.height / 2) },
          title: here.map((s) => s.title).join("\n"),
        });
      }
      const view = focus.isEmpty() ? bounds : focus;
      mapObjRef.current = map;
      focusRef.current = view.isEmpty() ? null : view;
      if (!view.isEmpty()) {
        map.fitBounds(view, 48);
        await waitForMapIdle(map);
      }
      if (abortedRef.current) return;
      setLoading(false);
    } catch (error) {
      logTripOverviewMap("Error renderizando mapa general", {
        error,
        totalSubplanes: subplanes.length,
        totalDays: days.length,
      });
      if (!abortedRef.current) setError("No se pudo cargar el mapa");
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subplanes, onlyUserId]);

  useEffect(() => {
    renderMap();
    return () => { abortedRef.current = true; };
  }, [renderMap]);

  // Full screen: the same map grows over the page; it frames the destination again at its new size.
  useEffect(() => {
    const map = mapObjRef.current;
    const view = focusRef.current;
    if (map && view) requestAnimationFrame(() => map.fitBounds(view, 48));
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  useEffect(() => {
    onExpandedChange?.(expanded);
    return () => onExpandedChange?.(false);
  }, [expanded, onExpandedChange]);

  if (!hasPoints) {
    return (
      <div className="flex h-[400px] items-center justify-center rounded-card border border-app bg-surface-inset text-body-sm text-muted">
        Sin ubicaciones registradas en el plan
      </div>
    );
  }

  return (
    <div
      {...(expanded ? { role: "dialog", "aria-modal": true, "aria-label": "Mapa del viaje" } : {})}
      className={expanded ? "fixed inset-0 z-[85] bg-app" : "overflow-hidden rounded-card border border-app"}
    >
      <div className={`relative ${expanded ? "h-full" : heightClassName} w-full bg-surface-inset`}>
        <div ref={mapRef} className={`absolute inset-0 ${loading ? "opacity-0" : "opacity-100"}`} />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-inset text-body-sm text-muted">
            Cargando mapa del viaje...
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-inset text-body-sm text-[var(--error)]">
            {error}
          </div>
        )}
        {!loading && !error && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`absolute z-10 flex items-center justify-center rounded-full border border-white/12 bg-black/58 text-white shadow-[0_8px_20px_rgba(0,0,0,0.34)] backdrop-blur-sm transition-transform hover:scale-[1.04] hover:bg-black/66 ${expanded ? "right-[max(var(--space-3),env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+var(--space-3))] size-[38px]" : "right-3 top-3 size-[34px]"}`}
            title={expanded ? "Cerrar pantalla completa" : "Ver mapa en pantalla completa"}
            aria-label={expanded ? "Cerrar pantalla completa" : "Ver mapa en pantalla completa"}
          >
            {expanded ? <X className="size-[18px]" strokeWidth={1.9} /> : <Maximize2 className="size-[16px]" strokeWidth={1.9} />}
          </button>
        )}
        {days.length > 1 && !loading && (
          <div className="absolute bottom-3 left-3 flex flex-col gap-1 rounded-[8px] bg-[#1a1a2e]/90 px-3 py-2 backdrop-blur-sm">
            {days.map((date, i) => {
              const d = new Date(date + "T12:00:00");
              const label = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).toUpperCase();
              return (
                <div key={date} className="flex items-center gap-2">
                  <span className="size-[10px] shrink-0 rounded-full" style={{ backgroundColor: DAY_COLORS[i % DAY_COLORS.length] }} />
                  <span className="text-[14px] text-white/80">{label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
