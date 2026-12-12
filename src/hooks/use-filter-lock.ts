import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Persists a view's URL filter state across navigation.
 *
 * Filters already live in the URL search params, so they survive a reload but
 * are dropped the moment the user leaves the page (a sidebar link does not
 * carry the search params along). When the lock is on, the current filter
 * values are mirrored into localStorage and restored when the page is opened
 * again with pristine (default) search params — for example after navigating
 * away and back. Restoring only on pristine params means an intentional deep
 * link or a browser-back that still carries the params always wins.
 */

const LOCK_PREFIX = "ui:filtersLock:";

function enabledKey(key: string) {
  return `${LOCK_PREFIX}${key}:enabled`;
}

function stateKey(key: string) {
  return `${LOCK_PREFIX}${key}:state`;
}

function isStorageAvailable(): boolean {
  return typeof window !== "undefined";
}

function readEnabled(key: string): boolean {
  if (!isStorageAvailable()) return false;
  try {
    return window.localStorage.getItem(enabledKey(key)) === "1";
  } catch {
    return false;
  }
}

function readState(key: string): Record<string, unknown> | null {
  if (!isStorageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(stateKey(key));
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function writeState(key: string, state: Record<string, unknown>) {
  try {
    window.localStorage.setItem(stateKey(key), JSON.stringify(state));
  } catch {
    // ignore storage errors; the lock still works for the current session
  }
}

/** Drops empty values and defaults so only meaningful filters are stored. */
function withoutDefaults<S extends object>(
  state: S,
  defaults: S,
  ignoreKeys: ReadonlyArray<string>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(defaults)) {
    if (ignoreKeys.includes(key)) continue;
    const value = (state as Record<string, unknown>)[key];
    if (value === undefined || value === null || value === "") continue;
    if (value === (defaults as Record<string, unknown>)[key]) continue;
    result[key] = value;
  }
  return result;
}

interface FilterLockOptions {
  /** Search params that should not be persisted (e.g. a selected record id). */
  ignoreKeys?: ReadonlyArray<string>;
}

export function useFilterLock<S extends object>(
  route: any,
  defaults: S,
  storageKey: string,
  options: FilterLockOptions = {},
): { locked: boolean; toggle: () => void } {
  const ignoreKeys = options.ignoreKeys ?? ["selected"];
  const ignoreKeysRef = useRef(ignoreKeys);
  ignoreKeysRef.current = ignoreKeys;
  const search = route.useSearch() as Record<string, unknown>;
  const navigate = route.useNavigate();
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  const [locked, setLocked] = useState<boolean>(() => readEnabled(storageKey));
  const hydratedRef = useRef(false);
  const serializedSearch = JSON.stringify(search);

  useEffect(() => {
    const enabled = readEnabled(storageKey);
    const ignored = ignoreKeysRef.current;

    if (!hydratedRef.current) {
      hydratedRef.current = true;
      if (enabled) {
        const saved = readState(storageKey);
        if (saved) {
          const current = { ...defaultsRef.current, ...search } as Record<string, unknown>;
          const pristine = Object.keys(defaultsRef.current)
            .filter((key) => !ignored.includes(key))
            .every((key) => current[key] === (defaultsRef.current as Record<string, unknown>)[key]);
          if (pristine) {
            const restored = { ...saved };
            for (const key of ignored) {
              if (current[key] !== undefined && current[key] !== "") {
                restored[key] = current[key];
              } else {
                delete restored[key];
              }
            }
            navigate({ search: restored, replace: true });
            return;
          }
        }
      }
    }

    if (!enabled) return;
    const merged = { ...defaultsRef.current, ...search } as S;
    writeState(storageKey, withoutDefaults(merged, defaultsRef.current, ignored));
  }, [storageKey, serializedSearch, navigate]);

  const toggle = useCallback(() => {
    if (readEnabled(storageKey)) {
      try {
        window.localStorage.removeItem(enabledKey(storageKey));
        window.localStorage.removeItem(stateKey(storageKey));
      } catch {
        // ignore storage errors
      }
      setLocked(false);
      return;
    }

    try {
      window.localStorage.setItem(enabledKey(storageKey), "1");
    } catch {
      // ignore storage errors; the lock still works for the current session
    }
    const merged = { ...defaultsRef.current, ...search } as S;
    writeState(storageKey, withoutDefaults(merged, defaultsRef.current, ignoreKeysRef.current));
    setLocked(true);
  }, [storageKey, search]);

  return { locked, toggle };
}
