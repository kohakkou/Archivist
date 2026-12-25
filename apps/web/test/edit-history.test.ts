import { describe, expect, it } from 'bun:test';
import {
  addCard,
  createDeck,
  renameDeck,
  saveVersion,
  setNotes,
  setFavorite,
} from '@ga-deckbuilder/core';
import { EMPTY_HISTORY } from '../src/lib/edit-history';
import { deckHistory } from '../src/features/deck-editor/edit-history';

// Cartas reais do catálogo oficial (ids da API), as mesmas de deck-saver.test.ts.
const NOW = '2026-11-14T00:00:00.000Z';
const SLIME = { cardId: 'm3zkl7lpvn', name: 'Slime Eruption' };
const LOST = { cardId: 'egbscxwjbq', name: 'Lost in Thought' };
const base = createDeck({ id: 'd1', name: 'D', format: 'STANDARD', now: NOW });

describe('histórico de edição', () => {
  it('desfaz e refaz uma edição', () => {
    const after = addCard(base, 'main', SLIME);
    const history = deckHistory.record(EMPTY_HISTORY, base, after);
    const undone = deckHistory.undo(history, after);
    expect(undone?.value.zones.main).toEqual([]);
    const redone = deckHistory.redo(undone!.history, undone!.value);
    expect(redone?.value.zones.main).toEqual(after.zones.main);
    expect(redone?.history.future).toEqual([]);
    expect(redone?.history.past).toHaveLength(1);
  });

  it('sem nada a desfazer ou refazer, devolve null', () => {
    expect(deckHistory.undo(EMPTY_HISTORY, base)).toBeNull();
    expect(deckHistory.redo(EMPTY_HISTORY, base)).toBeNull();
  });

  it('não registra operações que não mudam o conteúdo', () => {
    expect(deckHistory.record(EMPTY_HISTORY, base, setNotes(base, ''))).toBe(EMPTY_HISTORY);
    // Favorito e versões salvas não são "conteúdo": não entram no desfazer.
    expect(deckHistory.record(EMPTY_HISTORY, base, setFavorite(base, true))).toBe(EMPTY_HISTORY);
  });

  it('uma edição nova descarta o que havia para refazer', () => {
    const a = addCard(base, 'main', SLIME);
    const undone = deckHistory.undo(deckHistory.record(EMPTY_HISTORY, base, a), a)!;
    const b = addCard(undone.value, 'main', LOST);
    const history = deckHistory.record(undone.history, undone.value, b);
    expect(history.future).toEqual([]);
    expect(deckHistory.redo(history, b)).toBeNull();
  });

  it('desfazer preserva versões salvas e favorito criados depois da edição', () => {
    const edited = addCard(base, 'main', SLIME);
    const history = deckHistory.record(EMPTY_HISTORY, base, edited);
    const organized = setFavorite(saveVersion(edited, { id: 'v1', label: 'v1', now: NOW }), true);
    const undone = deckHistory.undo(history, organized)!;
    expect(undone.value.zones.main).toEqual([]);
    expect(undone.value.versions).toHaveLength(1);
    expect(undone.value.favorite).toBe(true);
  });

  it('desfaz nome, formato e notas junto com as cartas', () => {
    const renamed = { ...renameDeck(setNotes(base, 'nota'), 'Novo'), format: 'PANTHEON' as const };
    const undone = deckHistory.undo(deckHistory.record(EMPTY_HISTORY, base, renamed), renamed)!;
    expect(undone.value.name).toBe('D');
    expect(undone.value.notes).toBe('');
    expect(undone.value.format).toBe(base.format);
  });

  it('limita o número de passos guardados', () => {
    let deck = base;
    let history = deckHistory.record(EMPTY_HISTORY, deck, deck);
    for (let i = 0; i < 5; i++) {
      const next = setNotes(deck, `n${i}`);
      history = deckHistory.record(history, deck, next, 3);
      deck = next;
    }
    expect(history.past.map((c) => c.notes)).toEqual(['n1', 'n2', 'n3']);
  });
});
