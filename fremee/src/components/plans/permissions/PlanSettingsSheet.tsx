"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronsUpDown, CircleAlert, RefreshCw } from "lucide-react";
import { DraggableBottomSheet } from "@/components/ui/DraggableBottomSheet";
import { CloseX } from "@/components/ui/CloseX";
import { Switch } from "@/components/ui/Switch";
import { useModalCloseAnimation } from "@/hooks/useModalCloseAnimation";
import { usePlanPeople } from "@/components/plans/participants/usePlanPeople";
import { fetchPlanAdminIds, savePlanPermissions } from "@/services/api/endpoints/permisos.endpoint";
import { getFrimeeSugiereEndpoint, setFrimeeSugiereEndpoint } from "@/services/api/endpoints/chat.endpoint";
import {
  ADMINS_ONLY, MASTER_KEYS, OPEN, adminNames, adminsOnlyCount, visibleBlocks,
  type PlanPermissions, type SettingDef, type SettingKey,
} from "./permissionsModel";
import { usePlanPermissions } from "./usePlanPermissions";

type Values = Partial<Record<SettingKey, string>>;
type RowState = { saving?: boolean; failed?: Values };

type Props = {
  planId: number;
  planName: string;
  meId: string;
  /** The plan's chat, when «Frimee sugiere planes» applies to it (3 people or more). */
  frimeeChatId?: string;
  onClose: () => void;
  onChanged?: () => void;
};

