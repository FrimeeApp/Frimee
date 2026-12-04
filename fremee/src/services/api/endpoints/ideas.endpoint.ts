import { createBrowserSupabaseClient } from "@/services/supabase/client";
import type { CreateSubplanParams, TipoSubplan } from "./subplanes.endpoint";

/** An activity with no day yet (table plan_idea). */
export type IdeaRow = {
  id: number;
  plan_id: number;
  titulo: string;
  descripcion: string;
  tipo: TipoSubplan;
  ubicacion_nombre: string;
  ubicacion_lat: number | null;
  ubicacion_lng: number | null;
  ubicacion_fin_nombre: string | null;
  ubicacion_fin_lat: number | null;
  ubicacion_fin_lng: number | null;
  link: string | null;
  /** The activity it used to be, with its expenses and bookings. */
  subplan_id: number | null;
  creado_por_user_id: string | null;
  created_at: string;
  /** The open vote on it («Proponer al grupo»). */
  votacion_id: number | null;
  /** The group said yes and an admin has to accept it. */
  por_aceptar: boolean;
  /** The result that approved it: «Aprobada · 4 a 1». */
  aprobada_si: number | null;
  aprobada_no: number | null;
  /** «Me interesa». */
  interesados: string[];
};

export async function fetchIdeas(planId: number): Promise<IdeaRow[]> {
  const { data, error } = await createBrowserSupabaseClient()
    .from("plan_idea")
    .select("*, plan_idea_interes(user_id)")
    .eq("plan_id", planId);
  if (error) throw error;
  return ((data ?? []) as (Omit<IdeaRow, "interesados"> & { plan_idea_interes: { user_id: string }[] | null })[]).map(
    ({ plan_idea_interes, ...row }) => ({ ...row, interesados: (plan_idea_interes ?? []).map((i) => i.user_id) }),
  );
}

export type SaveIdeaParams = {
  planId: number;
  ideaId?: number | null;
  titulo: string;
  descripcion: string;
  tipo: TipoSubplan;
  ubicacionNombre: string;
  ubicacionLat: number | null;
  ubicacionLng: number | null;
  ubicacionFinNombre: string | null;
  ubicacionFinLat: number | null;
  ubicacionFinLng: number | null;
  link: string;
};

export async function saveIdea(p: SaveIdeaParams): Promise<number> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_idea_guardar", {
    p_plan_id: p.planId,
    p_idea_id: p.ideaId ?? null,
    p_titulo: p.titulo,
    p_descripcion: p.descripcion,
    p_tipo: p.tipo,
    p_ubicacion_nombre: p.ubicacionNombre,
    p_ubicacion_lat: p.ubicacionLat,
    p_ubicacion_lng: p.ubicacionLng,
    p_ubicacion_fin_nombre: p.ubicacionFinNombre,
    p_ubicacion_fin_lat: p.ubicacionFinLat,
    p_ubicacion_fin_lng: p.ubicacionFinLng,
    p_link: p.link,
  });
  if (error) throw error;
  return data as number;
}

export async function deleteIdea(ideaId: number, deleteGastos = false): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_idea_borrar", { p_idea_id: ideaId, p_delete_gastos: deleteGastos });
  if (error) throw error;
}

export async function setIdeaInterest(ideaId: number, interested: boolean): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_idea_interes", { p_idea_id: ideaId, p_interesa: interested });
  if (error) throw error;
}

/** Gives an idea a day: it becomes an activity (the same one, if it used to be one). */
export async function scheduleIdea(ideaId: number, p: Omit<CreateSubplanParams, "planId">): Promise<number> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_idea_programar", {
    p_idea_id: ideaId,
    p_titulo: p.titulo,
    p_descripcion: p.descripcion,
    p_inicio_at: p.inicioAt,
    p_fin_at: p.finAt,
    p_all_day: p.allDay ?? false,
    p_tipo: p.tipo ?? "ACTIVIDAD",
    p_ubicacion_nombre: p.ubicacionNombre ?? "",
    p_ubicacion_lat: p.ubicacionLat ?? null,
    p_ubicacion_lng: p.ubicacionLng ?? null,
    p_ubicacion_fin_nombre: p.ubicacionFinNombre ?? null,
    p_ubicacion_fin_lat: p.ubicacionFinLat ?? null,
    p_ubicacion_fin_lng: p.ubicacionFinLng ?? null,
    p_transporte_llegada: p.transporteLlegada ?? null,
    p_participantes: p.participantes ?? null,
    p_modo: p.modo ?? null,
  });
  if (error) throw error;
  return data as number;
}

/** «Pasar a Sin fecha»: expenses and bookings stay with it. Returns the idea. */
export async function moveSubplanToIdeas(subplanId: number): Promise<number> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_subplan_a_idea", { p_subplan_id: subplanId });
  if (error) throw error;
  return data as number;
}
