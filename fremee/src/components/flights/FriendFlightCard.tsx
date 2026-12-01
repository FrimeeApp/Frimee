"use client";
/** Conecta la tarjeta «Estela» (FlightCard) con los datos de una amistad. */

import { FlightCard } from "@/components/flights/FlightCard";
import type { FriendFlight } from "@/components/flights/flight-state";

export function FriendFlightCard({ flight, name, avatarUrl, defaultExpanded }: { flight: FriendFlight; name: string; avatarUrl?: string | null; defaultExpanded?: boolean }) {
  return (
    <FlightCard
      traveler={{ name, avatarUrl: avatarUrl ?? undefined }}
      flight={{
        number: flight.flightNumber ?? "",
        from: { code: flight.from.iata, city: flight.from.city, timeZone: flight.from.tz },
        to: { code: flight.to.iata, city: flight.to.city, timeZone: flight.to.tz },
        departure: flight.depAt,
        arrival: flight.arrAt,
      }}
      defaultExpanded={defaultExpanded}
    />
  );
}
