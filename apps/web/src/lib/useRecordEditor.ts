import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { StoredDeckProblem } from '@ga-deckbuilder/core';
import { messages } from '../i18n/store';
import { RecordSaver, type Revisioned, type SaveStatus } from '../persistence/deck-saver';
import type { RecordEvent } from '../persistence/record-events';
import { nowIso } from '../services';
import { EMPTY_HISTORY, type EditHistory, type HistoryOps } from './edit-history';

export type RecordEditorState<T> =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly value: T }
  | { readonly phase: 'not-found' }
  | { readonly phase: 'deleted' }
  | { readonly phase: 'unreadable'; readonly message: string }
  | { readonly phase: 'error'; readonly message: string };

const IDLE: SaveStatus = { state: 'saved', message: null, revision: null };
const noopSubscribe = () => () => undefined;

export interface RecordEditor<T> {
  readonly state: RecordEditorState<T>;
  readonly saveStatus: SaveStatus;
  /** Último erro de operação (ex.: nome inválido); some na próxima operação válida. */
  readonly operationError: string | null;
  /**
   * Aplica uma operação pura; agenda o salvamento automático. Devolve se mudou.
   * `record: false` não entra no desfazer (ex.: atualizar nomes de cartas).
   */
  readonly apply: (operation: (value: T) => T, options?: { readonly record?: boolean }) => boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Desfazer/refazer; devolvem se havia o que desfazer ou refazer. */
  readonly undo: () => boolean;
  readonly redo: () => boolean;
  readonly retrySave: () => void;
  /** Descarta as alterações desta aba e recarrega o registro salvo. */
  readonly reload: () => void;
  /** Em conflito, grava a versão desta aba por cima da salva. */
  readonly overwrite: () => void;
  /** Grava agora o que estiver pendente (ex.: antes de duplicar o deck). */
  readonly saveNow: () => Promise<void>;
}

/** O que muda de um tipo de registro para outro. */
export interface RecordEditorConfig<T extends Revisioned, R> {
  readonly repository: {
    get(id: string): Promise<R | null>;
    save(value: T, expectedRevision: number | null): Promise<T>;
  };
  /** O registro lido, ou por que não dá para abri-lo. */
  readonly read: (record: R) => T | StoredDeckProblem;
  readonly publish: (event: RecordEvent) => void;
  readonly subscribe: (listener: (event: RecordEvent) => void) => () => void;
  readonly touch: (value: T, now: string) => T;
  readonly history: HistoryOps<T, Partial<T>>;
  readonly describeError: (error: unknown) => string;
  /** Erros de operação viram mensagem; os demais seguem adiante. */
  readonly isOperationError: (error: unknown) => boolean;
}

/**
 * Hook de edição de um registro (deck, wantlist, binder…): carrega do repositório, aplica
 * operações puras e salva automaticamente. Grava também ao ocultar/fechar a página, avisa se
 * houver alterações pendentes e trata alterações feitas em outra aba.
 */
