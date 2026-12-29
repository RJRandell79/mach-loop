/**
 * Saved data. Browsers can refuse storage altogether, so every call is safe to make and simply does nothing.
 * Names used by the single-file prototype are still read, so its scores and callsign carry over.
 */
const PREFIX = 'mach-loop/';
const OLD_NAMES: Record<string, string> = {
  callsign: 'canyon-callsign',
  voices: 'canyon-voices',
  sound: 'canyon-sound',
  'canyon/board': 'canyon-board',
  'canyon/bests': 'canyon-bests',
  'canyon/best': 'canyon-best',
};

export function load(name: string): string | null {
  try {
    return localStorage.getItem(PREFIX + name) ?? (OLD_NAMES[name] ? localStorage.getItem(OLD_NAMES[name]) : null);
  } catch {
    return null;
  }
}

/** Returns false if the browser wouldn't keep it. */
export function save(name: string, value: string): boolean {
  try {
    localStorage.setItem(PREFIX + name, value);
    return true;
  } catch {
    return false;
  }
}

export function remove(name: string): void {
  try {
    localStorage.removeItem(PREFIX + name);
  } catch {
    // nothing was saved
  }
}

export function loadJson(name: string): any {
  try {
    return JSON.parse(load(name) || 'null');
  } catch {
    return null;
  }
}

export function canSave(): boolean {
  try {
    localStorage.setItem(PREFIX + 'test', '1');
    localStorage.removeItem(PREFIX + 'test');
    return true;
  } catch {
    return false;
  }
}
