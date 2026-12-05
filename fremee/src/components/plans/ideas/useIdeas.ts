"use client";

import { useCallback, useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/services/supabase/client";
import { createRealtimeTopic } from "@/lib/realtime";
import { fetchIdeas, setIdeaInterest, type IdeaRow } from "@/services/api/endpoints/ideas.endpoint";

export type IdeasStatus = "loading" | "ready" | "error";

type State = { planId: number; ideas: IdeaRow[]; status: IdeasStatus };

/** The plan's ideas, live. Once read, a failed refresh keeps what there was. */
export function useIdeas(planId: number, onError: (message: string) => void) {
  const [state, setState] = useState<State>({ planId, ideas: [], status: "loading" });

  const reload = useCallback(() => {
    if (!planId) return;
    fetchIdeas(planId)
      .then((ideas) => setState({ planId, ideas, status: "ready" }))
      .catch((error: unknown) => {
        console.error("[useIdeas]", error);
        setState((prev) => (prev.planId === planId && prev.status === "ready" ? prev : { planId, ideas: [], status: "error" }));
      });
  }, [planId]);

  useEffect(() => {
    if (!planId) return;
    reload();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(reload, 300);
    };
    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(createRealtimeTopic("idea-changes", planId))
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_idea", filter: `plan_id=eq.${planId}` }, later)
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_idea_interes", filter: `plan_id=eq.${planId}` }, later)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [planId, reload]);

  const toggleInterest = useCallback((idea: IdeaRow, meId: string) => {
    const on = !idea.interesados.includes(meId);
    setState((prev) => ({
      ...prev,
      ideas: prev.ideas.map((i) => i.id === idea.id
        ? { ...i, interesados: on ? [...i.interesados, meId] : i.interesados.filter((x) => x !== meId) }
        : i),
    }));
    setIdeaInterest(idea.id, on).catch(() => {
      onError("No se pudo guardar. Comprueba la conexión y vuelve a intentarlo.");
      reload();
    });
  }, [onError, reload]);

  const retry = useCallback(() => {
    setState({ planId, ideas: [], status: "loading" });
    reload();
  }, [planId, reload]);

  const mine = state.planId === planId;
  return { ideas: mine ? state.ideas : [], status: mine ? state.status : "loading", reload, retry, toggleInterest };
}
