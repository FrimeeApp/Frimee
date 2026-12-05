import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { saveCountryOfPlan } from "./pasaporte.endpoint";

export type FeedExploreRow = {
  plan_id: number;
  created_at: string;
  titulo: string;
  descripcion: string;
  visibilidad: string;
  inicio_at: string;
  fin_at: string;
  ubicacion_nombre: string;
  foto_portada: string | null;
  creador_id: string;
  creador_nombre: string;
  creador_username: string | null;
  creador_profile_image: string | null;
};

export type PlanByIdRow = {
  id: number;
  created_at: string;
  titulo: string;
  descripcion: string;
  visibilidad: string;
  inicio_at: string;
  fin_at: string;
  all_day: boolean;
  ubicacion_nombre: string;
  foto_portada: string | null;
  owner_user_id: string;
  creado_por_user_id: string;
  creador_nombre: string | null;
  creador_username: string | null;
  creador_profile_image: string | null;
  join_code: string | null;
};

export async function fetchExplorePlansRpc(params: {
  limit: number;
  cursorCreatedAt: string | null;
  cursorPlanId: number | null;
}) {
  const supabase = createBrowserSupabaseClient();

  const { data, error } = await supabase.rpc("feed_explore", {
    p_limit: params.limit,
    p_cursor_created_at: params.cursorCreatedAt,
    p_cursor_plan_id: params.cursorPlanId,
  });

  if (error) throw error;
  return (data ?? []) as FeedExploreRow[];
}

export type CreatePlanParams = {
  titulo: string;
  descripcion: string;
  inicioAt: string;
  finAt: string;
  ubicacionNombre: string;
  ubicacionDireccion?: string | null;
  fotoPortada?: string | null;
  allDay?: boolean;
  visibilidad?: "PÚBLICO" | "SOLO_GRUPO" | "SOLO_AMIGOS" | "SOLO_FOLLOW";
  ownerUserId: string;
  creadoPorUserId: string;
};

export async function createPlanEndpoint(params: CreatePlanParams): Promise<{ id: number }> {
  const supabase = createBrowserSupabaseClient();

  const { data, error } = await supabase.rpc("fn_plan_create", {
    p_titulo: params.titulo,
    p_descripcion: params.descripcion,
    p_inicio_at: params.inicioAt,
    p_fin_at: params.finAt,
    p_ubicacion_nombre: params.ubicacionNombre,
    p_owner_user_id: params.ownerUserId,
    p_creado_por_user_id: params.creadoPorUserId,
    p_all_day: params.allDay ?? false,
    p_visibilidad: params.visibilidad ?? "SOLO_GRUPO",
    p_ubicacion_direccion: params.ubicacionDireccion ?? null,
    p_foto_portada: params.fotoPortada ?? null,
  });

  if (error) throw error;

  const row = (Array.isArray(data) ? data[0] : data) as { id?: number | string } | null;
  if (!row?.id) {
    throw new Error("fn_plan_create no devolvio un id de plan.");
  }

  saveCountryOfPlan(Number(row.id), params.ubicacionNombre);
  return { id: Number(row.id) };
}

export async function fetchPlansByIds(params: { planIds: number[] }): Promise<PlanByIdRow[]> {
  const supabase = createBrowserSupabaseClient();

  if (params.planIds.length === 0) return [];

  const { data, error } = await supabase.rpc("fn_plans_get_by_ids", {
    p_plan_ids: params.planIds,
  });

  if (error) throw error;
  return (data ?? []) as PlanByIdRow[];
}

export async function fetchPlanMemberIds(planId: number): Promise<string[]> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_get_plan_member_ids", { p_plan_id: planId });
  if (error) throw error;
  return (data ?? []).map((r: { user_id: string }) => r.user_id);
}

export async function fetchPlanUserRol(planId: number, userId: string): Promise<"ADMIN" | "PARTICIPANTE" | null> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_get_plan_user_rol", { p_plan_id: planId, p_user_id: userId });
  if (error) return null;
  return (data as "ADMIN" | "PARTICIPANTE" | null) ?? null;
}

/** not_found · too_many_attempts (10 wrong codes in an hour) · not_allowed (removed from the plan). */
export type JoinCodeError = "not_found" | "too_many_attempts" | "not_allowed";

/** approval: this plan lets you in only once an admin says yes · requested: you have already asked. */
export type JoinPreview = { plan: PlanByIdRow; planId: number; alreadyMember: boolean; approval: boolean; requested: boolean };

