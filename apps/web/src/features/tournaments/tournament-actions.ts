import {
  DeckRepositoryError,
  TOURNAMENT_LIMITS,
  TournamentOperationError,
  createTournament,
  duplicateTournament,
  type FormatId,
  type Tournament,
  type TournamentId,
} from '@ga-deckbuilder/core';
import { messages } from '../../i18n/store';
import { publishTournamentEvent } from '../../persistence/tournament-events';
import { newDeckId, nowIso, tournamentPhotos, tournamentRepository } from '../../services';

/**
 * Ações sobre torneios fora do editor (lista). Cada ação grava no repositório e avisa as
 * outras abas; um editor aberto do mesmo torneio recarrega (ou acusa conflito).
 */

async function save(tournament: Tournament, expectedRevision: number | null): Promise<Tournament> {
  const saved = await tournamentRepository.save(tournament, expectedRevision);
  publishTournamentEvent({ type: 'saved', id: saved.id, revision: saved.revision });
  return saved;
}

export function createNewTournament(input: {
  readonly name: string;
  readonly date: string;
  readonly format: FormatId;
}): Promise<Tournament> {
  return save(createTournament({ ...input, id: newDeckId(), now: nowIso() }), null);
}

/** Cópia sem rodadas e sem a foto da lista (spec 09 §4). */
export function duplicateExistingTournament(source: Tournament): Promise<Tournament> {
  // Corta o nome, e não o sufixo: a cópia de um nome no limite não fica com o nome igual.
  const { copyName } = messages().tournaments;
  const copy = duplicateTournament(source, {
    id: newDeckId(),
    name: copyName(source.name.slice(0, TOURNAMENT_LIMITS.name - copyName('').length)),
    now: nowIso(),
  });
  return save(copy, null);
}

/**
 * Exclui o torneio. A foto da lista sai deste navegador; se já estiver na conta, fica a
 * pendência de remoção lá, que a sincronização apaga pela API do Storage (spec 09 §4.1).
 */
export async function deleteTournament(id: TournamentId): Promise<void> {
  const record = await tournamentRepository.get(id);
  // O torneio primeiro: se a exclusão falhar, ele continua aqui com a foto.
  await tournamentRepository.delete(id);
  if (record?.kind === 'tournament' && record.tournament.list?.kind === 'photo') {
    await tournamentPhotos.remove(record.tournament.list.photoId).catch(() => undefined);
  }
  publishTournamentEvent({ type: 'deleted', id });
}

/** Mensagem, no idioma atual, para um erro de operação ou de gravação de torneio. */
export function describeTournamentError(error: unknown): string {
  const t = messages().tournaments.errors;
  if (error instanceof TournamentOperationError) return t[error.code];
  if (error instanceof DeckRepositoryError) {
    switch (error.kind) {
      case 'conflict':
        return error.reason === 'deleted' ? t.deletedElsewhere : t.changedElsewhere;
      case 'not-writable':
        return t.notWritable;
      case 'not-found':
        return t.notFound;
      case 'storage':
        return error.message;
    }
  }
  return error instanceof Error ? error.message : messages().common.unexpectedError;
}

/** Hoje, no fuso do aparelho, como `YYYY-MM-DD` (o `<input type="date">` usa esse formato). */
export function todayLocal(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Data do evento (`YYYY-MM-DD`, data local) formatada no idioma. Usa o meio-dia local para
 * não "voltar um dia" em fusos negativos, como aconteceria com `new Date('2026-11-20')`.
 */
export function formatEventDate(date: string, locale: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  if (!y || !m || !d) return date;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(y, m - 1, d, 12));
}
