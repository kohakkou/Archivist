import { useCallback, useEffect, useState } from 'react';
import type { RecordEvent } from '../persistence/record-events';

export interface RecordListState<R> {
  readonly phase: 'loading' | 'ready' | 'error';
  readonly records: readonly R[];
  readonly message: string | null;
}

/** Hook da lista de registros salvos, da maior para a menor `sortKey`; atualiza com outras abas. */
export function createRecordList<R>(config: {
  readonly repository: { list(): Promise<readonly R[]> };
  readonly subscribe: (listener: (event: RecordEvent) => void) => () => void;
  readonly sortKey: (record: R) => string;
  readonly loadError: () => string;
}) {
  const { repository, subscribe, sortKey, loadError } = config;

  return function useRecordList(): RecordListState<R> & { refresh: () => void } {
    const [state, setState] = useState<RecordListState<R>>({
      phase: 'loading',
      records: [],
      message: null,
    });
    const [version, setVersion] = useState(0);
    const refresh = useCallback(() => setVersion((v) => v + 1), []);

    useEffect(() => {
      let active = true;
      repository
        .list()
        .then((records) => {
          if (!active) return;
          const sorted = [...records].sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
          setState({ phase: 'ready', records: sorted, message: null });
        })
        .catch((error: unknown) => {
          if (!active) return;
          const message = error instanceof Error ? error.message : loadError();
          setState((prev) => ({ ...prev, phase: 'error', message }));
        });
      return () => {
        active = false;
      };
    }, [version]);

    useEffect(() => subscribe(refresh), [refresh]);

    return { ...state, refresh };
  };
}
