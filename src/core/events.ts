/** News between systems. The sender doesn't know who is listening, so flight never has to mention scoring or the screen. */
type Listener = (...data: any[]) => void;
const listeners: Record<string, Listener[]> = {};

export function on(name: string, listener: Listener): void {
  (listeners[name] ||= []).push(listener);
}

/** Listeners run at once, in the order they were added. */
export function emit(name: string, ...data: unknown[]): void {
  for (const listener of listeners[name] || []) listener(...data);
}

/** A short message for the player. */
export const notify = (text: string, ms?: number): void => emit('notify', text, ms);
