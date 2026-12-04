import { createContext, useContext } from 'react';

/** Id of the appointment, client or service that just changed, so its row can flash once. */
export const HighlightContext = createContext<string | null>(null);

export function useHighlightedId(): string | null {
  return useContext(HighlightContext);
}

/** Ref callback: brings the highlighted row into view only if it is off screen. */
export function revealRef(el: HTMLElement | null): void {
  el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
