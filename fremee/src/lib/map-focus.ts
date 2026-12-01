// Where a day's map should look when the day includes a long trip (a flight, a ferry):
// fitting the whole route leaves the activities on top of each other.

export type PuntoMapa = {
  lat: number;
  lng: number;
  /** An activity, a restaurant, a hotel… The two ends of a flight or a ferry are not. */
  esPlan: boolean;
};

/** Points closer than this to any point of a zone belong to that zone. */
const RADIO_ZONA_KM = 80;

function distanciaKm(a: PuntoMapa, b: PuntoMapa): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * The points of the zone with most plans (on a tie, the one the day ends in), in their
 * original order. null when the whole route should be shown: everything is in one zone,
 * or the day has nothing but the trip itself.
 */
export function zonaConMasPlanes<P extends PuntoMapa>(puntos: P[]): P[] | null {
  let zonas: P[][] = [];
  for (const punto of puntos) {
    const cerca = zonas.filter((zona) => zona.some((otro) => distanciaKm(otro, punto) <= RADIO_ZONA_KM));
    zonas = [...zonas.filter((zona) => !cerca.includes(zona)), [...cerca.flat(), punto]];
  }
  if (zonas.length < 2) return null;

  const planes = (zona: P[]) => zona.filter((p) => p.esPlan).length;
  const ultimo = (zona: P[]) => Math.max(...zona.map((p) => puntos.indexOf(p)));
  const [mejor] = [...zonas].sort((a, b) => planes(b) - planes(a) || ultimo(b) - ultimo(a));
  if (planes(mejor) === 0) return null;
  return puntos.filter((p) => mejor.includes(p));
}
