import type { CSSProperties } from "react";

export type AvatarStackPerson = {
  id: string;
  nombre: string;
  foto?: string | null;
};

type AvatarStackProps = {
  people: AvatarStackPerson[];
  /** Avatares visibles; el resto va en «+N». 4 en el itinerario, 5 en el campo «Quién va». */
  max?: number;
  /** Diámetro en px: 22 itinerario, 24 tarjetas, 26 campo, 30 detalle. */
  size?: number;
  /** Color del anillo que separa avatares: el fondo sobre el que va la pila. */
  ring?: string;
  /**
   * Texto para lectores de pantalla («Ana, Dani, Lucía y tú»). Sin él, la pila es decorativa
   * (aria-hidden) y el texto de al lado nombra a la gente, que es lo habitual.
   */
  label?: string;
  className?: string;
};

function initial(nombre: string) {
  return (nombre.trim()[0] ?? "?").toUpperCase();
}

/**
 * Pila de avatares solapados con «+N» (tablero pa-sistema · «Pila de avatares»).
 * Sin sombras ni desenfoques: va en filas de listas largas (moto g15).
 */
export function AvatarStack({ people, max = 4, size = 24, ring = "var(--bg)", label, className = "" }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  const overlap = Math.round(size * 0.28);
  const fontSize = Math.max(9, Math.round(size * 0.42));
  const base: CSSProperties = { height: size, boxShadow: `0 0 0 2px ${ring}` };

  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };

  return (
    <span {...a11y} className={`inline-flex shrink-0 items-center ${className}`} style={{ paddingLeft: 2, paddingRight: 2 }}>
      {shown.map((p, i) => (
        <span
          key={p.id}
          className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-app bg-surface-2 font-[var(--fw-semibold)] text-app"
          style={{ ...base, width: size, fontSize, marginLeft: i === 0 ? 0 : -overlap }}
        >
          {p.foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- avatar de storage, cualquier tamaño
            <img src={p.foto} alt="" className="size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
          ) : (
            initial(p.nombre)
          )}
        </span>
      ))}
      {rest > 0 && (
        <span
          className="flex shrink-0 items-center justify-center rounded-full border border-app bg-[var(--surface-inset)] font-[var(--fw-semibold)] tabular-nums text-app"
          style={{ ...base, minWidth: size + 6, padding: "0 4px", fontSize: Math.max(10, Math.round(size * 0.4)), marginLeft: -overlap }}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}
