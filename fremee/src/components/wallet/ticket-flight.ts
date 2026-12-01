/** Retraso o cancelación de un billete de vuelo, tal como los guarda flight_status. Sin React ni red. */

/** `example`: dato de ejemplo (cuenta de invitado o plan de ejemplo), no de la API. */
export type TicketFlight = { estado: "retrasado" | "cancelado"; salida?: string; llegada?: string; example?: boolean };

/** Solo se enseña de los billetes próximos y cuando el vuelo va con retraso o se ha cancelado. */
export function ticketFlightFromRow(
  estado: string | null | undefined,
  salida: string | null | undefined,
  llegada: string | null | undefined,
  status: string,
  example?: boolean | null,
): TicketFlight | undefined {
  if (status !== "upcoming" || (estado !== "retrasado" && estado !== "cancelado")) return undefined;
  return { estado, salida: salida ?? undefined, llegada: llegada ?? undefined, ...(example ? { example: true } : {}) };
}

/**
 * Lo que pinta la tarjeta. `startsAt` es la hora del billete (nunca se modifica): con retraso se enseña la nueva y,
 * debajo, «antes 18:55».
 */
export function ticketFlightInfo(
  flight: TicketFlight | undefined,
  startsAt: string,
  fmtTime: (iso: string) => string,
): { chip: string; startsAt: string; before: string | null; aria: string } | null {
  if (!flight) return null;
  if (flight.estado === "cancelado") return { chip: "Cancelado", startsAt, before: null, aria: "cancelado" };
  if (!flight.salida) return { chip: "Retrasado", startsAt, before: null, aria: "retrasado" };
  return {
    chip: "Retrasado",
    startsAt: flight.salida,
    before: `antes ${fmtTime(startsAt)}`,
    aria: `retrasado, sale a las ${fmtTime(flight.salida)}`,
  };
}
