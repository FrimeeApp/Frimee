/**
 * Paradas que caen en el mismo punto del mapa: en vez de pintar un marcador encima de otro, un solo
 * marcador con un tramo por parada (cada uno con su número y su color). Sin React ni red.
 */

export type StopSegment = { text: string; color: string };

type LatLng = { lat: number; lng: number };

/** Las paradas a menos de ~1 m son «el mismo sitio». */
export const stopKey = (c: LatLng) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;

/** Índices de las paradas agrupados por punto, en orden de llegada. Las que no tienen coordenadas se saltan. */
export function groupStopsByPlace(coords: Array<LatLng | null>): Array<{ coord: LatLng; indexes: number[] }> {
  const groups = new Map<string, { coord: LatLng; indexes: number[] }>();
  coords.forEach((c, i) => {
    if (!c) return;
    const key = stopKey(c);
    const g = groups.get(key);
    if (g) g.indexes.push(i);
    else groups.set(key, { coord: c, indexes: [i] });
  });
  return [...groups.values()];
}

const SEG_W = 26;
const H = 28;
const MAX_SEGMENTS = 4;

/** Un icono (SVG) con un tramo redondeado por parada: «4 | 1». Más de 4: el último tramo cuenta las que faltan. */
export function stopPillIcon(segments: StopSegment[]): { url: string; width: number; height: number } {
  const shown = segments.length > MAX_SEGMENTS
    ? [...segments.slice(0, MAX_SEGMENTS - 1), { text: `+${segments.length - (MAX_SEGMENTS - 1)}`, color: "#9CA3AF" }]
    : segments;
  const w = SEG_W * shown.length;
  const pad = 2;
  const totalW = w + pad * 2;
  const totalH = H + pad * 2;
  const rects = shown.map((s, i) => `<rect x="${pad + i * SEG_W}" y="${pad}" width="${SEG_W}" height="${H}" fill="${s.color}"/>`).join("");
  const dividers = shown.slice(1).map((_, i) => `<line x1="${pad + (i + 1) * SEG_W}" y1="${pad}" x2="${pad + (i + 1) * SEG_W}" y2="${pad + H}" stroke="#fff" stroke-width="1.5"/>`).join("");
  const texts = shown.map((s, i) =>
    `<text x="${pad + i * SEG_W + SEG_W / 2}" y="${pad + H / 2 + 5}" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" font-weight="700" fill="#000">${s.text}</text>`,
  ).join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">` +
    `<defs><clipPath id="c"><rect x="${pad}" y="${pad}" width="${w}" height="${H}" rx="${H / 2}"/></clipPath></defs>` +
    `<g clip-path="url(#c)">${rects}${dividers}</g>` +
    `<rect x="${pad}" y="${pad}" width="${w}" height="${H}" rx="${H / 2}" fill="none" stroke="#fff" stroke-width="2"/>` +
    `${texts}</svg>`;
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, width: totalW, height: totalH };
}
