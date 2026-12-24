/**
 * Application metadata adapter.
 * In the installed Windows build, this map is embedded in HRDatabase and
 * therefore committed to Microsoft Access through tblAppStateStore.
 * localStorage is only a development-preview fallback before App configures it.
 */
export type SystemMetadataMap = Record<string, string>;

type ChangeHandler = (next: SystemMetadataMap) => void;

let current: SystemMetadataMap = {};
let onChange: ChangeHandler | null = null;
let accessBacked = false;

function emitChanged(key?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('labhr:system-metadata-changed', { detail: { key } }));
  } catch {
    // Metadata remains in the in-memory map and the parent state callback.
  }
}

export function configureSystemMetadataStore(data: SystemMetadataMap | undefined, handler: ChangeHandler, useAccessStorage = false): void {
  current = data && typeof data === 'object' ? { ...data } : {};
  onChange = handler;
  accessBacked = useAccessStorage;
}

export function readSystemMetadata(key: string): string | null {
  if (Object.prototype.hasOwnProperty.call(current, key)) return current[key];
  if (accessBacked) return null;
  if (typeof localStorage !== 'undefined') {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  return null;
}

export function writeSystemMetadata(key: string, value: string): void {
  current[key] = value;
  if (onChange) {
    onChange({ ...current });
  } else if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(key, value); } catch { /* preview quota only */ }
  }
  emitChanged(key);
}

export function removeSystemMetadata(key: string): void {
  delete current[key];
  if (onChange) {
    onChange({ ...current });
  } else if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(key); } catch { /* preview only */ }
  }
  emitChanged(key);
}

export function readAllSystemMetadata(): SystemMetadataMap {
  return { ...current };
}
