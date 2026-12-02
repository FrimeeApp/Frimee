"use client";

import { useId, useState } from "react";
import { Bell, Check } from "lucide-react";
import { Sheet } from "./Sheet";
import { VoteBar } from "./GroupProposal";
import { tally, type GroupProposalAnswer, type GroupProposalTipo } from "@/lib/group-proposal";
import { orderPeople } from "@/lib/who-goes";

type Member = { id: string; nombre: string; foto?: string | null };

export type AnswersSheetProps = {
  tipo: GroupProposalTipo;
  /** «Calzada Romana». */
  titulo: string;
  proposerId: string;
  proposerName: string;
  members: Member[];
  answers: GroupProposalAnswer[];
  meId: string;
  /** Cuándo respondió cada uno, ya formateado («12:58»). */
  timeOf?: (userId: string) => string | undefined;
  /** Solo quien propuso y si queda alguien. Backend nuevo: push a quien falta (máx. 1 cada 12 h). */
  onRemind?: () => void;
  /** Ya se recordó hace poco: el botón queda como «Recordado». */
  reminded?: boolean;
  onClose: () => void;
};

type Tab = "si" | "no" | "pendiente";

/**
 * «Quién ha votado» (para todos) y «Quién va» (abierta) — tableros pg-m-quien y pg-d-chat.
 * Pestañas Sí / No / Sin votar, o Van / No van / Sin responder.
 */
export function AnswersSheet({ tipo, titulo, proposerId, proposerName, members, answers, meId, timeOf, onRemind, reminded, onClose }: AnswersSheetProps) {
  const t = tally(answers, members.length);
  const byUser = new Map(answers.map((a) => [a.userId, a]));
  const groups: Record<Tab, Member[]> = {
    si: orderPeople(members.filter((m) => byUser.get(m.id)?.valor === "si"), meId),
    no: orderPeople(members.filter((m) => byUser.get(m.id)?.valor === "no"), meId),
    pendiente: orderPeople(members.filter((m) => !byUser.has(m.id)), meId),
  };
  const labels: Record<Tab, string> = tipo === "todos"
    ? { si: "Sí", no: "No", pendiente: "Sin votar" }
    : { si: "Van", no: "No van", pendiente: "Sin responder" };
  const [tab, setTab] = useState<Tab>(groups.si.length ? "si" : "pendiente");
  const uid = useId();
  const list = groups[tab];
  const isProposer = proposerId === meId;
  const firstProposer = proposerName.split(" ")[0] || "quien la propuso";

  const empty: Record<Tab, string> = tipo === "todos"
    ? { si: "Nadie ha votado sí todavía.", no: "Nadie ha votado no.", pendiente: "Habéis votado todos." }
    : { si: "Por ahora no va nadie.", no: "Nadie ha dicho que no va.", pendiente: "Habéis respondido todos." };

  return (
    <Sheet
      title={tipo === "todos" ? "Quién ha votado" : "Quién va"}
      onClose={onClose}
      maxWidth={420}
      footer={isProposer && onRemind && groups.pendiente.length > 0 ? (
        <button
          type="button" disabled={reminded} onClick={onRemind}
          className="flex min-h-[44px] w-full items-center justify-center gap-[8px] rounded-[8px] border border-[var(--border-strong,var(--border))] text-[15px] font-[var(--fw-semibold)] text-app hover:bg-[var(--surface-2)] disabled:text-muted"
        >
          {reminded ? <><Check aria-hidden className="size-[16px]" />Recordado</> : <><Bell aria-hidden className="size-[16px]" />Recordar a quien falta</>}
        </button>
      ) : undefined}
    >
      <p className="truncate text-[13px] text-muted">
        {titulo} · {tipo === "todos" ? "para todos" : "actividad abierta"} · propuesta de {isProposer ? "ti" : firstProposer}
      </p>
      {tipo === "todos" && <VoteBar si={t.si} no={t.no} total={t.total} />}

      <div role="tablist" aria-label="Respuestas" className="mt-[8px] flex gap-[20px] border-b border-app">
        {(["si", "no", "pendiente"] as Tab[]).map((k) => (
          <button
            key={k} type="button" role="tab" aria-selected={tab === k} aria-controls={`${uid}-panel`} id={`${uid}-tab-${k}`}
            onClick={() => setTab(k)}
            className={`-mb-px inline-flex min-h-[44px] items-center gap-[6px] border-b-2 text-[14px] font-[var(--fw-semibold)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${tab === k ? "border-[var(--text-primary)] text-app" : "border-transparent text-muted"}`}
          >
            {labels[k]} <span className="tabular-nums">{groups[k].length}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`}>
        {list.length === 0 ? (
          <p className="py-[16px] text-[14px] text-muted">{empty[tab]}</p>
        ) : (
          <ul>
            {list.map((m) => (
              <li key={m.id} className="flex min-h-[52px] items-center gap-[12px] border-b border-app">
                <span aria-hidden className="flex size-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full border border-app bg-[var(--surface-2)] text-[13px] font-[var(--fw-semibold)] text-app">
                  {m.foto
                    // eslint-disable-next-line @next/next/no-img-element -- avatar de storage, cualquier tamaño
                    ? <img src={m.foto} alt="" className="size-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
                    : (m.nombre.trim()[0] ?? "?").toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-[var(--fw-medium,500)] text-app">{m.id === meId ? "Tú" : m.nombre}</span>
                  {m.id === proposerId && <span className="block text-[12px] text-muted">La propuso</span>}
                </span>
                {tab !== "pendiente" && timeOf?.(m.id) && <span className="text-[12px] tabular-nums text-muted">{timeOf(m.id)}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-[12px] text-[13px] leading-[1.45] text-muted">
        {tipo === "todos"
          ? `Gana la mayoría de quienes votan. Se cierra cuando votéis todos o cuando ${isProposer ? "tú la cierres" : `${firstProposer} la cierre`}.`
          : "Es la misma lista que «Quién va» en el plan: apuntarse aquí te apunta en el itinerario."}
      </p>
    </Sheet>
  );
}
