import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { saveCountryOfSubplan } from "./pasaporte.endpoint";

export type TipoSubplan =
  | "VUELO" | "TREN" | "BUS" | "BARCO" | "COCHE"
  | "HOTEL" | "RESTAURANTE" | "ACTIVIDAD" | "OTRO";

export const TIPOS_TRANSPORTE: TipoSubplan[] = ["VUELO", "BARCO"];

const TIPOS_SUBPLAN = new Set<string>(["VUELO", "TREN", "BUS", "BARCO", "COCHE", "HOTEL", "RESTAURANTE", "ACTIVIDAD", "OTRO"]);
/** A type that came from outside (a link, @frimee): only the known ones. */
export function isTipoSubplan(v: unknown): v is TipoSubplan {
  return typeof v === "string" && TIPOS_SUBPLAN.has(v);
}

/** Quién va a una actividad: «PARTICIPA» va, «RECHAZADO» no va (tabla subplan_usuarios). */
export type ParticipanteEstado = "PARTICIPA" | "RECHAZADO";
export type ParticipanteRow = { user_id: string; estado: ParticipanteEstado };
/** todos: van los miembros del plan · elegidos: lista a mano · abierta: se apunta quien quiera. */
export type ParticipantesModo = "todos" | "elegidos" | "abierta";

export type SubplanRow = {
  id: number;
  plan_id: number;
  parent_subplan_id: number | null;
  titulo: string;
  descripcion: string;
  inicio_at: string;
  fin_at: string;
  all_day: boolean;
  ubicacion_nombre: string;
  ubicacion_direccion: string | null;
  tipo: TipoSubplan;
  ubicacion_fin_nombre: string | null;
  ubicacion_fin_direccion: string | null;
  ubicacion_lat: number | null;
  ubicacion_lng: number | null;
  ubicacion_fin_lat: number | null;
  ubicacion_fin_lng: number | null;
  transporte_llegada: string | null;
  duracion_viaje: string | null;
  distancia_viaje: string | null;
  ruta_polyline: string | null;
  orden: number;
  estado: string;
  creado_por_user_id: string;
  created_at: string;
  participantes_modo: ParticipantesModo;
  participantes: ParticipanteRow[];
  link?: string | null;
};

export async function fetchSubplanes(planId: number): Promise<SubplanRow[]> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_subplan_list", { p_plan_id: planId });
  if (error) throw error;
  // Sin participantes (la base de datos aún sin migrar): se trata como «todos».
  return ((data ?? []) as SubplanRow[]).map((row) => ({
    ...row,
    participantes_modo: row.participantes_modo ?? "todos",
    participantes: row.participantes ?? [],
  }));
}

export async function setSubplanLink(subplanId: number, link: string): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_subplan_set_link", { p_subplan_id: subplanId, p_link: link });
  if (error) throw error;
}

/** Fotos y vídeos que se ven en una actividad: los puestos a mano y los que caen por su hora. */
export async function countSubplanPhotos(subplanId: number): Promise<number> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_subplan_fotos_contar", { p_subplan_id: subplanId });
  if (error) throw error;
  return Number(data ?? 0);
}

export type CreateSubplanParams = {
  planId: number;
  titulo: string;
  descripcion: string;
  inicioAt: string;
  finAt: string;
  allDay?: boolean;
  tipo?: TipoSubplan;
  ubicacionNombre?: string;
  ubicacionDireccion?: string | null;
  ubicacionFinNombre?: string | null;
  ubicacionFinDireccion?: string | null;
  ubicacionLat?: number | null;
  ubicacionLng?: number | null;
  ubicacionFinLat?: number | null;
  ubicacionFinLng?: number | null;
  transporteLlegada?: string | null;
  parentSubplanId?: number | null;
  /** Quién va. Sin lista, van todos los miembros del plan. */
  participantes?: string[];
  /** «abierta» empieza solo con quien la crea; con lista y sin modo es «elegidos». */
  modo?: ParticipantesModo;
};

