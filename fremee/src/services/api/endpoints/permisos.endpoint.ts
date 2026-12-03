import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { NOTHING_BLOCKED, OPEN, blockedPlans, type BlockedPlans, type PlanPermissions } from "@/components/plans/permissions/permissionsModel";

/** What the plan lets members do. The database enforces it; the app only hides buttons. */
export async function fetchPlanPermissions(planId: number): Promise<PlanPermissions> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_plan_permisos", { p_plan_id: planId });
  if (error) throw error;
  return { ...OPEN, ...(data as Partial<PlanPermissions> | null) };
}

/** Admins only. Sends just what changes, so two admins don't undo each other. */
export async function savePlanPermissions(planId: number, patch: Partial<PlanPermissions>): Promise<PlanPermissions> {
  const { data, error } = await createBrowserSupabaseClient().rpc("fn_plan_permisos_guardar", { p_plan_id: planId, p_permisos: patch });
  if (error) throw error;
  return { ...OPEN, ...(data as Partial<PlanPermissions> | null) };
}

export async function fetchPlanAdminIds(planId: number): Promise<string[]> {
  const { data, error } = await createBrowserSupabaseClient()
    .from("plan_usuarios")
    .select("user_id")
    .eq("plan_id", planId)
    .eq("rol", "ADMIN");
  if (error) throw error;
  return (data ?? []).map((row) => row.user_id as string);
}

/** Across all my plans, in one read. If it fails, nothing is hidden: the database still checks. */
export async function fetchBlockedPlans(userId: string): Promise<BlockedPlans> {
  const { data, error } = await createBrowserSupabaseClient()
    .from("plan_usuarios")
    .select("plan_id, rol, plan(permisos)")
    .eq("user_id", userId);
  if (error) {
    console.error("[permisos] No se pudieron leer los permisos de tus planes:", error.message);
    return NOTHING_BLOCKED;
  }
  const rows = (data ?? []) as unknown as { plan_id: number; rol: string; plan: { permisos: Partial<PlanPermissions> | null } | null }[];
  return blockedPlans(rows.map((r) => ({ planId: r.plan_id, isAdmin: r.rol === "ADMIN", permissions: r.plan?.permisos ?? null })));
}
