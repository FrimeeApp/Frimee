"use client";

import { useState } from "react";
import { Compass, Loader2, Users, Vote } from "lucide-react";
import { canProposeToGroup, type GroupProposalTipo } from "@/lib/group-proposal";
import { PG_TEXT_MUTED, PG_TEXT_OK } from "./GroupProposal";

export type FrimeeGroupSuggestionProps = {
  /** Lo que dice @frimee, encima del bloque. */
  reply: string;
  /** «Cena en Asador La Fuenfría». */
  titulo: string;
  /** «Sáb 29 nov · 21:30 · Cercedilla · unos 30 € por persona». */
  detalle?: string;
  memberCount: number;
  /** Abre la hoja «Proponer al grupo» con el tipo elegido y los datos rellenos (Sugerido). */
  onPropose: (tipo: GroupProposalTipo) => void;
  /** «Añadir directo» (solo admins) — y la única salida en un chat de 2. */
  onAddDirect?: () => Promise<void> | void;
  onDismiss: () => Promise<void> | void;
  /** Ya resuelta: una línea en lugar de los botones («Lucía la propuso al grupo · para todos»). */
  resolved?: string | null;
};

/**
 * Sugerencia de @frimee con «¿Lo proponemos al grupo?» (tablero pg-m-frimee). @frimee nunca parece una
 * persona y nada cambia hasta que alguien elige. En un chat de 2 no se ofrece proponer: solo «Añadir al plan».
 */
export function FrimeeGroupSuggestion({ reply, titulo, detalle, memberCount, onPropose, onAddDirect, onDismiss, resolved }: FrimeeGroupSuggestionProps) {
  const [busy, setBusy] = useState<"add" | "dismiss" | null>(null);
  const group = canProposeToGroup(memberCount);

  const run = async (which: "add" | "dismiss", fn: () => Promise<void> | void) => {
    if (busy) return;
    setBusy(which);
    try { await fn(); } finally { setBusy(null); }
  };

  const typeBtn = (tipo: GroupProposalTipo, Icon: typeof Users, title: string, text: string) => (
    <button
      type="button" onClick={() => onPropose(tipo)} disabled={busy !== null}
      className="flex min-h-[72px] flex-col items-start justify-center gap-[4px] rounded-[8px] border border-[var(--border-strong,var(--border))] px-[12px] py-[10px] text-left outline-none transition-colors hover:border-[var(--chat-me-border)] hover:bg-[var(--chat-me)] focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:opacity-50"
    >
      <span className="flex items-center gap-[8px] text-[15px] font-[var(--fw-semibold)] text-app"><Icon aria-hidden className="size-[16px]" />{title}</span>
      <span className="text-[12px] leading-[1.35] text-muted">{text}</span>
    </button>
  );

  return (
    <div>
      {reply && <p className="whitespace-pre-line break-words text-[15px] leading-[1.45] text-app">{reply}</p>}
      <div className={`${reply ? "mt-[10px]" : ""} rounded-[8px] border border-dashed border-[var(--chat-me-border)] bg-[var(--surface-2)] p-[12px]`}>
        <span className="inline-flex h-[24px] items-center gap-[5px] rounded-full border border-dashed border-[var(--chat-me-border)] px-[8px] text-[12px] font-[var(--fw-semibold)] text-muted">
          <Compass aria-hidden className="size-[12px]" />Sugerido
        </span>
        <p className="mt-[8px] break-words text-[16px] font-[var(--fw-semibold)] text-app">{titulo}</p>
        {detalle && <p className="mt-[4px] text-[13px] leading-[1.5] text-muted">{detalle}</p>}

        {resolved ? (
          <p className="mt-[10px] flex items-center gap-[8px] text-[12px] text-muted">
            <span aria-hidden className="size-[7px] rotate-45 bg-[var(--primary)]" />{resolved}
          </p>
        ) : group ? (
          <>
            <p className="mt-[12px] text-[15px] font-[var(--fw-semibold)] text-app">¿Lo proponemos al grupo?</p>
            <div role="group" aria-label="Tipo de propuesta" className="mt-[10px] grid grid-cols-2 gap-[8px]">
              {typeBtn("abierta", Users, "Abierta", "Se apunta quien quiera")}
              {typeBtn("todos", Vote, "Para todos", "Lo decide el grupo")}
            </div>
            <div className="mt-[2px] flex items-center justify-between">
              <button type="button" disabled={busy !== null} onClick={() => void run("dismiss", onDismiss)} className={PG_TEXT_MUTED}>
                {busy === "dismiss" ? "Un momento…" : "Ahora no"}
              </button>
              {onAddDirect && (
                <button type="button" disabled={busy !== null} onClick={() => void run("add", onAddDirect)} className={PG_TEXT_OK}>
                  {busy === "add" && <Loader2 aria-hidden className="size-[14px] animate-spin motion-reduce:animate-none" />}Añadir directo
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="mt-[10px] flex flex-wrap gap-[8px]">
            {onAddDirect && (
              <button
                type="button" disabled={busy !== null} onClick={() => void run("add", onAddDirect)}
                className="min-h-[44px] rounded-[8px] bg-[var(--primary)] px-[16px] text-[14px] font-[var(--fw-semibold)] text-[var(--bg)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy === "add" ? "Un momento…" : "Añadir al plan"}
              </button>
            )}
            <button type="button" disabled={busy !== null} onClick={() => void run("dismiss", onDismiss)} className={PG_TEXT_MUTED}>Ahora no</button>
          </div>
        )}
      </div>
    </div>
  );
}
