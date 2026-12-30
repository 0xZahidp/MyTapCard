import { useCallback, useEffect, useRef, useState } from "react";

export type SaveState = "idle" | "saving" | "saved" | "failed";

/**
 * Saves edits to rows shortly after typing stops, one request at a time, so an older
 * edit can never overwrite a newer one. Anything unsaved is sent when leaving the page.
 */
export function useAutosave<T extends object>(
  save: (id: string, patch: Partial<T>) => Promise<string | null>,
) {
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef(new Map<string, Partial<T>>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Resolves to false if something couldn't be saved; it is kept for the next try. */
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const batch = [...pending.current];
      if (batch.length === 0) return true;
      pending.current.clear();
      let ok = true;
      for (const [id, patch] of batch) {
        const error = await saveRef.current(id, patch).catch(() => "offline");
        if (!error) continue;
        ok = false;
        pending.current.set(id, { ...patch, ...pending.current.get(id) });
      }
      setState(!ok ? "failed" : pending.current.size ? "saving" : "saved");
      return ok;
    });
    return queue.current;
  }, []);

  const queueSave = useCallback(
    (id: string, patch: Partial<T>) => {
      pending.current.set(id, { ...pending.current.get(id), ...patch } as Partial<T>);
      setState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  /** For a row that is being deleted */
  const forget = useCallback((id: string) => {
    pending.current.delete(id);
  }, []);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current.size === 0) return;
      void flush();
      event.preventDefault();
    };
    const hide = () => document.visibilityState === "hidden" && void flush();
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", hide);
      void flush();
    };
  }, [flush]);

  return { state, queueSave, flush, forget };
}
