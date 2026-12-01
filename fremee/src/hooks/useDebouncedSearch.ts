"use client";

import { useState, useEffect } from "react";

/**
 * Runs `searchFn` after `delay` ms whenever `query` changes.
 * Cancels in-flight requests when `query` changes or the component unmounts.
 * Returns empty results (not loading) when `query` is shorter than `minLength`.
 */
export function useDebouncedSearch<T>(
  query: string,
  searchFn: (q: string) => Promise<T[]>,
  { delay = 250, minLength = 2, enabled = true }: { delay?: number; minLength?: number; enabled?: boolean } = {}
) {
  const trimmed = query.trim();
  const active = enabled && trimmed.length >= minLength;
  // Resultados junto a la consulta a la que responden: «cargando» = la consulta actual aún no tiene respuesta.
  const [answer, setAnswer] = useState<{ q: string; results: T[] }>({ q: "", results: [] });

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      try {
        const data = await searchFn(trimmed);
        if (!cancelled) setAnswer({ q: trimmed, results: data });
      } catch {
        if (!cancelled) setAnswer({ q: trimmed, results: [] });
      }
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [active, trimmed, searchFn, delay]);

  const results = active ? answer.results : [];
  const loading = active && answer.q !== trimmed;
  return { results, loading };
}
