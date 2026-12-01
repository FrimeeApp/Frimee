"use client";
/** Ajustes > Privacidad: de qué amistades quiero que me avisen cuando vuelen (tablero VueloAjustes). */

import { useState } from "react";
import { PersonAvatar } from "@/components/chat/nuevo/people";
import { Switch } from "@/components/ui/Switch";
import { useFlightWatchList } from "@/components/flights/watch";

const VISIBLE = 6;

export function FlightWatchList() {
  const { loaded, friends, toggle } = useFlightWatchList();
  const [all, setAll] = useState(false);
  if (!loaded || friends.length === 0) return null;
  const shown = all ? friends : friends.slice(0, VISIBLE);

  return (
    <div className="py-3">
      <p className="text-body-sm font-[var(--fw-medium)] text-app">Te avisamos de sus vuelos</p>
      <ul className="mt-1">
        {shown.map((f) => (
          <li key={f.userId} className="flex min-h-[52px] items-center gap-3">
            <PersonAvatar name={f.name} src={f.photo} size={36} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-app">{f.name}</span>
            <Switch checked={f.active} onChange={() => void toggle(f.userId)} label={`Avisarme de los vuelos de ${f.name}`} />
          </li>
        ))}
      </ul>
      {friends.length > VISIBLE && (
        <button type="button" onClick={() => setAll((v) => !v)} className="min-h-[44px] rounded-[8px] text-[15px] font-[var(--fw-semibold)] text-[var(--chat-accent-text)] hover:underline">
          {all ? "Ver menos" : `Ver las ${friends.length} amistades`}
        </button>
      )}
      <p className="mt-1 text-[14px] leading-snug text-muted">
        Te avisamos cuando despega, aterriza, se retrasa más de 30 minutos o se cancela. También lo puedes activar desde la línea del vuelo, en su chat.
      </p>
    </div>
  );
}
