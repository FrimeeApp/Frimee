"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CalendarDays, Check, Info, Loader2, MoreHorizontal, Plus, RotateCw, Type, Undo2, Users, Vote, WifiOff, X, Hourglass } from "lucide-react";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { byLine, closePreview, finalLine, goingText, missingLabel, tally, typeLabel, type GroupProposalAnswer, type GroupProposalMoment, rejectedHead } from "@/lib/group-proposal";
import { firstName } from "@/lib/who-goes";

/** Botones de texto (po-sistema): sin relleno ni borde, 44 px de toque, foco con anillo. */
export const PG_TEXT_BTN =
  "inline-flex min-h-[44px] items-center gap-[6px] rounded-[6px] px-[6px] text-[14px] font-[var(--fw-semibold)] underline-offset-[3px] outline-none hover:underline active:opacity-70 focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:opacity-50 disabled:no-underline";
export const PG_TEXT_OK = `${PG_TEXT_BTN} text-[var(--chat-accent-text)]`;
export const PG_TEXT_MUTED = `${PG_TEXT_BTN} text-muted`;
/** Botón de respuesta (pg-sistema · «Botón de respuesta»): pulsado = borde primary 2 px + fondo chat-me + check. */
const TOGGLE =
  "flex min-h-[46px] flex-1 items-center justify-center gap-[8px] rounded-[8px] border border-[var(--border-strong,var(--border))] text-[15px] font-[var(--fw-semibold)] text-app transition-colors hover:border-[var(--chat-me-border)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface)] aria-pressed:border-2 aria-pressed:border-[var(--primary)] aria-pressed:bg-[var(--chat-me)] disabled:cursor-not-allowed disabled:border-app disabled:text-muted";

export type GroupProposalProps = {
  proposal: GroupProposalMoment;
  /** «12:50». */
  time: string;
  members: Array<{ id: string; nombre: string; foto?: string | null }>;
  /** Votos (para todos) o «Me apunto / No voy» (abierta). */
  answers: GroupProposalAnswer[];
  meId: string;
  /** Mensaje aún sin id del servidor: «Enviando propuesta…». */
  sending?: boolean;
  /** Se está guardando tu respuesta o el cierre. */
  busy?: boolean;
  /** Error de la última acción; con él sale «Reintentar». */
  error?: string | null;
  offline?: boolean;
  onAnswer: (valor: "si" | "no") => void;
  /** «Quién ha votado» / «Quién va». */
  onShowAnswers: () => void;
  /** Solo quien propuso. */
  onCloseVoting?: () => void;
  onWithdraw?: () => void;
  /** Solo admins, con la propuesta aprobada por el grupo y pendiente de aceptar. */
  onDecide?: (aceptar: boolean) => void;
  /** «Ver en el itinerario» (aprobada o abierta). */
  onOpenInPlan?: () => void;
};

/**
 * Tarjeta de «Proponer al grupo» en el chat (tableros pg-m-tarjetas, -respondido, -finales, -cantidad,
 * -fechas). La marca de la espina la pinta la fila con proposalSpine(), como las encuestas.
 */
export function GroupProposal(props: GroupProposalProps) {
  const { proposal: p } = props;
  if (p.estado === "retirada") return <WithdrawnLine p={p} meId={props.meId} time={props.time} />;
  if (p.estado === "pendiente") return <PendingProposal {...props} />;
  if (p.estado !== "abierta") return <SealedProposal {...props} />;
  return p.tipo === "abierta" ? <OpenActivity {...props} /> : <OpenVote {...props} />;
}

// ── piezas comunes ────────────────────────────────────────────────────────────

function Header({ p, meId, time }: { p: GroupProposalMoment; meId: string; time: string }) {
  return (
    <div className="flex min-h-[20px] items-baseline gap-[8px] pt-[4px]">
      <span className="text-[13px] font-[var(--fw-semibold)] text-app">{byLine(p.tipo, p.propuesta_por, p.propuesta_por_nombre, meId)}</span>
      <span className="text-[12px] tabular-nums text-muted">{time}</span>
    </div>
  );
}

