import { createBrowserSupabaseClient } from "@/services/supabase/client";

/**
 * «Proponer al grupo»: funciones fn_propuesta_* de la base de datos (migraciones 20261202000007/8).
 * La tarjeta del chat es un mensaje {type: "propuesta_grupo", proposal_id}; su estado sale de estas tablas.
 */

export type PropuestaTipo = "abierta" | "todos";
export type PropuestaObjeto = "actividad" | "fechas" | "nombre";
export type PropuestaEstado = "abierta" | "pendiente" | "aprobada" | "rechazada" | "empate" | "retirada";

export type PropuestaPayload = {
  titulo?: string;
  descripcion?: string;
  tipo?: string;
  inicio_at?: string;
  fin_at?: string;
  lugar?: string;
  lat?: number | null;
  lng?: number | null;
  nombre?: string;
  antes?: string | { inicio_at: string; fin_at: string };
  modo?: "mover" | "ajustar";
  /** Si al aplicarla falló (queda rechazada). */
  error?: string;
  /** El admin que la aceptó o no, cuando el plan lo pide. */
  aceptada_por?: string;
  vetada_por?: string;
};

export type PropuestaRow = {
  id: number;
  plan_id: number;
  created_by: string;
  tipo: PropuestaTipo;
  objeto: PropuestaObjeto;
  payload: PropuestaPayload;
  estado: PropuestaEstado;
  subplan_id: number | null;
  mensaje_id: number | null;
  votos_si: number | null;
  votos_no: number | null;
  votantes: number | null;
  miembros: number | null;
  created_at: string;
  closed_at: string | null;
  closed_by: string | null;
  ultimo_recordatorio_at: string | null;
  votos: Array<{ user_id: string; valor: "si" | "no"; at: string }>;
  mi_voto: "si" | "no" | null;
};

export async function fetchPropuestasEndpoint(planId: number): Promise<PropuestaRow[]> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_propuestas_lista", { p_plan_id: planId });
  if (error) throw error;
  return (data ?? []) as PropuestaRow[];
}

export type CrearPropuestaParams = {
  planId: number;
  chatId: string;
  tipo: PropuestaTipo;
  objeto: PropuestaObjeto;
  payload: Record<string, unknown>;
};

/** Crea la propuesta y su mensaje en el chat del plan. Devuelve el mensaje para pintarlo y avisar al chat. */
export async function crearPropuestaEndpoint(p: CrearPropuestaParams): Promise<{ proposal_id: number; mensaje_id: number; texto: string; subplan_id: number | null }> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_propuesta_crear", {
    p_plan_id: p.planId,
    p_chat_id: p.chatId,
    p_tipo: p.tipo,
    p_objeto: p.objeto,
    p_payload: p.payload,
  });
  if (error) throw error;
  return data as { proposal_id: number; mensaje_id: number; texto: string; subplan_id: number | null };
}

export async function votarPropuestaEndpoint(id: number, valor: "si" | "no"): Promise<{ estado: PropuestaEstado }> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_propuesta_votar", { p_id: id, p_valor: valor });
  if (error) throw error;
  return data as { estado: PropuestaEstado };
}

export async function cerrarPropuestaEndpoint(id: number): Promise<{ estado: PropuestaEstado }> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_propuesta_cerrar", { p_id: id });
  if (error) throw error;
  return data as { estado: PropuestaEstado };
}

export async function retirarPropuestaEndpoint(id: number): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_propuesta_retirar", { p_id: id });
  if (error) throw error;
}

/** Un admin acepta, o no, lo que el grupo ya ha aprobado. */
export async function decidirPropuestaEndpoint(id: number, aceptar: boolean): Promise<void> {
  const supabase = createBrowserSupabaseClient();
  const { error } = await supabase.rpc("fn_propuesta_decidir", { p_id: id, p_aceptar: aceptar });
  if (error) throw error;
}

/** Avisa a quien falta por votar. Devuelve a cuántas personas. Máximo una vez cada 12 horas. */
export async function recordarPropuestaEndpoint(id: number): Promise<number> {
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.rpc("fn_propuesta_recordar", { p_id: id });
  if (error) throw error;
  return Number(data ?? 0);
}

/** Quién va a las actividades abiertas (lectura directa: los miembros del plan pueden leer). */
export async function fetchParticipantesDeEndpoint(subplanIds: number[]): Promise<Array<{ subplan_id: number; user_id: string; estado: "PARTICIPA" | "RECHAZADO" }>> {
  if (!subplanIds.length) return [];
  const supabase = createBrowserSupabaseClient();
  const { data, error } = await supabase.from("subplan_usuarios").select("subplan_id, user_id, estado").in("subplan_id", subplanIds);
  if (error) throw error;
  return (data ?? []);
}
