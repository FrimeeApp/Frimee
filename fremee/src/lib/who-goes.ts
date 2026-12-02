/**
 * «Quién va» de una actividad: lógica pura (sin React ni red).
 * Textos y reglas del tablero «Participantes por actividad · Sistema» (pa-sistema).
 */

export type WhoGoesPerson = {
  id: string;
  nombre: string;
  foto?: string | null;
};

/** Alguien que va y ya está en otra actividad del plan que se pisa con esta. */
export type WhoGoesConflict = {
  personId: string;
  /** Título de la otra actividad: «Cena en La Latina». */
  actividad: string;
  /** Opcional: «21:00 – 23:00». */
  horas?: string;
  /** Id de la otra actividad, para «Ver actividad». */
  subplanId?: number;
};

export function firstName(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] || nombre;
}

/** «Ana» · «Ana y Clara» · «Ana, Clara y Dani». */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

const collator = new Intl.Collator("es", { sensitivity: "base" });

/** Tú primero; el resto por nombre. */
export function orderPeople<T extends WhoGoesPerson>(people: T[], meId?: string | null): T[] {
  return [...people].sort((a, b) => {
    if (a.id === meId) return -1;
    if (b.id === meId) return 1;
    return collator.compare(a.nombre, b.nombre);
  });
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Busca por cualquier palabra del nombre, sin tildes ni mayúsculas. «tu» también te encuentra a ti. */
export function filterPeople<T extends WhoGoesPerson>(people: T[], query: string, meId?: string | null): T[] {
  const q = fold(query);
  if (!q) return people;
  return people.filter((p) => {
    const words = fold(p.nombre).split(/\s+/);
    if (p.id === meId) words.push("tu");
    return words.some((w) => w.startsWith(q)) || fold(p.nombre).includes(q);
  });
}

function displayName(p: WhoGoesPerson, meId?: string | null, capital = true): string {
  if (p.id === meId) return capital ? "Tú" : "tú";
  return firstName(p.nombre);
}

/** Nombres de pila de los marcados, con «Tú» delante si vas. */
function goingNames(people: WhoGoesPerson[], selected: ReadonlySet<string>, meId?: string | null): string[] {
  return orderPeople(people.filter((p) => selected.has(p.id)), meId).map((p) => displayName(p, meId));
}

/**
 * Resumen de una línea para el campo «Quién va».
 * Todos (8) · Todos menos Dani · Tú, Ana y Clara · Tú, Ana y 3 más · Solo vas tú · Solo va Marcos · Nadie marcado
 */
export function whoGoesSummary(people: WhoGoesPerson[], selected: ReadonlySet<string>, meId?: string | null): string {
  const total = people.length;
  const going = people.filter((p) => selected.has(p.id));
  const n = going.length;
  if (n === 0) return "Nadie marcado";
  if (n === total) return `Todos (${total})`;
  if (n === 1) return going[0].id === meId ? "Solo vas tú" : `Solo va ${firstName(going[0].nombre)}`;
  const missing = people.filter((p) => !selected.has(p.id));
  if (total >= 5 && missing.length <= 2) {
    return `Todos menos ${listNames(orderPeople(missing, meId).map((p) => displayName(p, meId, false)))}`;
  }
  const names = goingNames(people, selected, meId);
  if (n <= 3) return listNames(names);
  return `${names.slice(0, 2).join(", ")} y ${n - 2} más`;
}

/** Segunda línea del campo: «5 de 8 · Dani, Pablo y Sara no van» o los nombres si van todos. */
export function whoGoesDetail(people: WhoGoesPerson[], selected: ReadonlySet<string>, meId?: string | null): string {
  const total = people.length;
  const n = people.filter((p) => selected.has(p.id)).length;
  if (n === 0) return `0 de ${total}`;
  if (n === total) {
    const names = goingNames(people, selected, meId);
    return names.length <= 3 ? listNames(names) : `${names.slice(0, 3).join(", ")} y ${names.length - 3} más`;
  }
  const missing = orderPeople(people.filter((p) => !selected.has(p.id)), meId).map((p) => displayName(p, meId, false));
  if (missing.length <= 3) {
    const verb = missing.length === 1 ? (missing[0] === "tú" ? "no vas" : "no va") : "no van";
    const who = listNames(missing);
    return `${n} de ${total} · ${who.charAt(0).toUpperCase()}${who.slice(1)} ${verb}`;
  }
  return `${n} de ${total}`;
}

/** Recuento corto para el itinerario y el detalle: «Todos» · «Van 6» · «Solo va Marcos» · «Ya no va nadie». */
export function goingCountLabel(people: WhoGoesPerson[], selected: ReadonlySet<string>, meId?: string | null): string {
  const going = people.filter((p) => selected.has(p.id));
  if (going.length === 0) return "Ya no va nadie";
  if (going.length === people.length) return "Todos";
  if (going.length === 1) return going[0].id === meId ? "Solo vas tú" : `Solo va ${firstName(going[0].nombre)}`;
  return `Van ${going.length}`;
}

/** Al menos una persona: una actividad sin nadie no puede guardarse. */
export function validateWhoGoes(selected: ReadonlySet<string> | readonly string[]): string | null {
  const n = Array.isArray(selected) ? selected.length : (selected as ReadonlySet<string>).size;
  return n > 0 ? null : "Marca al menos a una persona. Una actividad sin nadie no puede guardarse.";
}

/** Solo cuentan los solapes de quien va a esta actividad. */
export function relevantConflicts(conflicts: WhoGoesConflict[], selected: ReadonlySet<string>): WhoGoesConflict[] {
  return conflicts.filter((c) => selected.has(c.personId));
}

/** Una actividad con las personas a las que se les pisa: «Cena en La Latina» → Ana, Dani. */
export type ConflictGroup = { key: string; actividad: string; horas?: string; subplanId?: number; personIds: string[] };

/** Agrupa los solapes por actividad (una fila por actividad, con todas las personas a las que se les pisa). */
export function groupConflicts(conflicts: WhoGoesConflict[]): ConflictGroup[] {
  const groups = new Map<string, ConflictGroup>();
  for (const c of conflicts) {
    const key = c.subplanId != null ? `s${c.subplanId}` : `t${c.actividad}`;
    const g = groups.get(key) ?? { key, actividad: c.actividad, horas: c.horas, subplanId: c.subplanId, personIds: [] };
    if (!g.personIds.includes(c.personId)) g.personIds.push(c.personId);
    groups.set(key, g);
  }
  return [...groups.values()];
}

/**
 * Titular de la banda ámbar de solape.
 * «Ana ya tiene Cena en La Latina a esa hora» · «Tú ya tienes …» · «Ana y Dani ya tienen otras cosas a esa hora»
 * · «Ana, Dani y 2 más ya tienen otras cosas a esa hora». null si no hay solape.
 */
export function overlapHeadline(conflicts: WhoGoesConflict[], people: WhoGoesPerson[], meId?: string | null): string | null {
  const groups = groupConflicts(conflicts);
  if (groups.length === 0) return null;
  const persona = (id: string) => people.find((p) => p.id === id);
  const ids = [...new Set(groups.flatMap((g) => g.personIds))];
  const names = orderPeople(ids.map((id) => persona(id) ?? { id, nombre: "Alguien" }), meId).map((p) => displayName(p, meId));
  const who = names.length <= 2 ? listNames(names) : `${names.slice(0, 2).join(", ")} y ${names.length - 2} más`;
  if (groups.length === 1) {
    // Una sola actividad, para una o varias personas.
    if (ids.length === 1) {
      return ids[0] === meId ? `Tú ya tienes ${groups[0].actividad} a esa hora` : `${who} ya tiene ${groups[0].actividad} a esa hora`;
    }
    return `${who} ya tienen ${groups[0].actividad} a esa hora`;
  }
  if (ids.length === 1) return ids[0] === meId ? "Tú ya tienes otras cosas a esa hora" : `${who} ya tiene otras cosas a esa hora`;
  return `${who} ya tienen otras cosas a esa hora`;
}
