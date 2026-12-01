"use client";

/** Interruptor con zona de pulsación de 44 px. `label` es lo que lee el lector de pantalla. */
export function Switch({ checked, onChange, label, disabled = false }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[44px] min-w-[52px] shrink-0 items-center justify-center rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:opacity-60"
    >
      <span aria-hidden className={`relative h-[26px] w-[44px] rounded-full transition-colors motion-reduce:transition-none ${checked ? "bg-[var(--primary)]" : "bg-[var(--border)]"}`}>
        <span className={`absolute top-[3px] size-[20px] rounded-full bg-[var(--bg)] transition-[left] duration-150 motion-reduce:transition-none ${checked ? "left-[21px]" : "left-[3px]"}`} />
      </span>
    </button>
  );
}
