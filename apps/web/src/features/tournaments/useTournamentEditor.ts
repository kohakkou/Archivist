import { TournamentOperationError, touchTournament, type Tournament } from '@ga-deckbuilder/core';
import { createRecordEditor, type RecordEditor } from '../../lib/useRecordEditor';
import {
  publishTournamentEvent,
  subscribeTournamentEvents,
} from '../../persistence/tournament-events';
import { tournamentRepository } from '../../services';
import { describeTournamentError } from './tournament-actions';
import { tournamentHistory } from './tournament-history';

export type TournamentEditor = RecordEditor<Tournament>;

/** Edição de um torneio com salvamento automático (ver `lib/useRecordEditor.ts`). */
export const useTournamentEditor = createRecordEditor({
  repository: tournamentRepository,
  read: (record) => (record.kind === 'tournament' ? record.tournament : record.problem),
  publish: publishTournamentEvent,
  subscribe: subscribeTournamentEvents,
  touch: touchTournament,
  history: tournamentHistory,
  describeError: describeTournamentError,
  isOperationError: (error) => error instanceof TournamentOperationError,
});
