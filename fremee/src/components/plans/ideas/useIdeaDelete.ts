"use client";

import { useState } from "react";
import { deleteIdea, type IdeaRow } from "@/services/api/endpoints/ideas.endpoint";
import { useToast } from "@/components/ui/Toaster";

/** As long as the «Deshacer» toast stays. */
const UNDO_MS = 6000;

/** Deleting an idea can be undone: it disappears at once and is deleted when the toast leaves. */
export function useIdeaDelete(onDone: () => void) {
  const { toast, toastError } = useToast();
  const [hidden, setHidden] = useState<ReadonlySet<number>>(() => new Set());

  const show = (id: number) => setHidden((prev) => {
    const next = new Set(prev);
    next.delete(id);
    return next;
  });

  const remove = (idea: IdeaRow) => {
    setHidden((prev) => new Set(prev).add(idea.id));
    const timer = setTimeout(() => {
      // Its expenses, if it had any, stay in the plan.
      deleteIdea(idea.id)
        .catch((error: { code?: string; message?: string }) => {
          show(idea.id);
          // 42501: the database says why.
          toastError(error?.code === "42501" && error.message ? error.message : "No se pudo borrar la idea. Comprueba la conexión y vuelve a intentarlo.");
        })
        .finally(onDone);
    }, UNDO_MS);
    toast("Idea borrada", "success", { label: "Deshacer", onClick: () => { clearTimeout(timer); show(idea.id); } });
  };

  return { hidden, remove };
}