export async function fetchPlanByJoinCode(joinCode: string): Promise<JoinPreview | { error: JoinCodeError }> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_join_plan_by_code", { p_join_code: joinCode, p_preview_only: true });
  if (error) throw error;
  const result = (typeof data === "string" ? JSON.parse(data) : data) as { plan_id?: number; plan?: PlanByIdRow; already_member?: boolean; approval?: boolean; requested?: boolean; error?: JoinCodeError };
  if (result.error || !result.plan || !result.plan_id) return { error: result.error ?? "not_found" };
  return { plan: result.plan, planId: result.plan_id, alreadyMember: result.already_member ?? false, approval: result.approval ?? false, requested: result.requested ?? false };
}

/** pending: the plan asks for approval, so the request went to its admins. */
export async function joinPlanByCode(joinCode: string): Promise<{ plan_id: number } | { pending: true } | { error: string }> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_join_plan_by_code", { p_join_code: joinCode, p_preview_only: false });
  if (error) throw error;
  const result = (typeof data === "string" ? JSON.parse(data) : data) as { plan_id?: number; approval?: boolean; error?: string };
  if (result.error) return { error: result.error };
  if (result.approval) return { pending: true };
  return { plan_id: result.plan_id! };
}

export async function demoteAdminEndpoint(planId: number, targetUserId: string): Promise<string> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_plan_demote_admin", { p_plan_id: planId, p_target_user_id: targetUserId });
  if (error) throw error;
  return data as string;
}

export async function promoteToAdminEndpoint(planId: number, targetUserId: string): Promise<string> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_plan_promote_admin", { p_plan_id: planId, p_target_user_id: targetUserId });
  if (error) throw error;
  return data as string;
}

/** Only its creator, and only when nobody else is in it (fn_plan_eliminar). */
export async function eliminarPlanEndpoint(planId: number): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_plan_eliminar", { p_plan_id: planId });
  if (error) throw error;
}

/** Leave or kick out with the notice the database wrote in the plan chat («Ana salió del plan»). */
export type PlanSalida = { resultado: string; aviso: { mensaje_id: number; texto: string } | null };

export async function salirPlanEndpoint(planId: number): Promise<PlanSalida> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_plan_salir", { p_plan_id: planId });
  if (error) throw error;
  return data as PlanSalida;
}

export async function expulsarPlanEndpoint(planId: number, targetUserId: string): Promise<PlanSalida> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_plan_expulsar", { p_plan_id: planId, p_target_user_id: targetUserId });
  if (error) throw error;
  return data as PlanSalida;
}

export type UpdatePlanParams = {
  planId: number;
  titulo: string;
  descripcion: string;
  inicioAt: string;
  finAt: string;
  ubicacionNombre: string;
  fotoPortada?: string | null;
  allDay?: boolean;
  visibilidad?: "PÚBLICO" | "SOLO_GRUPO" | "SOLO_AMIGOS" | "SOLO_FOLLOW";
};

export async function updatePlanEndpoint(params: UpdatePlanParams): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_plan_update", {
    p_plan_id: params.planId,
    p_titulo: params.titulo,
    p_descripcion: params.descripcion,
    p_inicio_at: params.inicioAt,
    p_fin_at: params.finAt,
    p_ubicacion_nombre: params.ubicacionNombre,
    p_all_day: params.allDay ?? false,
    p_visibilidad: params.visibilidad ?? "SOLO_GRUPO",
    p_foto_portada: params.fotoPortada ?? null,
  });
  if (error) throw error;
  saveCountryOfPlan(params.planId, params.ubicacionNombre);
}

export async function fetchUserRelatedPlans(params: { userId: string; limit?: number }): Promise<PlanByIdRow[]> {
  const supabase = createBrowserSupabaseClient();

  const { data, error } = await supabase.rpc("fn_plans_get_for_user", {
    p_user_id: params.userId,
    p_limit: params.limit ?? 300,
  });

  if (error) throw error;
  return (data ?? []) as PlanByIdRow[];
}

/** Una actividad que dejaría de caber con las fechas nuevas. */
export type LeftoverActivity = { id: number; titulo: string; inicio_at: string };

export async function fetchPlanDatesEffect(planId: number, inicioAt: string, finAt: string): Promise<LeftoverActivity[]> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_plan_fechas_efecto", { p_plan_id: planId, p_ini: inicioAt, p_fin: finAt });
  if (error) throw error;
  return (data ?? []) as LeftoverActivity[];
}

/** Cambia las fechas moviendo las actividades: el Día 1 sigue siendo el Día 1. */
export async function changePlanDates(planId: number, inicioAt: string, finAt: string, leftovers: "sin_fecha" | "eliminar" | null): Promise<void> {
  const { error } = await createBrowserSupabaseClient().rpc("fn_plan_fechas_cambiar", { p_plan_id: planId, p_ini: inicioAt, p_fin: finAt, p_sobran: leftovers });
  if (error) throw error;
}
