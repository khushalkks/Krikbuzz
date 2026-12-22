import { useCallback, useEffect, useState } from 'react';

/**
 * Reusable async data hook managing loading, error, and manual refetch states.
 */
export function useAsyncData(fetcher, deps = []) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  const refetch = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setIsLoading(true);
        setError(null);
        return fetcher({ signal: controller.signal });
      })
      .then((result) => {
        if (active && result !== undefined) {
          setData(result);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        if (active) {
          setError(err instanceof Error ? err : new Error('Failed to load data'));
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadTick]);

  return { data, isLoading, error, refetch };
}
