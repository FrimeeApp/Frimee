"use client";

import { useId, useState } from "react";
import { AlertCircle, CalendarDays, Info, Lock, Mountain, Type } from "lucide-react";
import { Sheet, sheetField, sheetLabel, sheetPrimaryButton } from "./Sheet";
import LocationAutocomplete, { type Coords } from "@/components/plans/LocationAutocomplete";
import { TimePicker } from "@/components/ui/TimePicker";
import { DatePickerField } from "@/components/ui/DatePickerField";
import { DaysPicker } from "@/app/(app)/plans/[id]/_components/AddSubplanSheet";
import "@/styles/components/wizard.css";
import {
  canProposeToGroup, tripDays, tripRangeLabel, validateDraft,
  type GroupProposalObjeto, type GroupProposalTipo, type ProposeDraft,
} from "@/lib/group-proposal";

const noBusy = new Set<string>();
type Suggested = "titulo" | "dia" | "hora" | "sitio";

export type ProposeSheetProps = {
  onClose: () => void;
  memberCount: number;
  /** «Desde el mensaje de Lucía · Finde en la sierra» o «Finde en la sierra · 8 personas». */
  source: string;
  /** Fechas (yyyy-mm-dd) y nombre actuales del plan. */
  current: { inicio: string; fin: string; nombre: string };
  /** Actividades del plan, para el aviso de mover fechas. */
  activityCount?: number;
  /** Días del plan para el selector: { value: "2026-11-29", label: "Sáb 29 nov · Día 2" }. */
  days: Array<{ value: string; label: string }>;
  /** Lo que llega del mensaje o de @frimee. */
  initial?: { objeto?: GroupProposalObjeto; tipo?: GroupProposalTipo; titulo?: string; dia?: string; hora?: string; sitio?: string };
  /** Se propone una idea de «Sin fecha»: solo actividad «Para todos», y sale sin día. */
  idea?: boolean;
  /** «Abierta» entra ya en el plan: no se ofrece a quien no puede crear actividades. */
  allowOpen?: boolean;
  /** Campos que rellenó @frimee: llevan la pastilla «Sugerido» hasta que los cambias. */
  suggested?: Suggested[];
  busy?: boolean;
  /** Error del envío (p. ej. «No se pudo enviar la propuesta. Comprueba la conexión y vuelve a intentarlo.»). */
  error?: string | null;
  onSubmit: (draft: ProposeDraft) => void;
};

const OBJETOS: Array<{ key: GroupProposalObjeto; label: string; Icon: typeof Mountain }> = [
  { key: "actividad", label: "Actividad", Icon: Mountain },
  { key: "fechas", label: "Fechas", Icon: CalendarDays },
  { key: "nombre", label: "Nombre", Icon: Type },
];

const SUBMIT: Record<GroupProposalObjeto, string> = {
  actividad: "Proponer al grupo",
  fechas: "Proponer cambio de fechas",
  nombre: "Proponer nuevo nombre",
};

function SugTag() {
  return (
    <span className="ml-[6px] inline-flex h-[22px] items-center rounded-full border border-dashed border-[var(--chat-me-border)] px-[8px] align-middle text-[11px] font-[var(--fw-semibold)] tracking-normal text-muted">
      Sugerido
    </span>
  );
}

