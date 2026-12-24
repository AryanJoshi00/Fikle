"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./parts";

const Close = createContext<(then?: () => void) => void>(() => {});
/** Closes the sheet this is used in. `then` runs once it is fully closed, which is when it is right to change page. */
export const useCloseSheet = () => useContext(Close);

/**
 * A pop-up from the bottom of the screen. The phone's Back button closes it before leaving the page (NAV-03):
 * opening adds one step to the browser history, and closing takes it away again.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const pushed = useRef(false);
  const after = useRef<(() => void) | undefined>(undefined);
  const closed = useRef(onClose);
  useEffect(() => { closed.current = onClose; });
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    if (!open || !d) return;
    if (!d.open) d.showModal();
    if (!pushed.current) { window.history.pushState(null, "", window.location.href); pushed.current = true; }
    const back = () => {
      pushed.current = false;
      d.close();
      closed.current();
      const then = after.current;
      after.current = undefined;
      if (then) setTimeout(then); // let the router finish handling Back first
    };
    window.addEventListener("popstate", back);
    return () => { window.removeEventListener("popstate", back); };
  }, [open]);

  const close = useCallback((then?: () => void) => {
    if (!pushed.current) { then?.(); return; }
    if (after.current) return;
    after.current = then ?? (() => {});
    window.history.back();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); close(); }}
      // A tap on the dark area around the sheet.
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[90dvh] w-full max-w-(--app-width) overflow-y-auto overscroll-contain rounded-t-sheet bg-surface shadow-raised backdrop:bg-ink/50">
      {open && (
        <Close value={close}>
          <div className="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="sticky top-0 z-10 -mx-5 mb-2 flex items-start gap-2 bg-surface py-1.5 pr-3 pl-5">
              <h2 id={id} tabIndex={-1} className="min-w-0 flex-1 py-2 text-title font-semibold">{title}</h2>
              <IconButton icon="close" label="Close" className="bg-soft" onClick={() => close()} />
            </div>
            {children}
          </div>
        </Close>
      )}
    </dialog>
  );
}