function TypeLabel({ p }: { p: GroupProposalMoment }) {
  const Icon = p.tipo === "abierta" ? Users : p.objeto === "fechas" ? CalendarDays : p.objeto === "nombre" ? Type : Vote;
  return (
    <p className="flex items-center gap-[6px] text-[12px] font-[var(--fw-semibold)] tracking-[.02em] text-muted">
      <Icon className="size-[14px]" aria-hidden />{typeLabel(p.tipo, p.objeto)}
    </p>
  );
}

function Title({ children, muted = false }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <p className={`mt-[4px] break-words [font-family:var(--font-display-face)] text-[26px] leading-[30px] ${muted ? "text-muted" : "text-app"}`}>{children}</p>
  );
}

/** «Ahora → Propuesto» de un cambio de fechas o de nombre. */
function BeforeAfter({ antes, despues }: { antes?: string | null; despues?: string | null }) {
  return (
    <dl className="mt-[10px] grid grid-cols-[84px_1fr] overflow-hidden rounded-[8px] border border-app text-[15px]">
      <dt className="flex min-h-[44px] items-center bg-[var(--surface-2)] px-[12px] text-[12px] font-[var(--fw-semibold)] text-muted">Ahora</dt>
      <dd className="m-0 flex min-h-[44px] items-center px-[12px] text-muted">{antes}</dd>
      <dt className="flex min-h-[44px] items-center border-t border-app bg-[var(--surface-2)] px-[12px] text-[12px] font-[var(--fw-semibold)] text-[var(--chat-accent-text)]">Propuesto</dt>
      <dd className="m-0 flex min-h-[44px] items-center border-t border-app px-[12px] font-[var(--fw-semibold)] text-app">{despues}</dd>
    </dl>
  );
}

/** Barra Sí / No / sin votar (ancho proporcional a los miembros) + leyenda en texto. */
export function VoteBar({ si, no, total, closed = false }: { si: number; no: number; total: number; closed?: boolean }) {
  const faltan = Math.max(0, total - si - no);
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return (
    <>
      <div role="img" aria-label={`Sí ${si}, No ${no}${closed ? "" : `, ${missingLabel(faltan)}`}`} className="mt-[12px] flex h-[8px] gap-[2px] overflow-hidden rounded-[4px] bg-[var(--surface-2)]">
        <i className="block h-full bg-[var(--primary)] transition-[width] duration-150 motion-reduce:transition-none" style={{ width: pct(si) }} />
        <i className="block h-full bg-[var(--text-secondary)] transition-[width] duration-150 motion-reduce:transition-none" style={{ width: pct(no) }} />
      </div>
      <p className="mt-[6px] flex flex-wrap items-center gap-x-[12px] text-[13px] tabular-nums text-muted">
        <span className="inline-flex items-center gap-[5px]"><i aria-hidden className="block size-[10px] rounded-[2px] bg-[var(--primary)]" /><b className="font-[var(--fw-semibold)] text-app">Sí {si}</b></span>
        <span className="inline-flex items-center gap-[5px]"><i aria-hidden className="block size-[10px] rounded-[2px] bg-[var(--text-secondary)]" />No {no}</span>
        {!closed && <span>{missingLabel(faltan)}</span>}
      </p>
    </>
  );
}

function ErrorRetry({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="mt-[10px]">
      <div role="alert" className="flex items-start gap-[10px] rounded-[8px] border border-[var(--chat-missed)] bg-[var(--chat-missed-bg)] px-[12px] py-[10px] text-[13px] leading-[1.4] text-app">
        <AlertCircle aria-hidden className="mt-[1px] size-[16px] shrink-0 text-[var(--chat-missed)]" />
        <span>{error}</span>
      </div>
      {onRetry && (
        <div className="flex justify-end">
          <button type="button" onClick={onRetry} className={PG_TEXT_OK}><RotateCw aria-hidden className="size-[14px]" />Reintentar</button>
        </div>
      )}
    </div>
  );
}