/** Tarjeta de tipo (radio). Pulsada: borde primary 2 px + fondo chat-me (como «Me apunto»). */
function TypeCard({ checked, locked, onSelect, title, text, mark }: {
  checked: boolean; locked?: boolean; onSelect?: () => void; title: string; text: string; mark: "circle" | "diamond";
}) {
  return (
    <button
      type="button" role="radio" aria-checked={checked} aria-disabled={locked || undefined}
      onClick={locked ? undefined : onSelect}
      className={`flex w-full items-start gap-[12px] rounded-[8px] p-[12px] text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${checked ? "border-2 border-[var(--primary)] bg-[var(--chat-me)] p-[11px]" : "border border-[var(--border-strong,var(--border))]"} ${locked ? "cursor-default" : ""}`}
    >
      <span aria-hidden className={`relative mt-[2px] size-[20px] shrink-0 rounded-full border-2 ${checked ? "border-[var(--primary)]" : "border-[var(--border-strong,var(--border))]"}`}>
        {checked && <span className="absolute inset-[3px] rounded-full bg-[var(--primary)]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-[8px] text-[15px] font-[var(--fw-semibold)] text-app">
          {mark === "circle" ? (
            <span aria-hidden className="flex size-[14px] items-center justify-center rounded-full border-2 border-[var(--primary)]"><i className="block size-[4px] rounded-full bg-[var(--primary)]" /></span>
          ) : (
            <span aria-hidden className="mx-[2px] block size-[11px] rotate-45 rounded-[2px] border-2 border-[var(--primary)]" />
          )}
          {title}
          {locked && <Lock aria-hidden className="ml-auto size-[15px] text-muted" />}
        </span>
        <span className="mt-[2px] block text-[13px] leading-[1.4] text-muted">{text}</span>
      </span>
    </button>
  );
}

/**
 * Hoja «Proponer al grupo» (tableros pg-m-tipo, pg-m-cambio, pg-d-proponer): qué se propone (actividad,
 * fechas o nombre) y cómo se decide. Hoja en móvil y ventana en escritorio (Sheet). Solo grupos de 3 o más.
 */
export function ProposeSheet({
  onClose, memberCount, source, current, activityCount, days, initial, idea = false, allowOpen = true, suggested = [], busy = false, error, onSubmit,
}: ProposeSheetProps) {
  const [objeto, setObjeto] = useState<GroupProposalObjeto>(initial?.objeto ?? "actividad");
  const canOpen = allowOpen && !idea;
  const [tipo, setTipo] = useState<GroupProposalTipo>(canOpen ? initial?.tipo ?? "abierta" : "todos");
  const [titulo, setTitulo] = useState(initial?.titulo ?? "");
  const [dia, setDia] = useState(initial?.dia && days.some((d) => d.value === initial.dia) ? initial.dia : idea ? "" : days[0]?.value ?? "");
  const [hora, setHora] = useState(initial?.hora ?? "");
  const [sitio, setSitio] = useState(initial?.sitio ?? "");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [inicio, setInicio] = useState(current.inicio.slice(0, 10));
  const [fin, setFin] = useState(current.fin.slice(0, 10));
  const [nombre, setNombre] = useState("");
  const [touched, setTouched] = useState<Set<Suggested>>(new Set());
  const [tried, setTried] = useState(false);
  const errId = useId();
  const ids = { titulo: useId(), dia: useId(), hora: useId(), sitio: useId(), inicio: useId(), fin: useId(), nombre: useId() };

  if (!canProposeToGroup(memberCount)) return null;

  const touch = (k: Suggested) => setTouched((t) => (t.has(k) ? t : new Set(t).add(k)));
  const sug = (k: Suggested) => suggested.includes(k) && !touched.has(k);

  const draft: ProposeDraft =
    objeto === "actividad" ? { objeto, tipo, titulo: titulo.trim(), dia, hora, sitio: sitio.trim(), lat: coords?.lat ?? null, lng: coords?.lng ?? null }
    : objeto === "fechas" ? { objeto, tipo: "todos", inicio, fin }
    : { objeto, tipo: "todos", nombre: nombre.trim() };
  const invalid = validateDraft(draft, current);
  const shownError = (tried && invalid) || error || null;

  const submit = () => {
    setTried(true);
    if (invalid || busy) return;
    onSubmit(draft);
  };

  const locked = (
    <div role="radiogroup" aria-label="Cómo lo decidís" className="mt-[8px]">
      <TypeCard checked locked mark="diamond" title="Para todos" text="Las fechas y el nombre del plan son de todos: siempre se votan." />
    </div>
  );

  return (
    <Sheet
      title="Proponer al grupo"
      onClose={onClose}
      maxWidth={520}
      footer={
        <div className="flex flex-col gap-[4px]">
          {shownError && (
            <p id={errId} role="alert" className="flex items-start gap-[6px] pb-[6px] text-[13px] leading-[1.4] text-[var(--error)]">
              <AlertCircle aria-hidden className="mt-[1px] size-[15px] shrink-0" />{shownError}
            </p>
          )}
          <button type="button" onClick={submit} disabled={busy} aria-describedby={shownError ? errId : undefined} className={sheetPrimaryButton}>
            {busy ? "Enviando…" : SUBMIT[objeto]}
          </button>
        </div>
      }
    >
      <p className="-mt-[4px] text-[13px] text-muted">{source}</p>

      {!idea && <div role="group" aria-label="Qué propones" className="mt-[12px] grid grid-cols-3 gap-[4px] rounded-[8px] bg-[var(--surface-2)] p-[4px]">
        {OBJETOS.map(({ key, label, Icon }) => (
          <button
            key={key} type="button" aria-pressed={objeto === key} onClick={() => { setObjeto(key); setTried(false); }}
            className={`flex h-[40px] items-center justify-center gap-[6px] rounded-[6px] text-[14px] font-[var(--fw-semibold)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${objeto === key ? "bg-[var(--bg)] text-app shadow-[0_0_0_1px_var(--border-strong,var(--border))]" : "text-muted"}`}
          >
            <Icon aria-hidden className="size-[15px]" />{label}
          </button>
        ))}
      </div>}

      {objeto === "actividad" && (
        <>
          <div className="mt-[14px] flex flex-col gap-[12px]">
            <div>
              <label htmlFor={ids.titulo} className={sheetLabel}>Qué{sug("titulo") && <SugTag />}</label>
              <input id={ids.titulo} className={sheetField} value={titulo} maxLength={80} placeholder="Ruta en bici por la Fuenfría"
                aria-invalid={tried && !titulo.trim() ? true : undefined} onChange={(e) => { setTitulo(e.target.value); touch("titulo"); }} />
            </div>
            <div>
              <p className={sheetLabel}>Día{sug("dia") && <SugTag />}</p>
              <div className="wz">
                <DaysPicker days={days.map((d) => d.value)} start={dia} end={null} range={false} busyDays={noBusy} onPick={(d) => { setDia(d); touch("dia"); }} />
              </div>
              <button
                type="button" aria-pressed={!dia} onClick={() => { setDia(""); setTipo("todos"); touch("dia"); }}
                className={`mt-[8px] inline-flex min-h-11 items-center rounded-[8px] px-[14px] text-[14px] font-[var(--fw-semibold)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${!dia ? "border-2 border-[var(--primary)] bg-[var(--chat-me)] text-app" : "border border-[var(--border-strong,var(--border))] text-muted"}`}
              >
                Sin día
              </button>
            </div>
            {dia && <div>
              <label htmlFor={ids.hora} className={sheetLabel}>Hora{sug("hora") && <SugTag />}</label>
              <TimePicker
                label="Hora" variant="box" placeholder="Elige la hora" value={hora} suggested={sug("hora") ? initial?.hora ?? null : null}
                subtitle={days.find((d) => d.value === dia)?.label}
                onChange={(v) => { setHora(v); touch("hora"); }}
              />
            </div>}
            <div>
              <label htmlFor={ids.sitio} className={sheetLabel}>Sitio <span className="font-normal">· opcional</span>{sug("sitio") && <SugTag />}</label>
              <LocationAutocomplete
                value={sitio} placeholder="Busca un sitio" dropdownVariant="surface"
                className="w-full"
                inputClassName={`${sheetField} placeholder:text-muted`}
                onChange={(v, c) => { setSitio(v); setCoords(c ?? null); touch("sitio"); }}
              />
            </div>
          </div>
          <div className="mt-[16px] border-t border-app pt-[14px]">
            <p className="text-[14px] font-[var(--fw-semibold)] text-app">¿Cómo lo decidís?</p>
            <div role="radiogroup" aria-label="Cómo lo decidís" className="mt-[8px] flex flex-col gap-[8px]">
              {canOpen && (
                <TypeCard checked={tipo === "abierta"} onSelect={() => { setTipo("abierta"); if (!dia) setDia(days[0]?.value ?? ""); }} mark="circle" title="Actividad abierta"
                  text="Se apunta quien quiera. Entra ya en el plan y tú quedas apuntado." />
              )}
              <TypeCard checked={tipo === "todos"} onSelect={() => setTipo("todos")} mark="diamond" title="Para todos"
                text={dia ? "Votáis sí o no. Entra en el plan si gana el sí entre quienes votan." : "Votáis sí o no. Si gana el sí, queda en «Sin fecha» como aprobada."} />
            </div>
          </div>
        </>
      )}

      {objeto === "fechas" && (
        <>
          <p className={`${sheetLabel} mt-[14px]`}>Ahora</p>
          <p className="text-[15px] tabular-nums text-muted">
            {tripRangeLabel(current.inicio, current.fin)} · {tripDays(current.inicio, current.fin)} días
          </p>
          <fieldset className="mt-[14px]">
            <legend className={sheetLabel}>Nuevas fechas</legend>
            <div className="grid grid-cols-2 gap-[12px]">
              <div>
                <label htmlFor={ids.inicio} className="mb-[4px] block text-[12px] text-muted">Ida</label>
                <div className={`${sheetField} flex items-center tabular-nums`}><DatePickerField value={inicio} onChange={(v) => { setInicio(v); if (fin && v > fin) setFin(v); }} /></div>
              </div>
              <div>
                <label htmlFor={ids.fin} className="mb-[4px] block text-[12px] text-muted">Vuelta</label>
                <div className={`${sheetField} flex items-center tabular-nums`}><DatePickerField value={fin} onChange={setFin} /></div>
              </div>
            </div>
          </fieldset>
          {inicio && fin && fin >= inicio && (
            <p className="mt-[8px] text-[15px] font-[var(--fw-semibold)] tabular-nums text-app">
              {tripRangeLabel(inicio, fin)} <span className="font-normal text-muted">· {tripDays(inicio, fin)} días</span>
            </p>
          )}
          <p className="mt-[10px] flex gap-[6px] text-[13px] leading-[1.45] text-muted">
            <Info aria-hidden className="mt-[2px] size-[14px] shrink-0" />
            <span>
              Si se aprueba, {activityCount ? `las ${activityCount} actividades se mueven` : "las actividades se mueven"} con el viaje: el Día 1 sigue siendo el Día 1, a la misma hora.
              {inicio && fin && fin >= inicio && tripDays(inicio, fin) < tripDays(current.inicio, current.fin) && " Solo se puede si todas las actividades siguen cabiendo."}
            </span>
          </p>
          <div className="mt-[14px] border-t border-app pt-[14px]">
            <p className="text-[14px] font-[var(--fw-semibold)] text-app">¿Cómo lo decidís?</p>
            {locked}
          </div>
        </>
      )}

      {objeto === "nombre" && (
        <>
          <p className={`${sheetLabel} mt-[14px]`}>Ahora</p>
          <p className="text-[15px] text-muted">{current.nombre}</p>
          <label htmlFor={ids.nombre} className={`${sheetLabel} mt-[14px]`}>Nombre nuevo</label>
          <input id={ids.nombre} className={sheetField} value={nombre} maxLength={60} placeholder="Escapada a Cercedilla" onChange={(e) => setNombre(e.target.value)} />
          <div className="mt-[14px] border-t border-app pt-[14px]">
            <p className="text-[14px] font-[var(--fw-semibold)] text-app">¿Cómo lo decidís?</p>
            {locked}
          </div>
        </>
      )}
    </Sheet>
  );
}
