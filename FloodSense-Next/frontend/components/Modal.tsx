"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "./I18n";

/**
 * Native modal dialog with focus trap, Escape / backdrop close and focus
 * return. Shows as a bottom sheet on small screens (see .sheet-dialog).
 */
export default function Modal({
  titleId,
  kicker,
  title,
  sub,
  busy = false,
  onClose,
  children,
}: {
  titleId: string;
  kicker?: string;
  title: string;
  sub?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current,
      previous = document.activeElement as HTMLElement | null;
    node?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node?.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="sheet-dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
          ),
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (!first) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget || busy) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < box.left ||
          e.clientX > box.right ||
          e.clientY < box.top ||
          e.clientY > box.bottom
        )
          onClose();
      }}
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          {kicker && <p className="label-kicker">{kicker}</p>}
          <h2 id={titleId} className="mt-1 text-[22px] font-extrabold">
            {title}
          </h2>
          {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label={t("Close")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100"
        >
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