/** «Ajustes del plan», admins only. Each change is saved at once. */
export function PlanSettingsSheet({ planId, planName, meId, frimeeChatId, onClose, onChanged }: Props) {
  const { isClosing, requestClose } = useModalCloseAnimation(onClose);
  const { permissions, setPermissions, status, reload } = usePlanPermissions(planId);
  const { people } = usePlanPeople(planId);
  const [adminIds, setAdminIds] = useState<string[]>([]);
  const [rows, setRows] = useState<Partial<Record<SettingKey, RowState>>>({});
  // What is being saved shows before the database answers.
  const [pending, setPending] = useState<Values>({});

  const [frimee, setFrimee] = useState<{ value?: boolean; failed?: boolean }>({});
  const [frimeeAttempt, setFrimeeAttempt] = useState(0);
  useEffect(() => {
    if (!frimeeChatId) return;
    let cancelled = false;
    getFrimeeSugiereEndpoint(frimeeChatId)
      .then((value) => { if (!cancelled) setFrimee({ value }); })
      .catch(() => { if (!cancelled) setFrimee({ failed: true }); });
    return () => { cancelled = true; };
  }, [frimeeChatId, frimeeAttempt]);

  useEffect(() => {
    let cancelled = false;
    fetchPlanAdminIds(planId).then((ids) => { if (!cancelled) setAdminIds(ids); }).catch(() => {});
    return () => { cancelled = true; };
  }, [planId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") requestClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const saved: Values = { ...permissions, frimee: frimee.value === false ? "no" : "si" };
  const values: Values = { ...saved, ...pending };
  const shownPermissions = values as unknown as PlanPermissions;

  const apply = useCallback(async (patch: Values) => {
    const keys = Object.keys(patch) as SettingKey[];
    const mark = (state: RowState) => setRows((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, state])) }));
    setPending((p) => ({ ...p, ...patch }));
    mark({ saving: true });
    try {
      const { frimee: suggests, ...rest } = patch;
      if (suggests !== undefined && frimeeChatId) {
        await setFrimeeSugiereEndpoint(frimeeChatId, suggests === "si");
        setFrimee({ value: suggests === "si" });
      }
      if (Object.keys(rest).length > 0) setPermissions(await savePlanPermissions(planId, rest as Partial<PlanPermissions>));
      mark({});
      onChanged?.();
    } catch {
      mark({ failed: patch });
    } finally {
      // Saved or not, the screen goes back to what the database says.
      setPending((p) => {
        const next = { ...p };
        for (const key of keys) delete next[key];
        return next;
      });
    }
  }, [planId, frimeeChatId, setPermissions, onChanged]);

  const count = adminsOnlyCount(shownPermissions);
  const master = count === MASTER_KEYS.length;
  const masterBusy = MASTER_KEYS.some((k) => rows[k]?.saving);
  const admins = adminNames(people.filter((p) => adminIds.includes(p.id)), meId);
  const loading = status === "loading" || Boolean(frimeeChatId && frimee.value === undefined && !frimee.failed);
  const loadFailed = status === "error" || Boolean(frimee.failed);
  const groups = visibleBlocks(frimeeChatId ? undefined : new Set<SettingKey>(["frimee"]));

  return createPortal(
    <div data-closing={isClosing ? "true" : "false"} className="app-modal-overlay fixed inset-0 z-[1400] flex items-end justify-center md:items-center" onClick={requestClose}>
      <DraggableBottomSheet
        isClosing={isClosing}
        onDismiss={requestClose}
        handleLabel="Arrastrar «Ajustes del plan»"
        handleClassName="md:hidden"
        role="dialog"
        aria-modal
        aria-label="Ajustes del plan"
        className="app-mobile-sheet-panel relative flex max-h-[calc(100dvh-52px)] w-full flex-col rounded-t-2xl bg-app shadow-elev-4 md:max-h-[85dvh] md:max-w-[520px] md:rounded-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2 px-4 pb-3 pt-4 md:px-6 md:pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="[font-family:var(--font-display-face)] text-[28px] font-[var(--fw-medium)] leading-tight text-app">Ajustes del plan</h2>
            <p className="mt-1 truncate text-body-sm text-muted">{[planName, admins && `admins: ${admins}`].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" onClick={requestClose} aria-label="Cerrar" className="-mr-2 flex size-11 shrink-0 items-center justify-center text-muted">
            <CloseX />
          </button>
        </div>

        <div data-menu-bounds className="min-h-0 flex-1 overflow-y-auto px-4 pb-[max(var(--space-6),env(safe-area-inset-bottom))] md:px-6">
          {loadFailed ? (
            <div role="alert" className="flex h-[260px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--border-strong)] text-center text-body-sm text-muted">
              <CircleAlert className="size-6" aria-hidden />
              <b className="font-[var(--fw-semibold)] text-app">No se pudieron cargar los ajustes</b>
              <span>Comprueba la conexión.</span>
              <button type="button" onClick={() => { setFrimee({}); setFrimeeAttempt((n) => n + 1); reload(); }} className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 font-[var(--fw-semibold)] text-app">
                <RefreshCw className="size-4" aria-hidden />Reintentar
              </button>
            </div>
          ) : loading ? (
            <div aria-busy="true">
              <span role="status" className="sr-only">Cargando los ajustes</span>
              <div aria-hidden className="h-16 animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" />
              <div aria-hidden className="mt-3 h-[280px] animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" />
            </div>
          ) : (
            <>
              <div className={`flex min-h-16 items-center gap-3 rounded-lg py-2.5 pl-4 pr-1 ${master ? "border-2 border-[var(--primary)] bg-[var(--chat-me)]" : "border border-[var(--border-strong)] bg-surface"}`}>
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-[var(--fw-semibold)] text-app">Solo los admins organizan</span>
                  {count > 0 && !master && <span className="block text-[13px] text-muted">{count} de {MASTER_KEYS.length} en «Solo admins»</span>}
                </span>
                <Switch checked={master} disabled={masterBusy} label="Solo los admins organizan" onChange={(on) => void apply(Object.fromEntries(MASTER_KEYS.map((k) => [k, (on ? ADMINS_ONLY : OPEN)[k]])))} />
              </div>

              <div className="mt-3 rounded-lg border border-app bg-surface">
                {groups.map(({ block, rows: defs }, i) => (
                  <section key={block} aria-label={block} className={i > 0 ? "border-t border-app" : ""}>
                    {defs.length > 1 && <h3 className="flex h-8 items-end px-4 pb-1.5 text-xs font-[var(--fw-semibold)] uppercase tracking-wide text-muted">{block}</h3>}
                    {defs.map((def, j) => (
                      <SettingRow
                        key={def.key}
                        def={def}
                        overline={defs.length === 1 ? block : undefined}
                        value={values[def.key] ?? def.options[0].value}
                        state={rows[def.key] ?? {}}
                        divider={j > 0}
                        onChange={(value) => void apply({ [def.key]: value })}
                        onRetry={(patch) => void apply(patch)}
                      />
                    ))}
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      </DraggableBottomSheet>
    </div>,
    document.body,
  );
}

function Spinner() {
  return <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--primary)] motion-reduce:animate-none" />;
}

/** Space the menu needs under its row before it opens upwards instead. */
const MENU_ROOM = 104;

function SettingRow({ def, overline, value, state, divider, onChange, onRetry }: {
  def: SettingDef; overline?: string; value: string; state: RowState; divider: boolean;
  onChange: (value: string) => void; onRetry: (patch: Values) => void;
}) {
  const [menu, setMenu] = useState<{ up: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(null); };
    // Caught before the sheet's own «Escape», so only the menu closes.
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setMenu(null); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [menu]);

  const failed = state.failed;
  const text = (
    <span className="min-w-0 flex-1 py-1.5">
      {overline && <span className="block text-[11px] font-[var(--fw-semibold)] uppercase leading-tight tracking-wide text-muted">{overline}</span>}
      <span className="block text-[15px] font-[var(--fw-medium)] leading-snug text-app">{def.label}</span>
      {!failed && def.help && <span className="block text-xs text-muted">{def.help}</span>}
    </span>
  );
  const error = failed && (
    <div role="alert" className="flex items-center gap-1 px-4 pb-1 text-xs font-[var(--fw-semibold)] text-[var(--error)]">
      <CircleAlert className="size-[13px]" aria-hidden />No se guardó
      <button type="button" onClick={() => onRetry(failed)} className="ml-1 min-h-8 px-1 text-primary-token">Reintentar</button>
    </div>
  );
  const rowClass = "flex min-h-14 w-full items-center gap-2.5 pl-4 pr-1 text-left";
  const border = divider ? "border-t border-app" : "";

  if (def.kind === "switch") {
    return (
      <div className={border}>
        <div className={rowClass}>
          {text}
          {state.saving && <Spinner />}
          <Switch checked={value === "si"} label={def.label} disabled={state.saving} onChange={(on) => onChange(on ? "si" : "no")} />
        </div>
        {error}
      </div>
    );
  }

  const current = def.options.find((o) => o.value === value) ?? def.options[0];
  return (
    <div ref={ref} className={`relative ${border}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={Boolean(menu)}
        disabled={state.saving}
        onClick={(e) => {
          // The scrolling body cuts the menu, so the room is measured to its edge, not the window's.
          const edge = e.currentTarget.closest("[data-menu-bounds]")?.getBoundingClientRect().bottom ?? window.innerHeight;
          const room = Math.min(edge, window.innerHeight) - e.currentTarget.getBoundingClientRect().bottom;
          setMenu((m) => (m ? null : { up: room < MENU_ROOM }));
        }}
        className={`${rowClass} ${menu ? "bg-surface-2" : ""}`}
      >
        {text}
        {state.saving
          ? <span role="status" className="inline-flex items-center gap-1.5 text-xs font-[var(--fw-semibold)] text-muted"><Spinner />Guardando…</span>
          : <span className="max-w-[132px] text-right text-body-sm leading-tight text-muted">{current.label}</span>}
        <ChevronsUpDown className="mx-2.5 size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {error}
      {menu && (
        <div role="menu" aria-label={def.label} className={`absolute right-2 z-10 w-[248px] rounded-lg border border-app bg-app p-1 shadow-elev-3 ${menu.up ? "bottom-[52px]" : "top-[52px]"}`}>
          {def.options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === value}
              autoFocus={o.value === value}
              onClick={() => { setMenu(null); if (o.value !== value) onChange(o.value); }}
              className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left text-[15px] text-app hover:bg-surface-2 ${o.value === value ? "font-[var(--fw-semibold)]" : ""}`}
            >
              <span className="flex w-[18px] text-primary-token">{o.value === value && <Check className="size-4" aria-hidden />}</span>
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
