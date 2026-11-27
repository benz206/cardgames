import { useSyncExternalStore } from "react";

const EVENT = "shengji-storage";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

export function useStored(key: string, fallback: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? fallback, () => fallback);
  const set = (next: string) => {
    localStorage.setItem(key, next);
    window.dispatchEvent(new Event(EVENT));
  };
  return [value, set];
}
