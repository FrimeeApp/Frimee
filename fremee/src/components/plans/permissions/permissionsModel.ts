/** Same keys and values as plan.permisos in the database. */
export type PlanPermissions = {
  crear: "todos" | "admins";
  editar: "todos" | "admins";
  borrar: "creador" | "admins";
  gastos: "todos" | "admins";
  invitar: "todos" | "admins";
  entrar: "directa" | "aprobacion";
  nuevas: "todos" | "abierta";
  /** What happens to what the group approves by vote. */
  propuestas: "auto" | "admin";
};

export type PermissionKey = keyof PlanPermissions;

export const OPEN: PlanPermissions = { crear: "todos", editar: "todos", borrar: "creador", gastos: "todos", invitar: "admins", entrar: "directa", nuevas: "todos", propuestas: "auto" };
export const ADMINS_ONLY: PlanPermissions = { crear: "admins", editar: "admins", borrar: "admins", gastos: "admins", invitar: "admins", entrar: "aprobacion", nuevas: "abierta", propuestas: "admin" };

/*
 * «Ajustes del plan»: one line per setting. `enabled` says whether it works yet; the others stay hidden until they
 * are programmed. Later (no redesign needed): approving who joins by link, the invite link, who edits the plan,
 * who uploads photos.
 */
export type SettingKey = PermissionKey | "tareas" | "frimee";
export type SettingBlock = "Gente" | "Plan y actividades" | "Dinero" | "Propuestas" | "Extras";

export type SettingDef = {
  key: SettingKey;
  block: SettingBlock;
  label: string;
  /** The first one is the default; a switch goes off, on. */
  options: [{ value: string; label: string }, { value: string; label: string }];
  kind: "menu" | "switch";
  /** Moved by «Solo los admins organizan». */
  master?: boolean;
  /** Only where the name is not enough. */
  help?: string;
  enabled: boolean;
};

const ALL = { value: "todos", label: "Todos" };
const ADMINS = { value: "admins", label: "Solo admins" };
const OFF = { value: "no", label: "Desactivado" };
const ON = { value: "si", label: "Activado" };

export const SETTINGS: SettingDef[] = [
  { key: "invitar", block: "Gente", label: "Quién invita", options: [ADMINS, ALL], kind: "menu", enabled: true },
  { key: "entrar", block: "Gente", label: "Entrar con el enlace", options: [{ value: "directa", label: "Entra directamente" }, { value: "aprobacion", label: "Lo aprueba un admin" }], kind: "menu", enabled: true },
  { key: "crear", block: "Plan y actividades", label: "Añadir actividades e ideas", options: [ALL, ADMINS], kind: "menu", master: true, enabled: true },
  { key: "editar", block: "Plan y actividades", label: "Editar y poner o quitar día", options: [ALL, ADMINS], kind: "menu", master: true, enabled: true },
  { key: "borrar", block: "Plan y actividades", label: "Borrar actividades e ideas", options: [{ value: "creador", label: "Quien lo creó y admins" }, ADMINS], kind: "menu", master: true, enabled: true },
  { key: "nuevas", block: "Plan y actividades", label: "Actividades nuevas", options: [{ value: "todos", label: "Va todo el grupo" }, { value: "abierta", label: "Se apunta quien quiera" }], kind: "menu", enabled: true },
  { key: "gastos", block: "Dinero", label: "Añadir gastos", options: [ALL, ADMINS], kind: "menu", master: true, enabled: true },
  { key: "propuestas", block: "Propuestas", label: "Propuestas aprobadas", options: [{ value: "auto", label: "Se aplican solas" }, { value: "admin", label: "Esperan al admin" }], kind: "menu", enabled: true },
  { key: "tareas", block: "Extras", label: "Tablero de tareas", options: [OFF, ON], kind: "switch", help: "Añade la pestaña Tareas al plan", enabled: false },
  { key: "frimee", block: "Extras", label: "Frimee sugiere planes", options: [OFF, ON], kind: "switch", enabled: true },
];

const BLOCKS: SettingBlock[] = ["Gente", "Plan y actividades", "Dinero", "Propuestas", "Extras"];

/** What is shown: a block with nothing to show does not appear. */
export function visibleBlocks(hidden: ReadonlySet<SettingKey> = new Set(), defs: SettingDef[] = SETTINGS) {
  return BLOCKS
    .map((block) => ({ block, rows: defs.filter((d) => d.enabled && d.block === block && !hidden.has(d.key)) }))
    .filter((group) => group.rows.length > 0);
}

export const MASTER_KEYS = SETTINGS.filter((d) => d.master && d.enabled).map((d) => d.key as PermissionKey);

export const adminsOnlyCount = (p: PlanPermissions) => MASTER_KEYS.filter((key) => p[key] === "admins").length;

/** What this person can do. Joining, leaving and «Me interesa» are always open. */
export function planCan(p: PlanPermissions, isAdmin: boolean, meId: string) {
  return {
    create: isAdmin || p.crear !== "admins",
    edit: isAdmin || p.editar !== "admins",
    expense: isAdmin || p.gastos !== "admins",
    invite: isAdmin || p.invitar === "todos",
    delete: (creatorId: string | null | undefined) => isAdmin || (p.borrar !== "admins" && Boolean(meId) && creatorId === meId),
  };
}

/** Transport and lodging are everyone's, whatever «Actividades nuevas» says. Same list as the database. */
const FOR_EVERYONE = new Set(["VUELO", "TREN", "BUS", "BARCO", "COCHE", "HOTEL"]);

/** Whether a new activity of this kind starts with only its creator going. */
export const startsOpen = (p: Pick<PlanPermissions, "nuevas">, tipo: string | null) => p.nuevas === "abierta" && !FOR_EVERYONE.has(tipo ?? "");

/** «tú y Ana», «Ana, Clara y 2 más». */
export function adminNames(admins: { id: string; nombre: string }[], meId: string): string {
  const names = [...admins]
    .sort((a, b) => Number(b.id === meId) - Number(a.id === meId))
    .map((a) => (a.id === meId ? "tú" : a.nombre.split(" ")[0]));
  if (names.length <= 1) return names[0] ?? "";
  if (names.length > 3) return `${names[0]}, ${names[1]} y ${names.length - 2} más`;
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/** Plans where I can't add activities, add expenses or invite: they are not offered where you pick a plan. */
export type BlockedPlans = { create: ReadonlySet<number>; expense: ReadonlySet<number>; invite: ReadonlySet<number> };

export const NOTHING_BLOCKED: BlockedPlans = { create: new Set(), expense: new Set(), invite: new Set() };

export function blockedPlans(rows: { planId: number; isAdmin: boolean; permissions: Partial<PlanPermissions> | null }[]): BlockedPlans {
  const create = new Set<number>();
  const expense = new Set<number>();
  const invite = new Set<number>();
  for (const row of rows) {
    const may = planCan({ ...OPEN, ...row.permissions }, row.isAdmin, "");
    if (!may.create) create.add(row.planId);
    if (!may.expense) expense.add(row.planId);
    if (!may.invite) invite.add(row.planId);
  }
  return { create, expense, invite };
}