export function createRecordEditor<T extends Revisioned, R>(config: RecordEditorConfig<T, R>) {
  const { repository, read, publish, subscribe, history: ops, describeError } = config;

  return function useRecordEditor(id: string): RecordEditor<T> {
    const [state, setState] = useState<RecordEditorState<T>>({ phase: 'loading' });
    const [saver, setSaver] = useState<RecordSaver<T> | null>(null);
    const [operationError, setOperationError] = useState<string | null>(null);
    const [loadCount, setLoadCount] = useState(0);
    const current = useRef<T | null>(null);
    const [history, setHistory] = useState<EditHistory<Partial<T>>>(EMPTY_HISTORY);
    const historyRef = useRef<EditHistory<Partial<T>>>(EMPTY_HISTORY);

    const updateHistory = useCallback((next: EditHistory<Partial<T>>) => {
      historyRef.current = next;
      setHistory(next);
    }, []);

    useEffect(() => {
      let active = true;
      let opened: RecordSaver<T> | null = null;
      setState({ phase: 'loading' });
      current.current = null;
      // Recarregar (outra aba, conflito) troca o conteúdo: o histórico antigo não vale mais.
      updateHistory(EMPTY_HISTORY);

      repository
        .get(id)
        .then((record) => {
          if (!active) return;
          if (!record) return setState({ phase: 'not-found' });
          const value = read(record);
          if (typeof value === 'string') {
            const t = messages().deckList;
            return setState({
              phase: 'unreadable',
              message: value === 'future-version' ? t.futureVersion : t.corrupted,
            });
          }
          opened = new RecordSaver<T>(
            {
              save: (next, expected) => repository.save(next, expected),
              currentRevision: async (savedId) => {
                const saved = await repository.get(savedId);
                const stored = saved && read(saved);
                return stored && typeof stored !== 'string' ? stored.revision : null;
              },
            },
            value.revision,
            {
              describeError,
              onSaved: (saved) =>
                publish({ type: 'saved', id: saved.id, revision: saved.revision }),
            },
          );
          current.current = value;
          setSaver(opened);
          setState({ phase: 'ready', value });
        })
        .catch((error: unknown) => {
          if (active) setState({ phase: 'error', message: describeError(error) });
        });

      // Alterada em outra aba (ou pela sincronização): recarrega se não há nada pendente aqui;
      // caso contrário, a próxima gravação detecta o conflito e pede uma decisão.
      const unsubscribe = subscribe((event) => {
        if (event.id !== id || !opened || opened.hasUnsavedChanges()) return;
        if (event.type === 'deleted') setState({ phase: 'deleted' });
        else if (event.revision > (opened.getStatus().revision ?? 0)) setLoadCount((n) => n + 1);
      });

      return () => {
        active = false;
        unsubscribe();
        const leaving = opened;
        if (leaving) void leaving.flush().finally(() => leaving.dispose());
        setSaver(null);
      };
    }, [id, loadCount, updateHistory]);

    // Salva ao ocultar/fechar a página; avisa se ainda houver algo pendente.
    useEffect(() => {
      if (!saver) return;
      const flush = () => void saver.flush();
      const onVisibility = () => document.visibilityState === 'hidden' && flush();
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        if (saver.hasUnsavedChanges()) {
          flush();
          event.preventDefault();
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', flush);
      window.addEventListener('beforeunload', onBeforeUnload);
      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', flush);
        window.removeEventListener('beforeunload', onBeforeUnload);
      };
    }, [saver]);

    const saveStatus = useSyncExternalStore(
      saver ? (cb) => saver.subscribe(cb) : noopSubscribe,
      () => saver?.getStatus() ?? IDLE,
    );

    /** Troca o registro exibido e agenda a gravação. */
    const commit = useCallback(
      (next: T) => {
        const value = config.touch(next, nowIso());
        current.current = value;
        setState({ phase: 'ready', value });
        saver?.update(value);
      },
      [saver],
    );

    const apply = useCallback(
      (operation: (value: T) => T, options: { readonly record?: boolean } = {}): boolean => {
        const value = current.current;
        if (!value || !saver || saver.getStatus().state === 'read-only') return false;
        let next: T;
        try {
          next = operation(value);
        } catch (error) {
          if (!config.isOperationError(error)) throw error;
          setOperationError(describeError(error));
          return false;
        }
        setOperationError(null);
        if (next === value) return false;
        if (options.record !== false) updateHistory(ops.record(historyRef.current, value, next));
        commit(next);
        return true;
      },
      [saver, commit, updateHistory],
    );

    const step = useCallback(
      (direction: 'undo' | 'redo'): boolean => {
        const value = current.current;
        if (!value || !saver || saver.getStatus().state === 'read-only') return false;
        const result = ops[direction](historyRef.current, value);
        if (!result) return false;
        setOperationError(null);
        updateHistory(result.history);
        commit(result.value);
        return true;
      },
      [saver, commit, updateHistory],
    );
    const undo = useCallback(() => step('undo'), [step]);
    const redo = useCallback(() => step('redo'), [step]);

    const retrySave = useCallback(() => void saver?.flush(), [saver]);
    const reload = useCallback(() => setLoadCount((n) => n + 1), []);
    const overwrite = useCallback(() => {
      if (saver && current.current) void saver.overwrite(current.current);
    }, [saver]);
    const saveNow = useCallback(async () => {
      await saver?.flush();
    }, [saver]);

    const editable = saveStatus.state !== 'read-only';
    return {
      state,
      saveStatus,
      operationError,
      apply,
      canUndo: editable && history.past.length > 0,
      canRedo: editable && history.future.length > 0,
      undo,
      redo,
      retrySave,
      reload,
      overwrite,
      saveNow,
    };
  };
}
