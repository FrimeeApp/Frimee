"use client";

import { useState, type ReactNode } from "react";
import { IDEA_DRAG_TYPE } from "@/components/plans/ideas/SinFecha";

type Props = {
  id: string;
  dayKey: string;
  label: string;
  className: string;
  onDropIdea?: (ideaId: number, dayKey: string) => void;
  children: ReactNode;
};

/** A day that accepts an idea dragged onto it. Dropping never saves by itself: it opens «Ponerle día». */
export function DayDropZone({ id, dayKey, label, className, onDropIdea, children }: Props) {
  const [over, setOver] = useState(false);
  const drop = onDropIdea
    ? {
        onDragOver: (e: React.DragEvent) => {
          if (!e.dataTransfer.types.includes(IDEA_DRAG_TYPE)) return;
          e.preventDefault();
          setOver(true);
        },
        onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); },
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          setOver(false);
          const ideaId = Number(e.dataTransfer.getData(IDEA_DRAG_TYPE));
          if (ideaId) onDropIdea(ideaId, dayKey);
        },
      }
    : {};
  return (
    <div id={id} {...drop} className={`${className} ${over ? "rounded-lg bg-primary-token/10 outline-dashed outline-2 -outline-offset-2 outline-[var(--primary)]" : ""}`}>
      {over && <p className="px-2 pt-1 text-caption text-primary-token">Soltar en {label.toLocaleLowerCase("es-ES")}</p>}
      {children}
    </div>
  );
}
