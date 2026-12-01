import { NextRequest, NextResponse } from "next/server";
import { getGoogleMapsServerKey } from "@/config/env";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/services/supabase/server";
import { sanitizeLatLng } from "@/lib/sanitize";
import { checkDailyLimit, checkRateLimit, dailyLimitedResponse, rateLimitedResponse } from "@/lib/rate-limit";
import { formatCompactRouteDistance, formatCompactRouteDuration } from "@/lib/route-formatters";

const DIRECTIONS_URL = "https://maps.googleapis.com/maps/api/directions/json";

type GoogleDirectionsResponse = {
  status: string;
  routes: {
    overview_polyline: { points: string };
    bounds?: unknown;
    legs: {
      distance?: { text?: string };
      duration?: { text?: string };
      start_address?: string;
      end_address?: string;
    }[];
  }[];
};

// Round coords to 4 decimal places (~11m) for cache key stability
function r(n: number) { return Math.round(n * 1e4) / 1e4; }

type DirectionsRequestBody = {
  waypoints: string[];
  travelMode?: string;
};

const MAX_WAYPOINTS = 25;
const MAX_WAYPOINT_LENGTH = 500;

function isDirectionsRequestBody(value: unknown): value is DirectionsRequestBody {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const { waypoints, travelMode } = candidate;
  return (
    Array.isArray(waypoints) &&
    waypoints.length >= 2 &&
    waypoints.length <= MAX_WAYPOINTS &&
    waypoints.every((item) => typeof item === "string" && item.trim().length > 0 && item.length <= MAX_WAYPOINT_LENGTH) &&
    (travelMode === undefined || typeof travelMode === "string")
  );
}

export async function POST(req: NextRequest) {
  // Try cookie-based auth first, then Bearer token fallback (browser client uses localStorage)
  let user = null;
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const supabase = createSupabaseServiceClient();
    const { data } = await supabase.auth.getUser(token);
    user = data.user;
  } else {
    const authClient = await createSupabaseServerClient();
    const { data } = await authClient.auth.getUser();
    user = data.user;
  }
  if (!user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const rl = await checkRateLimit(`directions:${user.id}`, 60, 60_000);
  if (rl.limited) return rateLimitedResponse(rl.retryAfter);
  const daily = await checkDailyLimit(user, "directions");
  if (daily.limited) return dailyLimitedResponse(daily);

  try {
    const body = await req.json() as unknown;
    if (!isDirectionsRequestBody(body)) {
      return NextResponse.json({ error: "Body inválido" }, { status: 400 });
    }
    const rawBody = body as Record<string, unknown>;
    const { waypoints, travelMode } = body;
    const originCoords = sanitizeLatLng(rawBody.originCoords);
    const destCoords = sanitizeLatLng(rawBody.destCoords);

    if (rawBody.originCoords != null && !originCoords) {
      return NextResponse.json({ error: "originCoords inválidas" }, { status: 400 });
    }
    if (rawBody.destCoords != null && !destCoords) {
      return NextResponse.json({ error: "destCoords inválidas" }, { status: 400 });
    }

    const TRAVEL_MODE_MAP: Record<string, string> = {
      APIE:  "walking",
      COCHE: "driving",
      TAXI:  "driving",
      BUS:   "transit",
      METRO: "transit",
      TREN:  "transit",
    };
    const mode = (travelMode && TRAVEL_MODE_MAP[travelMode]) ? TRAVEL_MODE_MAP[travelMode] : "driving";
    // Public transport: ask Google to prefer the vehicle the user picked (a preference, not a guarantee).
    const TRANSIT_PREFERENCE: Record<string, string> = {
      BUS:   "bus",
      METRO: "subway",
      TREN:  "train",
    };
    const transitMode = travelMode ? TRANSIT_PREFERENCE[travelMode] : undefined;
    // Cache key: the app's own transport value (same as route_cache_modo() in SQL). TAXI drives like COCHE.
    const cacheMode = travelMode && travelMode in TRAVEL_MODE_MAP && travelMode !== "TAXI" ? travelMode : "COCHE";

    // ── Cache lookup (only when both endpoints have stored coords) ──
    // Keyed by mode too: a walking leg must not reuse a driving result.
    if (originCoords && destCoords) {
      try {
        const supabase = createSupabaseServiceClient();
        const oLat = r(originCoords.lat), oLng = r(originCoords.lng);
        const dLat = r(destCoords.lat),   dLng = r(destCoords.lng);

        const { data: cached } = await supabase
          .from("route_cache")
          .select("polyline, distance, duration")
          .eq("origin_lat", oLat).eq("origin_lng", oLng)
          .eq("dest_lat",   dLat).eq("dest_lng",   dLng)
          .eq("modo", cacheMode)
          .maybeSingle();

        if (cached) {
          return NextResponse.json({
            polyline: cached.polyline,
            legs: [{
              distance: formatCompactRouteDistance(cached.distance),
              duration: formatCompactRouteDuration(cached.duration),
            }],
            cached: true,
          });
        }
      } catch { /* cache unavailable — continue to Google API */ }
    }

    // ── Call Google Directions API ──
    const origin      = waypoints[0];
    const destination = waypoints[waypoints.length - 1];
    const stops       = waypoints.slice(1, -1);

    const query = new URLSearchParams({
      origin,
      destination,
      mode,
      units: "metric",
      language: "es",
      key: getGoogleMapsServerKey(),
    });
    if (stops.length > 0) query.set("waypoints", stops.join("|"));
    if (transitMode) query.set("transit_mode", transitMode);

    const res = await fetch(`${DIRECTIONS_URL}?${query.toString()}`, { signal: AbortSignal.timeout(10_000) });
    const data = await res.json() as GoogleDirectionsResponse;

    if (data.status !== "OK") {
      return NextResponse.json({ error: data.status }, { status: 400 });
    }

    const route    = data.routes[0];
    const polyline = route.overview_polyline.points;
    const legs     = route.legs.map((leg) => ({
      distance: formatCompactRouteDistance(leg.distance?.text),
      duration: formatCompactRouteDuration(leg.duration?.text),
      start:    leg.start_address,
      end:      leg.end_address,
    }));

    // ── Store in cache ──
    if (originCoords && destCoords) {
      try {
        const supabase = createSupabaseServiceClient();
        await supabase.from("route_cache").upsert({
          origin_lat: r(originCoords.lat), origin_lng: r(originCoords.lng),
          dest_lat:   r(destCoords.lat),   dest_lng:   r(destCoords.lng),
          modo: cacheMode,
          polyline,
          distance: legs[0]?.distance ?? null,
          duration: legs[0]?.duration ?? null,
        }, { onConflict: "origin_lat,origin_lng,dest_lat,dest_lng,modo" });
      } catch { /* cache write failed — not critical */ }
    }

    return NextResponse.json({ polyline, legs, bounds: route.bounds });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[directions]", msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
