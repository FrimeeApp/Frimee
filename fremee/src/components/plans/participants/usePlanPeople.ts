"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchPlanMiembrosEndpoint } from "@/services/api/endpoints/gastos.endpoint";
import type { WhoGoesPerson } from "@/lib/who-goes";
import type { WhoGoesStatus } from "@/components/plans/participants/WhoGoes";

/** Los miembros de un plan como personas de «Quién va», con su estado de carga. */
export function usePlanPeople(planId: number) {
  const [people, setPeople] = useState<WhoGoesPerson[]>([]);
  const [status, setStatus] = useState<WhoGoesStatus>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchPlanMiembrosEndpoint(planId)
      .then((rows) => {
        if (cancelled) return;
        setPeople(rows.map((m) => ({ id: m.user_id, nombre: m.nombre?.trim() || m.username || "Alguien", foto: m.foto })));
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [planId, attempt]);

  const reload = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  return { people, status, reload };
}
