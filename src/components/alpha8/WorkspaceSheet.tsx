"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function WorkspaceSheet(props: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  guardEdits?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  useEffect(() => {
    const node = ref.current!;
    const trigger = document.activeElement;
    node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = old;
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  function dismiss() {
    if (
      !props.busy &&
      (!props.guardEdits || !dirty.current || confirm("Discard your changes?"))
    )
      props.onClose();
  }
  return (
    <dialog
      ref={ref}
      className="ops-sheet"
      aria-label={props.title}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const b = e.currentTarget.getBoundingClientRect();
          if (
            e.clientY < b.top ||
            e.clientY > b.bottom ||
            e.clientX < b.left ||
            e.clientX > b.right
          )
            dismiss();
        }
      }}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 py-2 pl-5 pr-2">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-xl font-bold tracking-tight">{props.title}</h2>
          {props.subtitle && (
            <p className="text-sm text-slate-300">{props.subtitle}</p>
          )}
        </div>
        <button
          type="button"
          className="ops-icon shrink-0"
          aria-label="Close"
          disabled={props.busy}
          onClick={dismiss}
        >
          <X size={22} />
        </button>
      </div>
      <div
        className="ops-scroll"
        onReset={() => {
          dirty.current = false;
        }}
        onChange={() => {
          dirty.current = true;
        }}
      >
        {props.children}
      </div>
    </dialog>
  );
}
