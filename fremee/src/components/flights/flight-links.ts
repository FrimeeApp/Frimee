/** A dónde lleva y qué dice un aviso de vuelo (push y panel de notificaciones). Sin React ni red. */

const DE_AMISTAD = ["vuelo_despegue", "vuelo_aterrizaje", "vuelo_retraso", "vuelo_cancelado"];
const PROPIOS = ["vuelo_propio_retraso", "vuelo_propio_cancelado"];

export type FlightNoticeMeta = { chat_id?: string; ticket_id?: string; hora_salida?: string; hora_llegada?: string; ciudad?: string };

/** El aviso de una amistad abre su chat con la línea desplegada; el de tu vuelo, el billete. null si no es de vuelos. */
export function flightNotificationPath(tipo: string, meta: Pick<FlightNoticeMeta, "chat_id" | "ticket_id">): string | null {
  if (DE_AMISTAD.includes(tipo)) return meta.chat_id ? `/messages?chat=${encodeURIComponent(meta.chat_id)}&vuelo=1` : "/messages";
  if (PROPIOS.includes(tipo)) return meta.ticket_id ? `/wallet?billete=${encodeURIComponent(meta.ticket_id)}` : "/wallet";
  return null;
}

/** El texto que sigue al nombre en el panel («Ana» + «ha despegado.»). Los de tu vuelo van enteros. */
export function flightNotificationLabel(tipo: string, meta: FlightNoticeMeta): string | null {
  switch (tipo) {
    case "vuelo_despegue": return "ha despegado.";
    case "vuelo_aterrizaje": return `ha aterrizado${meta.ciudad ? ` en ${meta.ciudad}` : ""}.`;
    case "vuelo_retraso": return `tiene el vuelo con retraso${meta.hora_salida ? ` y ahora sale a las ${meta.hora_salida}` : ""}.`;
    case "vuelo_cancelado": return "tiene el vuelo cancelado.";
    case "vuelo_propio_retraso": return `Tu vuelo sale con retraso${meta.hora_salida ? `, ahora a las ${meta.hora_salida}` : ""}.`;
    case "vuelo_propio_cancelado": return "Tu vuelo se ha cancelado.";
    default: return null;
  }
}
