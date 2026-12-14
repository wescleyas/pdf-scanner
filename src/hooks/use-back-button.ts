import { useEffect, useRef } from "react";

// Phone back closes the open screen, like the in-app arrow.
// Each open screen adds one history entry with the same URL; the newest closes first.
type Entry = { close: () => void };
const stack: Entry[] = [];
let ignore = 0;
let listening = false;
const waiting: (() => void)[] = [];

function onPop() {
  if (ignore > 0) {
    ignore--;
    if (!ignore) waiting.splice(0).forEach((register) => register());
    return;
  }
  stack.pop()?.close();
}

export function useBackButton(active: boolean, onBack: () => void) {
  const callback = useRef(onBack);
  const current = useRef<Entry | null>(null);
  const cancelCleanup = useRef<(() => void) | null>(null);
  callback.current = onBack;
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    // React can replay effects while a lazy screen loads. Reuse the entry instead
    // of issuing an asynchronous back followed by a new push in the same tick.
    cancelCleanup.current?.();
    cancelCleanup.current = null;
    if (!listening) {
      window.addEventListener("popstate", onPop);
      listening = true;
    }
    let entry = current.current;
    if (!entry || !stack.includes(entry)) {
      entry = { close: () => callback.current() };
      current.current = entry;
      stack.push(entry);
      const next = entry;
      const register = () => {
        if (!stack.includes(next)) return;
        window.history.pushState(window.history.state, "", window.location.href);
      };
      if (ignore) waiting.push(register);
      else register();
    }
    const mounted = entry;
    return () => {
      let cancelled = false;
      cancelCleanup.current = () => {
        cancelled = true;
      };
      queueMicrotask(() => {
        if (cancelled) return;
        const at = stack.indexOf(mounted);
        if (at === -1) return;
        stack.splice(at, 1);
        if (current.current === mounted) current.current = null;
        // Only step back when this entry is still the newest one we pushed.
        if (at === stack.length) {
          ignore++;
          window.history.back();
        }
      });
    };
  }, [active]);
}
