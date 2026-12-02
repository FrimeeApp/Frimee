import { createBrowserSupabaseClient } from "@/services/supabase/client";

/**
 * Participantes por actividad: apuntarse, salir y solapes.
 * Funciones de la base de datos: fn_subplan_participantes_set y fn_subplan_solapes (migraciones 20261202000002/3/4).
 */

/** Lo que pasó en cada gasto de la actividad al cambiar la lista. */
export type GastoEfecto = {
  gasto_id: number;
  titulo: string;
  /** recalculado: a partes iguales, se ha repartido de nuevo · revisar: reparto manual o sin nadie, que lo mire quien pagó. */
  resultado: "recalculado" | "revisar";
  pagado_por: string;
  total: number;
  moneda: string;
  metodo: string;
  importe_antes?: number;
  importe_despues?: number;
  motivo?: "nadie";
};

export type SetParticipanteResult = {
  subplan_id: number;
  user_id: string;
  por: string;
  /** apuntado: entró · salio: dejó de ir · sin_cambio: ya estaba así. */
  accion: "apuntado" | "salio" | "sin_cambio";
  por_otra_persona: boolean;
  gastos: GastoEfecto[];
};

/** Apuntar (va = true) o sacar (va = false) a una persona de una actividad. Uno mismo, siempre; a otra persona, solo un admin del plan. */
export async function setParticipanteEndpoint(subplanId: number, userId: string, va: boolean): Promise<SetParticipanteResult> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_subplan_participantes_set", {
    p_subplan_id: subplanId,
    p_user_id: userId,
    p_va: va,
  });
  if (error) throw error;
  const result = data as SetParticipanteResult;
  return { ...result, gastos: result.gastos ?? [] };
}

export type SolapeRow = {
  user_id: string;
  nombre: string;
  subplan_id: number;
  titulo: string;
  inicio_at: string;
  fin_at: string;
};

export type SolapesParams = {
  planId: number;
  inicioAt: string;
  finAt: string;
  /** Sin lista se miran todos los miembros del plan. */
  userIds?: string[];
  /** La propia actividad, si se está editando. */
  excluirSubplanId?: number | null;
  allDay?: boolean;
};

/** Qué otras actividades les coinciden a esas personas a esa hora. Solo avisa: nunca bloquea. */
export async function fetchSolapesEndpoint(params: SolapesParams): Promise<SolapeRow[]> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_subplan_solapes", {
    p_plan_id: params.planId,
    p_inicio_at: params.inicioAt,
    p_fin_at: params.finAt,
    p_user_ids: params.userIds ?? null,
    p_excluir_subplan_id: params.excluirSubplanId ?? null,
    p_all_day: params.allDay ?? false,
  });
  if (error) throw error;
  return (data ?? []) as SolapeRow[];
}
