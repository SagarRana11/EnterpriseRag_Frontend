import type { DepartmentScope } from "@/lib/access/tags";

// Passes a question typed on Home, in Search or in the command menu to the page that runs it.
// In memory on purpose: questions may be confidential, so they never go in the URL.
export type Target = "ask" | "search";

// scope: the departments the question was about; left out, the page uses its own default.
export type HandOff = { text: string; scope?: DepartmentScope };

let pending: (HandOff & { target: Target }) | null = null;

const listeners = new Set<() => void>();

export function handOff(target: Target, text: string, scope?: DepartmentScope): void {
  pending = text.trim() ? { target, text: text.trim(), scope } : null;
  listeners.forEach((listen) => listen());
}

// The command menu can hand text to the page that is already open, which does not mount again.
export function onHandOff(listen: () => void): () => void {
  listeners.add(listen);
  return () => void listeners.delete(listen);
}

export function takeHandOff(target: Target): HandOff | null {
  if (pending?.target !== target) return null;
  const { text, scope } = pending;
  pending = null;
  return { text, scope };
}
