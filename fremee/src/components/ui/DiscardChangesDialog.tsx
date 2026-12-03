"use client";

import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { useModalCloseAnimation } from "@/hooks/useModalCloseAnimation";

type DiscardChangesDialogProps = {
  open: boolean;
  title?: string;
  message?: string;
  /** Extra content under the message, e.g. an option checkbox. */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "primary" when confirming destroys nothing. */
  tone?: "danger" | "primary";
  onCancel: () => void;
  onDiscard: () => void;
};

export function DiscardChangesDialog({
  open,
  title = "Descartar cambios",
  message = "Si cierras ahora, se perderá la información que has completado.",
  confirmLabel = "Descartar",
  cancelLabel = "Cancelar",
  children,
  tone = "danger",
  onCancel,
  onDiscard,
}: DiscardChangesDialogProps) {
  const { isClosing, requestClose } = useModalCloseAnimation(onCancel, open);

  if (!open) return null;

  // Portal: rendered in place it stays under fixed layers like the plan page or the wizards.
  return createPortal(
    <div
      data-closing={isClosing ? "true" : "false"}
      className="app-modal-overlay fixed inset-0 z-[1400] flex items-end justify-center px-4 pb-[max(var(--space-6),env(safe-area-inset-bottom))] sm:items-center"
      onClick={(e) => {
        e.stopPropagation();
        requestClose();
      }}
    >
      <div
        className="app-modal-panel w-full max-w-[360px] rounded-[18px] bg-app p-5 shadow-elev-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-[18px] font-[700] leading-tight text-app">{title}</h3>
        <p className="mt-2 text-[14px] leading-snug text-muted">{message}</p>
        {children}
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={requestClose}
            className="flex-1 rounded-full border border-app py-[10px] text-[14px] font-[600] text-app transition-colors hover:bg-surface"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className={`flex-1 rounded-full py-[10px] text-[14px] font-[700] transition-opacity hover:opacity-90 ${tone === "primary" ? "bg-primary-token text-contrast-token" : "bg-[var(--error,#dc2626)] text-white"}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
