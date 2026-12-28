import { useEffect, useState } from "react";

export type ViewMode = "card" | "table";

const DEFAULT_VIEW_MODE: ViewMode = "card";

function storageKey(pageKey: string, username?: string | null) {
  return `ui:viewMode:${username || "guest"}:${pageKey}`;
}

function readStoredViewMode(key: string): ViewMode {
  if (typeof window === "undefined") return DEFAULT_VIEW_MODE;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === "card" || raw === "table") return raw;
  } catch {
    // ignore storage errors and fall back to default
  }
  return DEFAULT_VIEW_MODE;
}

export function useViewMode(pageKey: string, username?: string | null) {
  const key = storageKey(pageKey, username);
  const [viewMode, setViewModeState] = useState<ViewMode>(() => readStoredViewMode(key));

  useEffect(() => {
    setViewModeState(readStoredViewMode(key));
  }, [key]);

  const setViewMode = (mode: ViewMode) => {
    setViewModeState(mode);
    try {
      window.localStorage.setItem(key, mode);
    } catch {
      // ignore storage errors; the choice still applies for this session
    }
  };

  return [viewMode, setViewMode] as const;
}