export async function createSubplan(params: CreateSubplanParams): Promise<number> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_subplan_create", {
    p_plan_id:                  params.planId,
    p_titulo:                   params.titulo,
    p_descripcion:              params.descripcion,
    p_inicio_at:                params.inicioAt,
    p_fin_at:                   params.finAt,
    p_all_day:                  params.allDay ?? false,
    p_tipo:                     params.tipo ?? "ACTIVIDAD",
    p_ubicacion_nombre:         params.ubicacionNombre ?? "",
    p_ubicacion_direccion:      params.ubicacionDireccion ?? null,
    p_ubicacion_fin_nombre:     params.ubicacionFinNombre ?? null,
    p_ubicacion_fin_direccion:  params.ubicacionFinDireccion ?? null,
    p_ubicacion_lat:            params.ubicacionLat ?? null,
    p_ubicacion_lng:            params.ubicacionLng ?? null,
    p_ubicacion_fin_lat:        params.ubicacionFinLat ?? null,
    p_ubicacion_fin_lng:        params.ubicacionFinLng ?? null,
    p_transporte_llegada:       params.transporteLlegada ?? null,
    p_parent_subplan_id:        params.parentSubplanId ?? null,
    // Solo se mandan si se eligen: así una actividad normal sigue siendo «todos» sin tocar nada.
    ...(params.participantes ? { p_participantes: params.participantes } : {}),
    ...(params.modo ? { p_modo: params.modo } : {}),
  });
  if (error) throw error;
  const subplanId = data as number;
  saveCountryOfSubplan(subplanId, { tipo: params.tipo, nombre: params.ubicacionNombre, lat: params.ubicacionLat, lng: params.ubicacionLng });
  return subplanId;
}

export type UpdateSubplanParams = {
  subplanId: number;
  titulo: string;
  descripcion: string;
  inicioAt: string;
  finAt: string;
  allDay?: boolean;
  tipo?: TipoSubplan;
  ubicacionNombre?: string;
  ubicacionDireccion?: string | null;
  ubicacionFinNombre?: string | null;
  ubicacionFinDireccion?: string | null;
  ubicacionLat?: number | null;
  ubicacionLng?: number | null;
  ubicacionFinLat?: number | null;
  ubicacionFinLng?: number | null;
  transporteLlegada?: string | null;
};

export async function updateSubplan(params: UpdateSubplanParams): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_subplan_update", {
    p_subplan_id:           params.subplanId,
    p_titulo:               params.titulo,
    p_descripcion:          params.descripcion,
    p_inicio_at:            params.inicioAt,
    p_fin_at:               params.finAt,
    p_all_day:              params.allDay ?? false,
    p_tipo:                 params.tipo ?? "ACTIVIDAD",
    p_ubicacion_nombre:     params.ubicacionNombre ?? "",
    p_ubicacion_fin_nombre: params.ubicacionFinNombre ?? null,
    p_ubicacion_lat:        params.ubicacionLat ?? null,
    p_ubicacion_lng:        params.ubicacionLng ?? null,
    p_ubicacion_fin_lat:    params.ubicacionFinLat ?? null,
    p_ubicacion_fin_lng:    params.ubicacionFinLng ?? null,
    p_transporte_llegada:   params.transporteLlegada ?? null,
  });
  if (error) { console.error("[updateSubplan] full error:", JSON.stringify(error, null, 2)); throw error; }
  saveCountryOfSubplan(params.subplanId, { tipo: params.tipo, nombre: params.ubicacionNombre, lat: params.ubicacionLat, lng: params.ubicacionLng });
}

export async function updateSubplanTransporte(subplanId: number, transporte: string | null): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_subplan_save_transporte", {
    p_subplan_id: subplanId,
    p_transporte: transporte,
  });
  if (error) throw error;
}

export async function updateSubplanViaje(subplanId: number, duracion: string, distancia: string, polyline: string): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_subplan_save_viaje", {
    p_subplan_id: subplanId,
    p_duracion:   duracion,
    p_distancia:  distancia,
    p_polyline:   polyline,
  });
  if (error) throw error;
}

/** Borra (cancela) un subplan. Sus gastos se anulan o, por defecto, se desvinculan y se mantienen. */
export async function deleteSubplan(subplanId: number, deleteGastos = false): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_subplan_delete", {
    p_subplan_id: subplanId,
    p_delete_gastos: deleteGastos,
  });
  if (error) throw error;
}
