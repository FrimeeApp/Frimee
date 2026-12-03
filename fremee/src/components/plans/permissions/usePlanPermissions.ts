"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchPlanPermissions } from "@/services/api/endpoints/permisos.endpoint";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { createRealtimeTopic } from "@/lib/realtime";
import { OPEN, type PlanPermissions } from "./permissionsModel";

/** The plan's permissions, live. If they can't be read, nothing is hidden: the database still checks. */
export function usePlanPermissions(planId: number) {
  const [permissions, setPermissions] = useState<PlanPermissions>(OPEN);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!planId) return;
    let cancelled = false;
    fetchPlanPermissions(planId)
      .then((next) => {
        if (cancelled) return;
        setPermissions(next);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus((s) => (s === "ready" ? s : "error"));
      });
    return () => { cancelled = true; };
  }, [planId, attempt]);

  useEffect(() => {
    if (!planId) return;
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(createRealtimeTopic("plan-permissions", planId))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "plan", filter: `id=eq.${planId}` }, reload)
      .subscribe();
    // Back to the tab: in case something changed while the connection slept.
    const onVisible = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [planId, reload]);

  return { permissions, setPermissions, status, reload };
}
