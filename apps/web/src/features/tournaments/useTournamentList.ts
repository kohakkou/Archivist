import { messages } from '../../i18n/store';
import { createRecordList } from '../../lib/useRecordList';
import { subscribeTournamentEvents } from '../../persistence/tournament-events';
import { tournamentRepository } from '../../services';

/** Torneios salvos, dos mais recentes (pela data do evento) para os mais antigos; atualiza com outras abas. */
export const useTournamentList = createRecordList({
  repository: tournamentRepository,
  subscribe: subscribeTournamentEvents,
  sortKey: (record) =>
    record.kind === 'tournament' ? record.tournament.date + record.tournament.updatedAt : '',
  loadError: () => messages().tournaments.loadError,
});
