"use client";
/** Conecta la tarjeta «Estela» (FlightCard) con los datos de una amistad: su vuelo y el interruptor de avisos. */

import { FlightCard } from "@/components/flights/FlightCard";
import { useFlightWatch } from "@/components/flights/watch";
import type { FriendFlight } from "@/components/flights/flight-state";

export function FriendFlightCard({ flight, name, avatarUrl }: { flight: FriendFlight; name: string; avatarUrl?: string | null }) {
  const { active, ready, toggle } = useFlightWatch(flight.userId);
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
      notify={active}
      onNotifyChange={() => { if (ready) toggle(); }}
    />
  );
}