function OfflineNote({ verb }: { verb: string }) {
  return (
    <p className="mt-[8px] flex items-center gap-[6px] text-[13px] text-muted">
      <WifiOff aria-hidden className="size-[14px] shrink-0" />Sin conexión: podrás {verb} cuando vuelvas a tener red
    </p>
  );
}

/** Recuerda qué botón se pulsó para enseñar «Votando…» en él y repetirlo con «Reintentar». */
function useLastAnswer(onAnswer: (v: "si" | "no") => void) {
  const [last, setLast] = useState<"si" | "no" | null>(null);
  return {
    last,
    answer: (v: "si" | "no") => { setLast(v); onAnswer(v); },
    retry: last ? () => onAnswer(last) : undefined,
  };
}

// ── para todos, abierta ───────────────────────────────────────────────────────

function OpenVote({ proposal: p, time, members, answers, meId, sending, busy, error, offline, onAnswer, onShowAnswers, onCloseVoting, onWithdraw }: GroupProposalProps) {
  const t = tally(answers, members.length);
  const mine = answers.find((a) => a.userId === meId)?.valor ?? null;
  const isProposer = p.propuesta_por === meId;
  const { last, answer, retry } = useLastAnswer(onAnswer);
  const [confirm, setConfirm] = useState<null | "close" | "withdraw">(null);
  const [menu, setMenu] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirm) confirmRef.current?.focus(); }, [confirm]);
  const locked = !!sending || !!busy || !!offline;

  const pressed = (v: "si" | "no") => (busy && last === v ? true : mine === v);
  const toggle = (v: "si" | "no", label: string) => (
    <button type="button" aria-pressed={pressed(v)} disabled={locked && !(busy && last === v)} onClick={() => answer(v)} className={TOGGLE}>
      {busy && last === v ? <Loader2 aria-hidden className="size-[16px] animate-spin motion-reduce:animate-none" /> : pressed(v) && <Check aria-hidden className="size-[16px]" strokeWidth={2.5} />}
      {busy && last === v ? "Votando…" : label}
    </button>
  );

  let footer: React.ReactNode;
  if (confirm === "close") {
    footer = (
      <div role="group" aria-label="Confirmar cierre" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setConfirm(null); } }} className="mt-[10px] flex min-h-[44px] flex-wrap items-center justify-between gap-[8px] border-t border-app">
        <span className="py-[6px] text-[13px] leading-[1.4]"><b className="font-[var(--fw-semibold)] text-app">¿Cerrar ya?</b> <span className="text-muted">{closePreview(t)}</span></span>
        <span className="flex gap-[8px]">
          <button type="button" onClick={() => setConfirm(null)} className={PG_TEXT_MUTED}>Cancelar</button>
          <button ref={confirmRef} type="button" disabled={busy} onClick={() => { setConfirm(null); onCloseVoting?.(); }} className={PG_TEXT_OK}><Check aria-hidden className="size-[14px]" />Cerrar</button>
        </span>
      </div>
    );
  } else if (confirm === "withdraw") {
    footer = (
      <div role="alertdialog" aria-label="Retirar propuesta" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setConfirm(null); } }} className="mt-[10px] border-t border-app pt-[10px]">
        <p className="text-[15px] font-[var(--fw-semibold)] text-app">¿Retirar «{p.titulo}»?</p>
        <p className="mt-[4px] text-[13px] leading-[1.45] text-muted">
          {t.si + t.no > 0 ? `Se borran los ${t.si + t.no} ${t.si + t.no === 1 ? "voto" : "votos"} y queda una marca en el chat.` : "Queda una marca en el chat."} No se puede deshacer.
        </p>
        <div className="flex justify-end gap-[12px]">
          <button type="button" onClick={() => setConfirm(null)} className={PG_TEXT_MUTED}>Cancelar</button>
          <button ref={confirmRef} type="button" disabled={busy} onClick={() => { setConfirm(null); onWithdraw?.(); }} className={PG_TEXT_OK}>Retirar</button>
        </div>
      </div>
    );
  } else {
    footer = (
      <div className="mt-[10px] flex min-h-[44px] items-center justify-between gap-[8px] border-t border-app">
        {isProposer && onCloseVoting ? (
          <>
            <button type="button" onClick={onShowAnswers} className={PG_TEXT_OK}>Quién ha votado</button>
            <button type="button" disabled={locked} onClick={() => setConfirm("close")} className={PG_TEXT_OK}>Cerrar votación</button>
          </>
        ) : (
          <>
            <span className="text-[12px] text-muted">Se cierra cuando votéis todos</span>
            <button type="button" onClick={onShowAnswers} className={PG_TEXT_OK}>Quién ha votado</button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className={sending ? "opacity-55" : undefined} aria-busy={sending || undefined}>
      <Header p={p} meId={meId} time={time} />
      <section aria-label={`Propuesta para todos: ${p.titulo}`} className="relative mt-[6px] rounded-[8px] border border-app bg-[var(--surface)] px-[16px] pb-[4px] pt-[14px]">
        {isProposer && onWithdraw && !sending && (
          <div className="absolute right-[4px] top-[4px]">
            <button
              ref={menuBtnRef} type="button" aria-label="Más opciones de la propuesta" aria-haspopup="menu" aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="flex size-[44px] items-center justify-center rounded-[8px] text-muted hover:bg-[var(--surface-2)]"
            >
              <MoreHorizontal aria-hidden className="size-[20px]" />
            </button>
            {menu && (
              <div role="menu" onKeyDown={(e) => { if (e.key === "Escape") { setMenu(false); menuBtnRef.current?.focus(); } }} className="absolute right-0 top-[44px] z-[5] min-w-[220px] rounded-[8px] border border-app bg-[var(--bg)] p-[4px] shadow-[0_8px_24px_rgba(0,0,0,0.25)]">
                {onCloseVoting && (
                  <button type="button" role="menuitem" autoFocus onClick={() => { setMenu(false); setConfirm("close"); }} className="flex min-h-[44px] w-full items-center gap-[10px] rounded-[6px] px-[10px] text-left text-[15px] text-app hover:bg-[var(--surface-2)]">
                    <Check aria-hidden className="size-[16px] text-muted" />Cerrar votación ahora
                  </button>
                )}
                <button type="button" role="menuitem" onClick={() => { setMenu(false); setConfirm("withdraw"); }} className="flex min-h-[44px] w-full items-center gap-[10px] rounded-[6px] px-[10px] text-left text-[15px] text-app hover:bg-[var(--surface-2)]">
                  <Undo2 aria-hidden className="size-[16px] text-muted" />Retirar propuesta
                </button>
              </div>
            )}
          </div>
        )}
        <TypeLabel p={p} />
        <Title>{p.titulo}</Title>
        {p.detalle && <p className="mt-[6px] text-[13px] text-muted">{p.detalle}</p>}
        {p.objeto !== "actividad" && <BeforeAfter antes={p.antes} despues={p.despues} />}
        {p.objeto === "fechas" && (
          <p className="mt-[8px] flex gap-[6px] text-[13px] leading-[1.45] text-muted">
            <Info aria-hidden className="mt-[2px] size-[14px] shrink-0" />Las actividades se mueven con el viaje: el Día 1 sigue siendo el Día 1.
          </p>
        )}

        {sending ? (
          <p role="status" className="mt-[10px] flex items-center gap-[6px] pb-[10px] text-[13px] text-muted">
            <Loader2 aria-hidden className="size-[14px] animate-spin motion-reduce:animate-none" />Enviando propuesta…
          </p>
        ) : (
          <>
            <div role="group" aria-label="Tu voto" className="mt-[12px] flex gap-[8px]">
              {toggle("si", "Sí")}
              {toggle("no", "No")}
            </div>
            {/* Siempre una línea del mismo alto: el texto cambia, la tarjeta no se mueve. */}
            <p className="mt-[8px] min-h-[20px] truncate text-[13px] leading-[20px] text-muted" aria-live="polite">
              {busy ? "Guardando…" : mine ? `Tu voto: ${mine === "si" ? "Sí" : "No"} · puedes cambiarlo` : "Aún no has votado"}
            </p>
            {error && <ErrorRetry error={error} onRetry={offline ? undefined : retry} />}
            {offline && <OfflineNote verb="votar" />}
            <VoteBar si={t.si} no={t.no} total={t.total} />
            {footer}
          </>
        )}
      </section>
    </div>
  );
}

// ── actividad abierta ─────────────────────────────────────────────────────────

function OpenActivity({ proposal: p, time, members, answers, meId, sending, busy, error, offline, onAnswer, onShowAnswers }: GroupProposalProps) {
  const mine = answers.find((a) => a.userId === meId)?.valor ?? null;
  const { last, answer, retry } = useLastAnswer(onAnswer);
  const going = answers.filter((a) => a.valor === "si");
  const ordered = [...going.filter((a) => a.userId !== meId), ...going.filter((a) => a.userId === meId)];
  const people = ordered.map((a) => ({ id: a.userId, nombre: a.nombre, foto: a.foto }));
  const locked = !!sending || !!busy || !!offline;
  const pressed = (v: "si" | "no") => (busy && last === v ? true : mine === v);

  const toggle = (v: "si" | "no", label: string, busyLabel: string) => (
    <button type="button" aria-pressed={pressed(v)} disabled={locked && !(busy && last === v)} onClick={() => answer(v)} className={TOGGLE}>
      {busy && last === v ? <Loader2 aria-hidden className="size-[16px] animate-spin motion-reduce:animate-none" />
        : pressed(v) ? <Check aria-hidden className="size-[16px]" strokeWidth={2.5} />
        : v === "si" ? <Plus aria-hidden className="size-[16px]" /> : null}
      {busy && last === v ? busyLabel : label}
    </button>
  );

  return (
    <div className={sending ? "opacity-55" : undefined} aria-busy={sending || undefined}>
      <Header p={p} meId={meId} time={time} />
      <section aria-label={`Actividad abierta: ${p.titulo}`} className="mt-[6px] rounded-[8px] border border-app bg-[var(--surface)] px-[16px] pb-[4px] pt-[14px]">
        <TypeLabel p={p} />
        <Title>{p.titulo}</Title>
        {p.detalle && <p className="mt-[6px] text-[13px] text-muted">{p.detalle}</p>}
        {sending ? (
          <p role="status" className="mt-[10px] flex items-center gap-[6px] pb-[10px] text-[13px] text-muted">
            <Loader2 aria-hidden className="size-[14px] animate-spin motion-reduce:animate-none" />Enviando propuesta…
          </p>
        ) : (
          <>
            <div className="mt-[10px] flex min-h-[28px] items-center gap-[8px]">
              {people.length > 0 && <AvatarStack people={people} max={5} size={24} ring="var(--surface)" />}
              <span className="text-[13px] text-app">{goingText(answers, members.length, meId, members)}</span>
            </div>
            <div role="group" aria-label="Tu respuesta" className="mt-[12px] flex gap-[8px]">
              {toggle("si", "Me apunto", "Apuntándote…")}
              {toggle("no", "No voy", "Guardando…")}
            </div>
            {error && <ErrorRetry error={error} onRetry={offline ? undefined : retry} />}
            {offline && <OfflineNote verb="apuntarte" />}
            <div className="mt-[10px] flex min-h-[44px] items-center justify-between gap-[8px] border-t border-app">
              <span className="text-[12px] text-muted">{p.plan_dia ? `Ya en el plan · ${p.plan_dia}` : "Ya en el plan"} · sin cierre</span>
              <button type="button" onClick={onShowAnswers} className={PG_TEXT_OK}>Quién va</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

// ── aprobada por el grupo, falta un admin ─────────────────────────────────────

function PendingProposal({ proposal: p, members, meId, busy, error, offline, onDecide, onWithdraw, onShowAnswers }: GroupProposalProps) {
  const si = p.si ?? 0;
  const no = p.no ?? 0;
  const [confirm, setConfirm] = useState<null | "reject" | "withdraw">(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirm) confirmRef.current?.focus(); }, [confirm]);
  const locked = !!busy || !!offline;
  const title = p.objeto === "actividad" ? p.titulo : p.despues ?? p.titulo;

  return (
    <section aria-label={`${title}: aprobada por el grupo, falta un admin`} className="rounded-[8px] border border-app bg-[var(--surface)] px-[16px] pb-[4px] pt-[14px]">
      <p className="flex items-center gap-[6px] text-[12px] font-[var(--fw-semibold)] tracking-[.02em] text-[var(--chat-accent-text)]">
        <Hourglass aria-hidden className="size-[14px]" />Aprobada · falta que la acepte un admin
      </p>
      <p className="mt-[4px] break-words [font-family:var(--font-display-face)] text-[28px] leading-[32px] text-app">{title}</p>
      {p.detalle && <p className="mt-[4px] text-[13px] text-muted">{p.detalle}</p>}
      {p.objeto !== "actividad" && <BeforeAfter antes={p.antes} despues={p.despues} />}
      <p className="mt-[4px] text-[13px] text-muted">{finalLine(p, meId)}</p>
      <VoteBar si={si} no={no} total={Math.max(members.length, si + no)} closed />
      {error && <ErrorRetry error={error} />}
      {offline && onDecide && <OfflineNote verb="responder" />}
      {confirm ? (
        <div role="alertdialog" aria-label={confirm === "reject" ? "No aceptar la propuesta" : "Retirar propuesta"} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setConfirm(null); } }} className="mt-[10px] border-t border-app pt-[10px]">
          <p className="text-[15px] font-[var(--fw-semibold)] text-app">{confirm === "reject" ? `¿No aceptar «${title}»?` : `¿Retirar «${title}»?`}</p>
          <p className="mt-[4px] text-[13px] leading-[1.45] text-muted">El plan sigue igual. No se puede deshacer.</p>
          <div className="flex justify-end gap-[12px]">
            <button type="button" onClick={() => setConfirm(null)} className={PG_TEXT_MUTED}>Cancelar</button>
            <button ref={confirmRef} type="button" disabled={locked} onClick={() => { setConfirm(null); if (confirm === "reject") onDecide?.(false); else onWithdraw?.(); }} className={PG_TEXT_OK}>
              {confirm === "reject" ? "No aceptar" : "Retirar"}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-[10px] flex min-h-[44px] flex-wrap items-center justify-between gap-x-[8px] border-t border-app">
          <button type="button" onClick={onShowAnswers} className={PG_TEXT_OK}>Quién ha votado</button>
          <span className="flex gap-[8px]">
            {onDecide ? (
              <>
                <button type="button" disabled={locked} onClick={() => setConfirm("reject")} className={PG_TEXT_MUTED}>No aceptar</button>
                <button type="button" disabled={locked} onClick={() => onDecide(true)} className={PG_TEXT_OK}>
                  {busy ? <Loader2 aria-hidden className="size-[14px] animate-spin motion-reduce:animate-none" /> : <Check aria-hidden className="size-[14px]" />}Aceptar
                </button>
              </>
            ) : onWithdraw && (
              <button type="button" disabled={locked} onClick={() => setConfirm("withdraw")} className={PG_TEXT_MUTED}>Retirar</button>
            )}
          </span>
        </div>
      )}
    </section>
  );
}

// ── estados finales ───────────────────────────────────────────────────────────

const SEALED_HEAD: Record<GroupProposalMoment["objeto"], string> = {
  actividad: "Aprobada · en el plan",
  fechas: "Aprobada · fechas cambiadas",
  nombre: "Aprobada · nombre cambiado",
};

function SealedProposal({ proposal: p, members, meId, onOpenInPlan }: GroupProposalProps) {
  const ok = p.estado === "aprobada";
  const si = p.si ?? 0;
  const no = p.no ?? 0;
  const line = finalLine(p, meId);
  const meta = p.objeto !== "actividad" && p.antes
    ? `Antes ${p.objeto === "nombre" ? `«${p.antes}»` : p.antes} · ${line.charAt(0).toLowerCase()}${line.slice(1)}`
    : p.objeto === "nombre" && !ok ? `Cambiar el nombre · ${line.charAt(0).toLowerCase()}${line.slice(1)}` : line;
  const title = p.objeto === "actividad" ? p.titulo : p.despues ?? p.titulo;

  return (
    <section
      aria-label={`${title}: ${meta}`}
      className="rounded-[8px] border border-app bg-[var(--surface)] px-[16px] pb-[6px] pt-[14px]"
    >
      <p className={`flex items-center gap-[6px] text-[12px] font-[var(--fw-semibold)] tracking-[.02em] ${ok ? "text-[var(--chat-accent-text)]" : "text-muted"}`}>
        {ok ? <Check aria-hidden className="size-[14px]" strokeWidth={2.5} /> : <X aria-hidden className="size-[14px]" strokeWidth={2.5} />}
        {ok ? (p.sin_dia ? "Aprobada · en Sin fecha" : SEALED_HEAD[p.objeto]) : rejectedHead(p, meId)}
      </p>
      <p className={`mt-[4px] break-words [font-family:var(--font-display-face)] text-[28px] leading-[32px] ${ok ? "text-app" : "text-muted"}`}>{title}</p>
      <p className="mt-[4px] text-[13px] text-muted">{meta}</p>
      {ok && p.objeto === "fechas" && <p className="mt-[8px] text-[15px] leading-[1.45] text-app">Las actividades se han movido con el viaje.</p>}
      <VoteBar si={si} no={no} total={Math.max(members.length, si + no)} closed />
      {ok && (p.plan_dia || onOpenInPlan) && (
        <div className="mt-[8px] flex flex-wrap items-center justify-between gap-[8px]">
          {p.plan_dia ? (
            <span className="inline-flex h-[28px] items-center gap-[6px] rounded-[8px] border border-[var(--chat-me-border)] bg-[var(--chat-me)] px-[10px] text-[13px] font-[var(--fw-medium,500)] text-app">
              <Check aria-hidden className="size-[13px]" />En el plan · {p.plan_dia}
            </span>
          ) : <span />}
          {onOpenInPlan && <button type="button" onClick={onOpenInPlan} className={PG_TEXT_OK}>{p.sin_dia ? "Ver en Sin fecha" : p.objeto === "actividad" ? "Ver en el itinerario" : "Ver el itinerario"}</button>}
        </div>
      )}
    </section>
  );
}

function WithdrawnLine({ p, meId, time }: { p: GroupProposalMoment; meId: string; time: string }) {
  const who = p.propuesta_por === meId ? "Retiraste tu propuesta" : `${firstName(p.propuesta_por_nombre)} retiró su propuesta`;
  return (
    <p className="flex min-h-[44px] items-center text-[13px] leading-[1.4] text-muted">
      {who} «{p.titulo}» · <span className="ml-[4px] tabular-nums">{time}</span>
    </p>
  );
}
